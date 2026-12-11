import { prisma } from "@/lib/db";

/**
 * Compact location-state block for chat/voice — same "only what's actually
 * saved/permitted" rule as every other context block. Never includes raw
 * lat/lon in the prompt text (the model doesn't need exact coordinates to
 * reason, and this keeps precise location out of conversation transcripts);
 * tools that need the real coordinates read them directly from Settings.
 */
export async function buildLocationContextBlock(userId: string): Promise<string> {
  const settings = await prisma.settings.findUnique({ where: { userId } });
  if (!settings?.latitude || !settings?.longitude) {
    return "The user hasn't shared a location yet. If a question depends on where they are (weather, nearby places, local news, distances), ask one simple question like \"Which city or area should I search in?\" — don't guess a location.";
  }
  const label = settings.locationLabel ?? "an unspecified area (coordinates known, no place name resolved yet)";
  return `The user has shared their approximate location: ${label}. Use this for weather/nearby-places/local-news/distance questions without asking again — only ask if they explicitly want a DIFFERENT location for a specific question.`;
}
