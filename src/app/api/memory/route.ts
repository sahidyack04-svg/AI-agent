import { prisma } from "@/lib/db";

export async function GET() {
  const entries = await prisma.memoryEntry.findMany({ orderBy: { createdAt: "desc" } });
  return Response.json(entries);
}

export async function POST(req: Request) {
  const { label, content, pinned } = (await req.json()) as {
    label?: string;
    content?: string;
    pinned?: boolean;
  };
  if (!label?.trim() || !content?.trim()) {
    return Response.json({ error: "label and content are required" }, { status: 400 });
  }
  const entry = await prisma.memoryEntry.create({
    data: { label: label.trim(), content: content.trim(), pinned: pinned ?? true },
  });
  return Response.json(entry);
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = Number(searchParams.get("id"));
  if (!id) return Response.json({ error: "id is required" }, { status: 400 });
  await prisma.memoryEntry.delete({ where: { id } });
  return Response.json({ ok: true });
}
