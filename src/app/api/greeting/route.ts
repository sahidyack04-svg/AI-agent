import { prisma } from "@/lib/db";

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function greetingForHour(hour: number, name: string | null): string {
  const who = name ? `, ${name}` : "";
  if (hour < 5) return `Still up${who}? I'm here if you need anything.`;
  if (hour < 12) return `Good morning${who}! How are you doing today?`;
  if (hour < 17) return `Good afternoon${who}! How's your day going so far?`;
  if (hour < 21) return `Good evening${who}! How was your day today?`;
  return `Winding down for the night${who}? How are you doing?`;
}

export async function POST() {
  const existingToday = await prisma.conversationMessage.findFirst({
    where: { createdAt: { gte: startOfToday() } },
  });

  if (existingToday) {
    return Response.json({ inserted: false, reason: "already_active_today" });
  }

  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  if (!settings?.userName) {
    return Response.json({ inserted: false, reason: "not_onboarded" });
  }

  const text = greetingForHour(new Date().getHours(), settings.userName);

  let conversation = await prisma.conversation.findFirst({ orderBy: { updatedAt: "desc" } });
  if (!conversation) {
    conversation = await prisma.conversation.create({ data: { title: "New chat" } });
  }

  const message = await prisma.conversationMessage.create({
    data: { conversationId: conversation.id, role: "assistant", content: text },
  });
  await prisma.conversation.update({ where: { id: conversation.id }, data: { updatedAt: new Date() } });

  return Response.json({ inserted: true, conversationId: conversation.id, message });
}
