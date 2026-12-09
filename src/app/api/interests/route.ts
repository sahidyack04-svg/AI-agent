import { prisma } from "@/lib/db";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function GET() {
  try {
    const userId = await requireUserId();
    const interests = await prisma.interest.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
    return Response.json(interests);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const { label } = (await req.json()) as { label?: string };
    if (!label?.trim()) return Response.json({ error: "label is required" }, { status: 400 });

    const { INTEREST_CATALOG } = await import("@/lib/discoverySources");
    const isCustom = !(INTEREST_CATALOG as readonly string[]).includes(label.trim());

    const interest = await prisma.interest.upsert({
      where: { userId_label: { userId, label: label.trim() } },
      update: {},
      create: { userId, label: label.trim(), isCustom },
    });
    return Response.json(interest);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function DELETE(req: Request) {
  try {
    const userId = await requireUserId();
    const { searchParams } = new URL(req.url);
    const id = Number(searchParams.get("id"));
    if (!id) return Response.json({ error: "id is required" }, { status: 400 });

    const existing = await prisma.interest.findFirst({ where: { id, userId } });
    if (!existing) return Response.json({ ok: true, alreadyDeleted: true });

    await prisma.interest.delete({ where: { id } });
    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
