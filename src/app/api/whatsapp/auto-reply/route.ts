import { prisma } from "@/lib/db";
import { requireWhatsAppOwnerUserId, notWhatsAppOwnerResponse, NotWhatsAppOwnerError, UnauthorizedError } from "@/lib/whatsappOwner";
import { unauthorizedResponse } from "@/lib/session";
import { currentMonthUsage, currentYearMonth, WHATSAPP_FREE_TIER_MONTHLY_LIMIT } from "@/lib/whatsappInbound";

export async function GET() {
  try {
    const userId = await requireWhatsAppOwnerUserId();
    const settings = await prisma.settings.findUnique({ where: { userId } });
    const usedThisMonth = await currentMonthUsage(userId);
    return Response.json({
      connected: true,
      enabled: settings?.whatsappAutoReplyEnabled ?? false,
      usage: { yearMonth: currentYearMonth(), count: usedThisMonth, freeLimit: WHATSAPP_FREE_TIER_MONTHLY_LIMIT },
    });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    if (err instanceof NotWhatsAppOwnerError) return notWhatsAppOwnerResponse();
    throw err;
  }
}

export async function PATCH(req: Request) {
  try {
    const userId = await requireWhatsAppOwnerUserId();
    const body = (await req.json()) as { enabled?: boolean };
    if (typeof body.enabled !== "boolean") return Response.json({ error: "enabled (boolean) is required" }, { status: 400 });

    await prisma.settings.upsert({
      where: { userId },
      update: { whatsappAutoReplyEnabled: body.enabled },
      create: { userId, whatsappAutoReplyEnabled: body.enabled },
    });
    return Response.json({ ok: true, enabled: body.enabled });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    if (err instanceof NotWhatsAppOwnerError) return notWhatsAppOwnerResponse();
    throw err;
  }
}
