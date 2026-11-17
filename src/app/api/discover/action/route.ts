import { prisma } from "@/lib/db";

export async function POST(req: Request) {
  const { id, action } = (await req.json()) as {
    id: number;
    action: "save" | "unsave" | "dismiss" | "not_interested";
  };
  if (!id || !action) return Response.json({ error: "id and action are required" }, { status: 400 });

  const data: Record<string, boolean> = {};
  if (action === "save") data.saved = true;
  if (action === "unsave") data.saved = false;
  if (action === "dismiss") data.dismissed = true;
  if (action === "not_interested") data.notInterested = true;

  const item = await prisma.discoveryItem.update({ where: { id }, data });
  return Response.json(item);
}
