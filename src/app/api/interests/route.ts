import { prisma } from "@/lib/db";

export async function GET() {
  const interests = await prisma.interest.findMany({ orderBy: { createdAt: "asc" } });
  return Response.json(interests);
}

export async function POST(req: Request) {
  const { label } = (await req.json()) as { label?: string };
  if (!label?.trim()) return Response.json({ error: "label is required" }, { status: 400 });

  const { INTEREST_CATALOG } = await import("@/lib/discoverySources");
  const isCustom = !(INTEREST_CATALOG as readonly string[]).includes(label.trim());

  const interest = await prisma.interest.upsert({
    where: { label: label.trim() },
    update: {},
    create: { label: label.trim(), isCustom },
  });
  return Response.json(interest);
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = Number(searchParams.get("id"));
  if (!id) return Response.json({ error: "id is required" }, { status: 400 });
  await prisma.interest.delete({ where: { id } });
  return Response.json({ ok: true });
}
