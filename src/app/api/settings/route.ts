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
  ] as const;

  const data: Record<string, unknown> = {};
  for (const key of allowed) {
    if (key in body) data[key] = body[key];
  }

  await getOrCreateSettings();
  const updated = await prisma.settings.update({ where: { id: 1 }, data });
  return Response.json(updated);
}
