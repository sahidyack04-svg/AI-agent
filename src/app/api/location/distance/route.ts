import { prisma } from "@/lib/db";
import { forwardGeocode, haversineKm } from "@/lib/location";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json()) as { placeName?: string };
    const placeName = body.placeName?.trim();
    if (!placeName) return Response.json({ error: "placeName is required" }, { status: 400 });

    const settings = await prisma.settings.findUnique({ where: { userId } });
    if (!settings?.latitude || !settings?.longitude) {
      return Response.json({ error: "No location is set yet — share your location in Settings first." }, { status: 400 });
    }

    const target = await forwardGeocode(placeName);
    if (!target) return Response.json({ found: false, message: `Couldn't find a real location matching "${placeName}".` });

    const distanceKm = Math.round(haversineKm(settings.latitude, settings.longitude, target.lat, target.lon) * 10) / 10;
    return Response.json({ found: true, place: target.label, distanceKm, note: "Approximate straight-line distance, not driving distance." });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
