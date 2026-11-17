import { prisma } from "@/lib/db";

export async function GET() {
  const reminders = await prisma.reminder.findMany({ orderBy: { dueAt: "asc" } });
  return Response.json(reminders);
}

export async function POST(req: Request) {
  const body = (await req.json()) as {
    text: string;
    dueAt: string;
    channel?: "app" | "whatsapp";
    repeat?: "once" | "daily" | "weekly";
    status?: "pending_confirmation" | "scheduled";
  };

  if (!body.text?.trim() || !body.dueAt) {
    return Response.json({ error: "text and dueAt are required" }, { status: 400 });
  }
  const dueAt = new Date(body.dueAt);
  if (Number.isNaN(dueAt.getTime())) {
    return Response.json({ error: "dueAt is not a valid date" }, { status: 400 });
  }

  const reminder = await prisma.reminder.create({
    data: {
      text: body.text.trim(),
      dueAt,
      channel: body.channel ?? "app",
      repeat: body.repeat ?? "once",
      status: body.status ?? "scheduled",
    },
  });
  return Response.json(reminder);
}

export async function PATCH(req: Request) {
  const body = (await req.json()) as {
    id: number;
    done?: boolean;
    text?: string;
    dueAt?: string;
    repeat?: "once" | "daily" | "weekly";
    action?: "confirm" | "cancel" | "pause";
  };
  if (!body.id) {
    return Response.json({ error: "id is required" }, { status: 400 });
  }

  const data: Record<string, unknown> = {};
  if (typeof body.done === "boolean") data.done = body.done;
  if (body.text?.trim()) data.text = body.text.trim();
  if (body.dueAt) {
    const d = new Date(body.dueAt);
    if (Number.isNaN(d.getTime())) return Response.json({ error: "dueAt is not a valid date" }, { status: 400 });
    data.dueAt = d;
  }
  if (body.repeat) data.repeat = body.repeat;
  if (body.action === "confirm") data.status = "scheduled";
  if (body.action === "cancel") data.status = "cancelled";
  if (body.action === "pause") data.status = "pending_confirmation";

  const reminder = await prisma.reminder.update({ where: { id: body.id }, data });
  return Response.json(reminder);
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = Number(searchParams.get("id"));
  if (!id) return Response.json({ error: "id is required" }, { status: 400 });
  await prisma.reminder.delete({ where: { id } });
  return Response.json({ ok: true });
}
