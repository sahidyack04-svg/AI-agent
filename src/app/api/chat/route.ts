import { prisma } from "@/lib/db";
import { streamOllamaChat, isOllamaAvailable, extractReminderIntent, type ChatMessage } from "@/lib/ollama";

// Cheap pre-filter so we don't pay for a tool-calling round trip on every message.
const REMINDER_KEYWORDS = /\bremind(er|ers|ed|ing)?\b/i;

function formatConfirmation(text: string, whenIso: string, repeat: string, channel: string): string {
  const when = new Date(whenIso);
  const dateStr = when.toLocaleString(undefined, { weekday: "long", hour: "2-digit", minute: "2-digit" });
  const via = channel === "whatsapp" ? " via WhatsApp" : "";
  const repeatStr = repeat !== "once" ? `, repeating ${repeat}` : "";
  return `I'll remind you${via} to "${text}" on ${dateStr}${repeatStr}. Confirm?`;
}

function emitSingleChunkStream(text: string): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(text));
      controller.close();
    },
  });
}

type IncomingAttachment = {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  extractedText: string | null;
  truncated?: boolean;
  isImage: boolean;
  dataBase64: string | null;
  error: string | null;
};

type StoredAttachment = {
  fileName: string;
  mimeType: string;
  extractedText: string | null;
  dataBase64: string | null;
  parseError: string | null;
};

function buildSystemPrompt(userName: string | null): string {
  const now = new Date();
  const nameLine = userName ? `The user's preferred name is ${userName}. Address them by it naturally.` : "";
  return `You are AIRA, a personal AI assistant for a single user. ${nameLine}
The current date and time is: ${now.toString()}. Trust this value for any question
about the date, day, or time — never guess or estimate it.
Be concise, warm, and natural — not scripted. If you don't know something (like live
weather, class schedules, or calendar data) and it hasn't been given to you in this
prompt, say so plainly instead of guessing or inventing an answer. If the user's
message includes attached file content, treat it as ground truth from that file and
clearly distinguish it from your own general knowledge — never invent details that
aren't in the attached text. Use any "known facts about the user" provided to you,
but don't mention that you were given them explicitly.`;
}

function deriveTitle(message: string, fallback: string): string {
  const base = message.trim() || fallback || "New chat";
  return base.length > 48 ? `${base.slice(0, 48)}…` : base;
}

function attachmentsToUserContent(message: string, docAttachments: StoredAttachment[]): string {
  let content = message;
  for (const doc of docAttachments) {
    if (doc.extractedText) {
      content += `\n\n[Attached file: ${doc.fileName}]\n${doc.extractedText}\n[End of ${doc.fileName}]`;
    } else if (doc.parseError) {
      content += `\n\n[Attached file "${doc.fileName}" could not be read: ${doc.parseError}]`;
    }
  }
  return content;
}

const HISTORY_LIMIT = 20;

async function buildMessages(
  conversationId: number,
  lastUserMessageId: number,
  lastUserRawMessage: string,
  attachments: StoredAttachment[],
): Promise<{ messages: ChatMessage[]; useVision: boolean }> {
  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  const pinnedMemory = await prisma.memoryEntry.findMany({ where: { pinned: true } });
  const memoryBlock = pinnedMemory.length
    ? `Known facts about the user:\n${pinnedMemory.map((m) => `- ${m.label}: ${m.content}`).join("\n")}`
    : "";

  const imageAttachments = attachments.filter((a) => a.dataBase64);
  const docAttachments = attachments.filter((a) => !a.dataBase64);
  const useVision = imageAttachments.length > 0;

  if (useVision) {
    return {
      useVision,
      messages: [
        {
          role: "system",
          content:
            "You are AIRA's local image-understanding assistant. Describe and answer questions about the attached image honestly. If you can't make something out, say so instead of guessing.",
        },
        {
          role: "user",
          content: attachmentsToUserContent(lastUserRawMessage, docAttachments) || "Describe this image.",
          images: imageAttachments.map((a) => a.dataBase64 as string),
        },
      ],
    };
  }

  const recentHistory = await prisma.conversationMessage.findMany({
    where: { conversationId },
    orderBy: { createdAt: "desc" },
    take: HISTORY_LIMIT,
  });

  const userContent = attachmentsToUserContent(lastUserRawMessage, docAttachments);

  return {
    useVision,
    messages: [
      { role: "system", content: [buildSystemPrompt(settings?.userName ?? null), memoryBlock].filter(Boolean).join("\n\n") },
      ...recentHistory
        .reverse()
        .map((m) => ({
          role: m.role as "user" | "assistant",
          content: m.id === lastUserMessageId ? userContent : m.content,
        })),
    ],
  };
}

function streamAndPersist(
  conversationId: number,
  messages: ChatMessage[],
  useVision: boolean,
  signal: AbortSignal,
) {
  const encoder = new TextEncoder();
  let fullResponse = "";

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const chunk of streamOllamaChat(messages, { signal, vision: useVision })) {
          fullResponse += chunk;
          controller.enqueue(encoder.encode(chunk));
        }
      } catch (err) {
        const isAbort = err instanceof Error && err.name === "AbortError";
        if (!isAbort) {
          const errMsg = err instanceof Error ? err.message : "Unknown error talking to Ollama";
          controller.enqueue(encoder.encode(`\n\n[AIRA error: ${errMsg}]`));
        }
      } finally {
        if (fullResponse.trim()) {
          await prisma.conversationMessage.create({
            data: { conversationId, role: "assistant", content: fullResponse },
          });
          await prisma.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
        }
        controller.close();
      }
    },
  });
}

export async function POST(req: Request) {
  const body = (await req.json()) as {
    conversationId?: number;
    message?: string;
    attachments?: IncomingAttachment[];
    regenerate?: boolean;
  };

  const conversationId = body.conversationId;
  if (!conversationId) {
    return Response.json({ error: "conversationId is required" }, { status: 400 });
  }

  const available = await isOllamaAvailable();
  if (!available) {
    return Response.json(
      {
        error:
          "Ollama isn't reachable at localhost:11434. Start it with 'ollama serve' and make sure the model is pulled.",
      },
      { status: 503 },
    );
  }

  const conversation = await prisma.conversation.findUnique({ where: { id: conversationId } });
  if (!conversation) {
    return Response.json({ error: "Conversation not found" }, { status: 404 });
  }

  let lastUserMessageId: number;
  let lastUserRawMessage: string;
  let attachments: StoredAttachment[];

  if (body.regenerate) {
    const lastTwo = await prisma.conversationMessage.findMany({
      where: { conversationId },
      orderBy: { createdAt: "desc" },
      take: 2,
      include: { attachments: true },
    });
    if (lastTwo[0]?.role === "assistant") {
      await prisma.conversationMessage.delete({ where: { id: lastTwo[0].id } });
    }
    const lastUser = lastTwo.find((m) => m.role === "user");
    if (!lastUser) {
      return Response.json({ error: "Nothing to regenerate" }, { status: 400 });
    }
    lastUserMessageId = lastUser.id;
    lastUserRawMessage = lastUser.content;
    attachments = lastUser.attachments;
  } else {
    const message = body.message ?? "";
    const incoming = body.attachments ?? [];
    if (!message.trim() && incoming.length === 0) {
      return Response.json({ error: "message or an attachment is required" }, { status: 400 });
    }

    const userMessage = await prisma.conversationMessage.create({
      data: {
        conversationId,
        role: "user",
        content: message,
        attachments: {
          create: incoming.map((a) => ({
            fileName: a.fileName,
            mimeType: a.mimeType,
            sizeBytes: a.sizeBytes,
            extractedText: a.extractedText,
            dataBase64: a.dataBase64,
            parseError: a.error,
          })),
        },
      },
      include: { attachments: true },
    });

    if (conversation.title === "New chat") {
      await prisma.conversation.update({
        where: { id: conversationId },
        data: { title: deriveTitle(message, incoming[0]?.fileName ?? "") },
      });
    } else {
      await prisma.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
    }

    lastUserMessageId = userMessage.id;
    lastUserRawMessage = message;
    attachments = userMessage.attachments;

    if (attachments.length === 0 && REMINDER_KEYWORDS.test(message)) {
      const intent = await extractReminderIntent(message, new Date().toISOString()).catch(() => null);
      if (intent) {
        const reminder = await prisma.reminder.create({
          data: {
            text: intent.text,
            dueAt: new Date(intent.whenIso),
            channel: intent.channel,
            repeat: intent.repeat,
            status: "pending_confirmation",
          },
        });
        const confirmationText = formatConfirmation(intent.text, intent.whenIso, intent.repeat, intent.channel);
        const fullText = `${confirmationText}\n\n[[REMINDER_CONFIRM:${reminder.id}]]`;
        await prisma.conversationMessage.create({
          data: { conversationId, role: "assistant", content: fullText },
        });
        await prisma.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
        return new Response(emitSingleChunkStream(fullText), {
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
      }
    }
  }

  const { messages, useVision } = await buildMessages(conversationId, lastUserMessageId, lastUserRawMessage, attachments);
  const stream = streamAndPersist(conversationId, messages, useVision, req.signal);

  return new Response(stream, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
