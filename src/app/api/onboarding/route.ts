import { prisma } from "@/lib/db";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

const MAX_NAME_LENGTH = 60;

export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const { userName, isGuest } = (await req.json()) as { userName?: string; isGuest?: boolean };
    const trimmed = userName?.trim();

    if (!trimmed) {
      return Response.json({ error: "Please enter a name." }, { status: 400 });
    }
    if (trimmed.length > MAX_NAME_LENGTH) {
      return Response.json({ error: `Name must be ${MAX_NAME_LENGTH} characters or fewer.` }, { status: 400 });
    }

    try {
      // Upsert on this user's Settings row only ever touches userName (and,
      // for the guest quick-start flow, isGuest) here, so any other profile
      // fields already saved are preserved, and re-running onboarding never
      // creates a duplicate profile. isGuest is only ever set to true here,
      // on first onboarding — never silently flipped back to false.
      await prisma.settings.upsert({
        where: { userId },
        update: { userName: trimmed, ...(isGuest ? { isGuest: true } : {}) },
        create: { userId, userName: trimmed, isGuest: Boolean(isGuest) },
      });

      const conversation = await prisma.conversation.create({ data: { userId, title: "New chat" } });
      const message = await prisma.conversationMessage.create({
        data: {
          userId,
          conversationId: conversation.id,
          role: "assistant",
          content: `Nice to meet you, ${trimmed}! How was your day today?`,
        },
      });

      return Response.json({ conversationId: conversation.id, message });
    } catch (err) {
      console.error("[onboarding] failed to save userName:", err);
      return Response.json(
        { error: "The database is unavailable right now, so your name couldn't be saved. Please try again in a moment." },
        { status: 503 },
      );
    }
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
