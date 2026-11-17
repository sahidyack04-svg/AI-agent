import { prisma } from "@/lib/db";

async function getOrCreateSettings() {
  return prisma.settings.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1 },
  });
}

export async function GET() {
  const settings = await getOrCreateSettings();
  return Response.json(settings);
}

function nextTimeToday(hhmm: string): Date {
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1);
  return d;
}

async function syncDiscoveryDigestReminder(enabled: boolean, time: string) {
  const existing = await prisma.reminder.findFirst({ where: { isDiscoveryDigest: true } });

  if (!enabled) {
    if (existing) await prisma.reminder.update({ where: { id: existing.id }, data: { status: "cancelled" } });
    return;
  }

  if (existing) {
    await prisma.reminder.update({
      where: { id: existing.id },
      data: { dueAt: nextTimeToday(time), status: "scheduled" },
    });
  } else {
    await prisma.reminder.create({
      data: {
        text: "Your daily discovery summary",
        dueAt: nextTimeToday(time),
        channel: "whatsapp",
        repeat: "daily",
        status: "scheduled",
        isDiscoveryDigest: true,
      },
    });
  }
}

export async function PUT(req: Request) {
  const body = await req.json();

  const allowed = [
    "userName",
    "voiceEnabled",
    "autoGreeting",
    "preferredVoice",
    "speechRate",
    "speechVolume",
    "speechLang",
    "theme",
    "galaxyIntensity",
    "latitude",
    "longitude",
    "locationLabel",
    "whatsappDiscoverySummary",
    "discoverySummaryTime",
  ] as const;

  const data: Record<string, unknown> = {};
  for (const key of allowed) {
    if (key in body) data[key] = body[key];
  }

  await getOrCreateSettings();
  const updated = await prisma.settings.update({ where: { id: 1 }, data });

  if ("whatsappDiscoverySummary" in data || "discoverySummaryTime" in data) {
    await syncDiscoveryDigestReminder(updated.whatsappDiscoverySummary, updated.discoverySummaryTime);
  }

  return Response.json(updated);
}
