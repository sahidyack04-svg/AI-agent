import { prisma } from "@/lib/db";
import { greetingPeriod, greetingWithName } from "@/lib/greeting";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

const FOLLOW_UP: Record<ReturnType<typeof greetingPeriod>, string> = {
  morning: "Ready to plan your day?",
  afternoon: "How's your day going?",
  evening: "How did your day go?",
  night: "Let's wrap up today's plans.",
};

function greetingForHour(hour: number, name: string | null): string {
  return `${greetingWithName(hour, name)}! ${FOLLOW_UP[greetingPeriod(hour)]}`;
}

export async function POST() {
  try {
    const userId = await requireUserId();

    const existingToday = await prisma.conversationMessage.findFirst({
      where: { userId, createdAt: { gte: startOfToday() } },
    });

    if (existingToday) {
      return Response.json({ inserted: false, reason: "already_active_today" });
    }

    const settings = await prisma.settings.findUnique({ where: { userId } });
    if (!settings?.userName) {
      return Response.json({ inserted: false, reason: "not_onboarded" });
    }

    const text = greetingForHour(new Date().getHours(), settings.userName);

    let conversation = await prisma.conversation.findFirst({ where: { userId }, orderBy: { updatedAt: "desc" } });
    if (!conversation) {
      conversation = await prisma.conversation.create({ data: { userId, title: "New chat" } });
    }

    const message = await prisma.conversationMessage.create({
      data: { userId, conversationId: conversation.id, role: "assistant", content: text },
    });
    await prisma.conversation.update({ where: { id: conversation.id }, data: { updatedAt: new Date() } });

    return Response.json({ inserted: true, conversationId: conversation.id, message });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
