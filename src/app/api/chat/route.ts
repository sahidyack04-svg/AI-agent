import { prisma } from "@/lib/db";
import {
  streamOllamaChat,
  isOllamaAvailable,
  extractReminderIntent,
  extractTaskCompletionIntent,
  extractTaskRescheduleIntent,
  extractTaskDeleteIntent,
  extractTaskAddIntent,
  describeModelError,
  ON_VERCEL,
  type ChatMessage,
} from "@/lib/ollama";
import { buildAcademicContextBlock } from "@/lib/academicContext";
import { buildPersonalContextBlock, languageHint } from "@/lib/personalContext";
import { buildProjectContextBlock } from "@/lib/projectContext";
import { buildKnowledgeContextBlock } from "@/lib/knowledgeContext";
import { buildLocationContextBlock } from "@/lib/locationContext";
import { relativeDayLabel, resolveRelativeDate } from "@/lib/relativeDay";
import { localDateKey, parseDateKey } from "@/lib/dateKey";
import { selectRelevantMemories } from "@/lib/memoryRelevance";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";
import { buildSystemPrompt } from "@/lib/systemPrompt";
import { recordQualifyingActivity } from "@/lib/streaks";
import { awardLeaderboardPoints } from "@/lib/leaderboard";

// Cheap pre-filter so we don't pay for a tool-calling round trip on every message.
const REMINDER_KEYWORDS = /\bremind(er|ers|ed|ing)?\b/i;
const TASK_COMPLETION_KEYWORDS = /\b(finish(ed)?|done with|completed?|wrapped up|just did)\b/i;
const TASK_DELETE_KEYWORDS = /\b(delete|remove|cancel|drop)\b.*\btask\b|\btask\b.*\b(delete|remove|cancel|drop)\b/i;
const TASK_RESCHEDULE_KEYWORDS = /\b(move|postpone|reschedule|push)\b/i;
const TASK_ADD_KEYWORDS = /\b(add (a |an |another )?(new )?task|new task|add .* to my (list|tasks|to-?do))\b/i;

// Cheap pre-filter so the (occasionally sizable) context blocks aren't appended
// to every single chat turn — only when the message plausibly needs them.
const ACADEMIC_KEYWORDS =
  /\b(study|studying|subject|exam|test|chapter|topic|syllabus|weak|practice|grade|curriculum|school|revis(e|ion)|homework|marks?|score)/i;
const PERSONAL_KEYWORDS = /\b(task|tasks|todo|to-do|plan|planned|today|book|read|reading|remind(er|ers)?)/i;
const PROJECT_KEYWORDS = /\b(project|projects|milestone|milestones|codebase|repo|repository|build(ing)?|debug(ging)?|architecture)/i;
const DOCUMENT_KEYWORDS = /\b(document|documents|file|files|pdf|upload(ed|s)?|notes?|summari[sz]e|source|citation|cite)/i;
const LOCATION_KEYWORDS = /\b(weather|forecast|near(by| me)?|distance|far|local|news|library|libraries|school|hospital|travel|city|location|directions?|events?|opportunit(y|ies))/i;

function formatConfirmation(text: string, whenIso: string, repeat: string, channel: string): string {
  const when = new Date(whenIso);
  const relative = relativeDayLabel(when);
  const timeStr = when.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const dayStr = ["Today", "Tomorrow", "Day after tomorrow", "Overdue"].includes(relative)
    ? relative
    : `${relative} (${when.toLocaleDateString(undefined, { weekday: "long" })})`;
  const via = channel === "whatsapp" ? " via WhatsApp" : "";
  const repeatStr = repeat !== "once" ? `, repeating ${repeat}` : "";
  return `I'll remind you${via} to "${text}" — ${dayStr} at ${timeStr}${repeatStr}. Confirm?`;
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
  userId: string,
  conversationId: number,
  lastUserMessageId: number,
  lastUserRawMessage: string,
  attachments: StoredAttachment[],
  actionNote?: string,
  mode?: "chat" | "voice",
): Promise<{ messages: ChatMessage[]; useVision: boolean }> {
  const settings = await prisma.settings.findUnique({ where: { userId } });
  const allMemory = await prisma.memoryEntry.findMany({ where: { userId } });
  const relevantMemory = selectRelevantMemories(lastUserRawMessage, allMemory);
  const memoryBlock = relevantMemory.length
    ? `Known facts about the user:\n${relevantMemory.map((m) => `- ${m.label}: ${m.content}`).join("\n")}`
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

  const academicBlock = ACADEMIC_KEYWORDS.test(lastUserRawMessage) ? await buildAcademicContextBlock(userId).catch(() => "") : "";
  const personalBlock = PERSONAL_KEYWORDS.test(lastUserRawMessage) ? await buildPersonalContextBlock(userId).catch(() => "") : "";
  const projectBlock = PROJECT_KEYWORDS.test(lastUserRawMessage) ? await buildProjectContextBlock(userId).catch(() => "") : "";
  const knowledgeBlock = DOCUMENT_KEYWORDS.test(lastUserRawMessage) ? await buildKnowledgeContextBlock(userId).catch(() => "") : "";
  const locationBlock = LOCATION_KEYWORDS.test(lastUserRawMessage) ? await buildLocationContextBlock(userId).catch(() => "") : "";
  const langHint = languageHint(settings?.speechLang ?? "en-US");
  const voiceHint =
    mode === "voice"
      ? "The user is talking to you through Voice Mode (spoken, not typed). Keep answers concise and conversational by default — a few sentences — since long replies are read aloud; only give a longer explanation if they explicitly ask for more detail or to go step by step."
      : "";

  return {
    useVision,
    messages: [
      {
        role: "system",
        content: [
          buildSystemPrompt(settings?.userName ?? null, {
            explanationStyle: settings?.explanationStyle,
            responseLength: settings?.responseLength,
            preferredLanguage: settings?.preferredLanguage,
            learningPreference: settings?.learningPreference,
            currentPriorities: settings?.currentPriorities,
          }),
          voiceHint,
          langHint,
          memoryBlock,
          academicBlock,
          personalBlock,
          projectBlock,
          knowledgeBlock,
          locationBlock,
          actionNote,
        ]
          .filter(Boolean)
          .join("\n\n"),
      },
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
  userId: string,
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
        for await (const chunk of streamOllamaChat(userId, messages, { signal, vision: useVision })) {
          fullResponse += chunk;
          controller.enqueue(encoder.encode(chunk));
        }
      } catch (err) {
        const isAbort = err instanceof Error && err.name === "AbortError";
        if (!isAbort) {
          // Only ever shown if NO text streamed before the failure — a
          // partial answer followed by a dropped connection is left as-is
          // rather than appending a confusing error after real content.
          if (!fullResponse.trim()) {
            const friendly = describeModelError(err);
            fullResponse = friendly;
            controller.enqueue(encoder.encode(friendly));
          } else {
            controller.enqueue(encoder.encode(`\n\n[The response was cut short: ${describeModelError(err)}]`));
          }
        }
      } finally {
        if (fullResponse.trim()) {
          await prisma.conversationMessage.create({
            data: { userId, conversationId, role: "assistant", content: fullResponse },
          });
          await prisma.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
        }
        controller.close();
      }
    },
  });
}

export async function POST(req: Request) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }

  const body = (await req.json()) as {
    conversationId?: number;
    message?: string;
    attachments?: IncomingAttachment[];
    regenerate?: boolean;
    mode?: "chat" | "voice";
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

  const conversation = await prisma.conversation.findFirst({ where: { id: conversationId, userId } });
  if (!conversation) {
    return Response.json({ error: "Conversation not found" }, { status: 404 });
  }

  let lastUserMessageId: number;
  let lastUserRawMessage: string;
  let attachments: StoredAttachment[];
  let actionNote: string | undefined;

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
        userId,
        conversationId,
        role: "user",
        content: message,
        attachments: {
          create: incoming.map((a) => ({
            userId,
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

    if (!ON_VERCEL && attachments.length === 0 && REMINDER_KEYWORDS.test(message)) {
      const intent = await extractReminderIntent(message, new Date().toISOString()).catch(() => null);
      if (intent) {
        const reminder = await prisma.reminder.create({
          data: {
            userId,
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
          data: { userId, conversationId, role: "assistant", content: fullText },
        });
        await prisma.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
        return new Response(emitSingleChunkStream(fullText), {
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
      }
    }

    const today = parseDateKey(localDateKey());

    // These legacy keyword-triggered extractors call Ollama directly and are
    // unreachable from Vercel — the Gemini path handles the same intents
    // through real tool-calling instead (see buildSystemPrompt/aiTools.ts).
    // Skipping them on Vercel avoids a pointless multi-second timeout before
    // falling through to the tool-calling chat flow below.
    if (!ON_VERCEL) {
      if (attachments.length === 0 && TASK_DELETE_KEYWORDS.test(message)) {
        const todaysTasks = await prisma.dailyTask.findMany({ where: { userId, date: today }, select: { id: true, title: true } });
        const matchedId = await extractTaskDeleteIntent(message, todaysTasks).catch(() => null);
        if (matchedId) {
          const target = todaysTasks.find((t) => t.id === matchedId)!;
          const fullText = `Delete "${target.title}"? This can't be undone.\n\n[[TASK_DELETE_CONFIRM:${target.id}]]`;
          await prisma.conversationMessage.create({ data: { userId, conversationId, role: "assistant", content: fullText } });
          await prisma.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
          return new Response(emitSingleChunkStream(fullText), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
        }
      } else if (attachments.length === 0 && TASK_RESCHEDULE_KEYWORDS.test(message)) {
        const openTasks = await prisma.dailyTask.findMany({
          where: { userId, date: today, status: { in: ["todo", "in_progress"] } },
          select: { id: true, title: true },
        });
        const intent = await extractTaskRescheduleIntent(message, openTasks).catch(() => null);
        if (intent) {
          const newDate = resolveRelativeDate(new Date(), intent);
          const moved = await prisma.dailyTask.update({
            where: { id: intent.taskId },
            data: { date: newDate, status: "todo" },
          });
          actionNote = `The user just moved this task: "${moved.title}" to ${relativeDayLabel(newDate)} (${newDate.toDateString()}). Acknowledge it in one short sentence. Do not change any other task.`;
        }
      } else if (attachments.length === 0 && TASK_ADD_KEYWORDS.test(message)) {
        const intent = await extractTaskAddIntent(message).catch(() => null);
        if (intent) {
          const existingMax = await prisma.dailyTask.aggregate({ where: { userId, date: today }, _max: { order: true } });
          const created = await prisma.dailyTask.create({
            data: { ...intent, userId, date: today, order: (existingMax._max.order ?? -1) + 1 },
          });
          actionNote = `The user just added this new task for today: "${created.title}". Acknowledge it in one short sentence. Do not invent or mark any other task.`;
        }
      } else if (attachments.length === 0 && TASK_COMPLETION_KEYWORDS.test(message)) {
        const openTasks = await prisma.dailyTask.findMany({
          where: { userId, date: today, status: { in: ["todo", "in_progress"] } },
          select: { id: true, title: true },
        });
        const matchedId = await extractTaskCompletionIntent(message, openTasks).catch(() => null);
        if (matchedId) {
          const completed = await prisma.dailyTask.update({
            where: { id: matchedId },
            data: { status: "completed", completedAt: new Date() },
          });
          // matchedId was selected from the already-open (todo/in_progress)
          // set above, so this is always a genuine fresh completion.
          await recordQualifyingActivity(userId, "task");
          await awardLeaderboardPoints(userId, "task_completed", "DailyTask", completed.id);
          actionNote = `The user just completed this task: "${completed.title}". Acknowledge it warmly in one short sentence, then ask what they'd like to work on next. Do not mark any other task as completed or claim anything else was finished.`;
        }
      }
    }
  }

  const { messages, useVision } = await buildMessages(userId, conversationId, lastUserMessageId, lastUserRawMessage, attachments, actionNote, body.mode);
  const stream = streamAndPersist(userId, conversationId, messages, useVision, req.signal);

  return new Response(stream, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
