import { prisma } from "@/lib/db";
import { requireWhatsAppOwnerUserId, notWhatsAppOwnerResponse, NotWhatsAppOwnerError, UnauthorizedError } from "@/lib/whatsappOwner";
import { unauthorizedResponse } from "@/lib/session";

const DEFAULT_LIMIT = 50;

export async function GET(req: Request) {
  try {
    const userId = await requireWhatsAppOwnerUserId();
    const { searchParams } = new URL(req.url);
    const limit = Math.min(Number(searchParams.get("limit")) || DEFAULT_LIMIT, 200);

    const [inbound, outbound] = await Promise.all([
      prisma.whatsAppInboundMessage.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: limit,
        include: { contact: true, outboundMessage: true },
      }),
      prisma.whatsAppOutboundMessage.findMany({
        where: { userId, status: "failed" },
        orderBy: { createdAt: "desc" },
        take: limit,
      }),
    ]);

    return Response.json({ inbound, failed: outbound });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    if (err instanceof NotWhatsAppOwnerError) return notWhatsAppOwnerResponse();
    throw err;
  }
}
