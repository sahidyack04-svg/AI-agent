import { prisma } from "@/lib/db";

export async function POST(req: Request) {
  const { userName } = (await req.json()) as { userName?: string };
  if (!userName?.trim()) {
    return Response.json({ error: "userName is required" }, { status: 400 });
  }

  await prisma.settings.upsert({
    where: { id: 1 },
    update: { userName: userName.trim() },
    create: { id: 1, userName: userName.trim() },
  });

  const conversation = await prisma.conversation.create({ data: { title: "New chat" } });
  const message = await prisma.conversationMessage.create({
    data: {
      conversationId: conversation.id,
      role: "assistant",
      content: `Nice to meet you, ${userName.trim()}! How was your day today?`,
    },
  });

  return Response.json({ conversationId: conversation.id, message });
}
