import { prisma } from "@/lib/db";
import { requireWhatsAppOwnerUserId, notWhatsAppOwnerResponse, NotWhatsAppOwnerError, UnauthorizedError } from "@/lib/whatsappOwner";
import { unauthorizedResponse } from "@/lib/session";

export async function GET() {
  try {
    const userId = await requireWhatsAppOwnerUserId();
    const contacts = await prisma.whatsAppContact.findMany({ where: { userId }, orderBy: { createdAt: "desc" } });
    return Response.json(contacts);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    if (err instanceof NotWhatsAppOwnerError) return notWhatsAppOwnerResponse();
    throw err;
  }
}

export async function POST(req: Request) {
  try {
    const userId = await requireWhatsAppOwnerUserId();
    const body = (await req.json()) as { phoneNumber?: string; displayName?: string; approved?: boolean };
    const phoneNumber = body.phoneNumber?.trim();
    if (!phoneNumber) return Response.json({ error: "phoneNumber is required" }, { status: 400 });

    const contact = await prisma.whatsAppContact.upsert({
      where: { userId_phoneNumber: { userId, phoneNumber } },
      update: { displayName: body.displayName ?? undefined, approved: body.approved ?? undefined },
      create: { userId, phoneNumber, displayName: body.displayName ?? null, approved: body.approved ?? true },
    });
    return Response.json(contact);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    if (err instanceof NotWhatsAppOwnerError) return notWhatsAppOwnerResponse();
    throw err;
  }
}

export async function PATCH(req: Request) {
  try {
    const userId = await requireWhatsAppOwnerUserId();
    const body = (await req.json()) as { id?: number; approved?: boolean; autoReplyEnabled?: boolean; displayName?: string };
    if (!body.id) return Response.json({ error: "id is required" }, { status: 400 });

    const existing = await prisma.whatsAppContact.findFirst({ where: { id: body.id, userId } });
    if (!existing) return Response.json({ error: "Not found" }, { status: 404 });

    const data: Record<string, unknown> = {};
    if (typeof body.approved === "boolean") data.approved = body.approved;
    if (typeof body.autoReplyEnabled === "boolean") data.autoReplyEnabled = body.autoReplyEnabled;
    if (typeof body.displayName === "string") data.displayName = body.displayName.trim() || null;

    const contact = await prisma.whatsAppContact.update({ where: { id: body.id }, data });
    return Response.json(contact);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    if (err instanceof NotWhatsAppOwnerError) return notWhatsAppOwnerResponse();
    throw err;
  }
}

export async function DELETE(req: Request) {
  try {
    const userId = await requireWhatsAppOwnerUserId();
    const { searchParams } = new URL(req.url);
    const id = Number(searchParams.get("id"));
    if (!id) return Response.json({ error: "id is required" }, { status: 400 });

    const existing = await prisma.whatsAppContact.findFirst({ where: { id, userId } });
    if (!existing) return Response.json({ ok: true, alreadyDeleted: true });

    await prisma.whatsAppContact.delete({ where: { id } });
    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    if (err instanceof NotWhatsAppOwnerError) return notWhatsAppOwnerResponse();
    throw err;
  }
}
