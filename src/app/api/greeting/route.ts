import { prisma } from "@/lib/db";

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function greetingForHour(hour: number): string {
  if (hour < 5) return "Still up? I'm here if you need anything.";
  if (hour < 12) return "Good morning! How are you doing today?";
  if (hour < 17) return "Good afternoon! How's your day going so far?";
  if (hour < 21) return "Good evening! How are you doing today?";
  return "Winding down for the night? How are you doing?";
}

export async function POST() {
  const existingToday = await prisma.conversationMessage.findFirst({
    where: { createdAt: { gte: startOfToday() } },
  });

  if (existingToday) {
    return Response.json({ inserted: false, reason: "already_active_today" });
  }

  const text = greetingForHour(new Date().getHours());
  const message = await prisma.conversationMessage.create({
    data: { role: "assistant", content: text },
  });

  return Response.json({ inserted: true, message });
}
