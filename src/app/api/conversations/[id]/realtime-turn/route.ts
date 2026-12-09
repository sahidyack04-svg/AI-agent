import { prisma } from "@/lib/db";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

function deriveTitle(message: string): string {
  const base = message.trim() || "Voice conversation";
  return base.length > 48 ? `${base.slice(0, 48)}…` : base;
}

/**
 * Persists one completed real-time voice turn (user transcript + AIRA's
 * spoken reply transcript) into the SAME Conversation/ConversationMessage
 * rows Chat Mode and classic Voice Mode use — the Gemini Live session
 * already generated the reply itself, this route only saves it, never
 * generates one. Ownership is checked exactly like every other
 * conversation route (findFirst by id + userId before any write).
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }

  const id = Number((await params).id);
  const conversation = await prisma.conversation.findFirst({ where: { id, userId } });
  if (!conversation) return Response.json({ error: "Not found" }, { status: 404 });

  let body: { userText?: string; assistantText?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  const userText = (body.userText ?? "").trim();
  const assistantText = (body.assistantText ?? "").trim();
  if (!userText && !assistantText) {
    return Response.json({ error: "userText or assistantText is required." }, { status: 400 });
  }

  if (userText) {
    await prisma.conversationMessage.create({ data: { userId, conversationId: id, role: "user", content: userText } });
  }
  if (assistantText) {
    await prisma.conversationMessage.create({ data: { userId, conversationId: id, role: "assistant", content: assistantText } });
  }

  if (conversation.title === "New chat" && userText) {
    await prisma.conversation.update({ where: { id }, data: { title: deriveTitle(userText) } });
  } else {
    await prisma.conversation.update({ where: { id }, data: { updatedAt: new Date() } });
  }

  return Response.json({ ok: true });
}
