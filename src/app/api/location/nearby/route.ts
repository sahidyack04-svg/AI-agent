import { prisma } from "@/lib/db";
import { nearbyPlaces, NEARBY_CATEGORIES, type NearbyCategory } from "@/lib/location";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function GET(req: Request) {
  try {
    const userId = await requireUserId();
    const { searchParams } = new URL(req.url);
    const categoryParam = searchParams.get("category");
    const category = (NEARBY_CATEGORIES as readonly string[]).includes(categoryParam ?? "") ? (categoryParam as NearbyCategory) : null;
    if (!category) return Response.json({ error: `category must be one of: ${NEARBY_CATEGORIES.join(", ")}` }, { status: 400 });

    const settings = await prisma.settings.findUnique({ where: { userId } });
    if (!settings?.latitude || !settings?.longitude) {
      return Response.json({ places: [], message: "No location is set yet — share your location in Settings first." });
    }

    const places = await nearbyPlaces(settings.latitude, settings.longitude, category);
    return Response.json({ places });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
