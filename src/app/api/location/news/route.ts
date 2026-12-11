import { prisma } from "@/lib/db";
import { localNews } from "@/lib/location";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function GET() {
  try {
    const userId = await requireUserId();
    const settings = await prisma.settings.findUnique({ where: { userId } });
    if (!settings?.locationLabel) {
      return Response.json({ items: [], message: "No location is set yet — share your location in Settings first." });
    }
    const items = await localNews(settings.locationLabel);
    return Response.json({ items, locationLabel: settings.locationLabel });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
