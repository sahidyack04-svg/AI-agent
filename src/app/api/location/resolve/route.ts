import { prisma } from "@/lib/db";
import { reverseGeocode } from "@/lib/location";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

// Called right after the client gets real browser geolocation coordinates —
// resolves them to a real place label (city/state/country) via free reverse
// geocoding and saves it to Settings.locationLabel. Never fabricates a label
// when the lookup fails; the raw lat/lon the client already saved still work
// for weather even if this label resolution fails.
export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json()) as { lat?: number; lon?: number };
    if (typeof body.lat !== "number" || typeof body.lon !== "number") {
      return Response.json({ error: "lat and lon are required" }, { status: 400 });
    }

    const resolved = await reverseGeocode(body.lat, body.lon);
    if (!resolved) {
      return Response.json({ ok: true, resolved: false, message: "Couldn't resolve a place name for this location right now." });
    }

    await prisma.settings.upsert({
      where: { userId },
      update: { locationLabel: resolved.label },
      create: { userId, locationLabel: resolved.label },
    });
    return Response.json({ ok: true, resolved: true, location: resolved });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
