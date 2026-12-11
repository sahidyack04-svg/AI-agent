// Location Intelligence — real, free, no-key data sources only (same "no new
// paid API" rule as Knowledge Studio's embeddings): OpenStreetMap Nominatim
// for geocoding, Overpass for nearby real-world places, and the existing
// Google-News-RSS pattern (discoverySources.ts) for local news. Every
// function here returns null/[] on failure rather than inventing a result —
// "never invent nearby businesses, distances, opening hours or events."
import Parser from "rss-parser";

const NOMINATIM_BASE = "https://nominatim.openstreetmap.org";
const OVERPASS_BASE = "https://overpass-api.de/api/interpreter";
// Nominatim's usage policy requires a descriptive User-Agent identifying the
// application — not a key, just good-citizen identification for a free service.
const USER_AGENT = "AIRA-Personal-Assistant/1.0 (contact: app settings)";
const FETCH_TIMEOUT_MS = 8000;

export type ResolvedLocation = { label: string; city: string | null; state: string | null; country: string | null };

/** lat/lon -> a real place label via reverse geocoding. Null on failure — never guessed. */
export async function reverseGeocode(lat: number, lon: number): Promise<ResolvedLocation | null> {
  try {
    const url = new URL(`${NOMINATIM_BASE}/reverse`);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("lat", String(lat));
    url.searchParams.set("lon", String(lon));
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!res.ok) return null;
    const data = await res.json();
    const address = data.address ?? {};
    const city: string | null = address.city ?? address.town ?? address.village ?? address.suburb ?? null;
    const state: string | null = address.state ?? null;
    const country: string | null = address.country ?? null;
    const label = [city, state, country].filter(Boolean).join(", ") || data.display_name || null;
    if (!label) return null;
    return { label, city, state, country };
  } catch {
    return null;
  }
}

export type GeocodedPlace = { label: string; lat: number; lon: number };

/** A place name -> real coordinates via forward geocoding. Null when nothing matches — never a guessed location. */
export async function forwardGeocode(placeName: string): Promise<GeocodedPlace | null> {
  try {
    const url = new URL(`${NOMINATIM_BASE}/search`);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("q", placeName);
    url.searchParams.set("limit", "1");
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!res.ok) return null;
    const results = await res.json();
    const first = results[0];
    if (!first) return null;
    return { label: first.display_name, lat: Number(first.lat), lon: Number(first.lon) };
  } catch {
    return null;
  }
}

/** Real haversine great-circle distance in km — a deterministic calculation, not a guess, but explicitly NOT a driving distance. */
export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export const NEARBY_CATEGORIES = ["school", "library", "hospital", "shop", "restaurant", "park"] as const;
export type NearbyCategory = (typeof NEARBY_CATEGORIES)[number];

const OVERPASS_FILTER: Record<NearbyCategory, string> = {
  school: '["amenity"="school"]',
  library: '["amenity"="library"]',
  hospital: '["amenity"="hospital"]',
  shop: '["shop"]',
  restaurant: '["amenity"="restaurant"]',
  park: '["leisure"="park"]',
};

export type NearbyPlace = { name: string; distanceKm: number; lat: number; lon: number };

/**
 * Real OpenStreetMap places within radiusKm, sorted by real distance.
 * Returns [] on failure or when nothing is found — never a fabricated
 * placeholder entry. Unnamed OSM nodes are skipped (a place with no real
 * name isn't a useful suggestion).
 */
export async function nearbyPlaces(lat: number, lon: number, category: NearbyCategory, radiusKm = 5, limit = 10): Promise<NearbyPlace[]> {
  const radiusMeters = Math.round(radiusKm * 1000);
  const filter = OVERPASS_FILTER[category];
  const query = `[out:json][timeout:10];node${filter}(around:${radiusMeters},${lat},${lon});out center ${limit * 3};`;
  try {
    const res = await fetch(OVERPASS_BASE, {
      method: "POST",
      headers: { "Content-Type": "text/plain", "User-Agent": USER_AGENT },
      body: query,
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS + 4000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    const places: NearbyPlace[] = (data.elements ?? [])
      .filter((el: { tags?: { name?: string } }) => el.tags?.name)
      .map((el: { tags: { name: string }; lat: number; lon: number }) => ({
        name: el.tags.name,
        lat: el.lat,
        lon: el.lon,
        distanceKm: Math.round(haversineKm(lat, lon, el.lat, el.lon) * 10) / 10,
      }))
      .sort((a: NearbyPlace, b: NearbyPlace) => a.distanceKm - b.distanceKm)
      .slice(0, limit);
    return places;
  } catch {
    return [];
  }
}

export type LocalNewsItem = { title: string; source: string; url: string; publishedAt: string | null };

const newsParser = new Parser({ timeout: 10000 });

/** Real local headlines via the same free Google News RSS pattern discoverySources.ts already uses for interests. Empty array on failure — never invented headlines. */
export async function localNews(locationLabel: string, limit = 8): Promise<LocalNewsItem[]> {
  try {
    const params = new URLSearchParams({ q: `${locationLabel} news`, hl: "en-US", gl: "US", ceid: "US:en" });
    const feed = await newsParser.parseURL(`https://news.google.com/rss/search?${params}`);
    return (feed.items ?? []).slice(0, limit).map((item) => ({
      title: item.title ?? "Untitled",
      source: "Google News",
      url: item.link ?? "",
      publishedAt: item.isoDate ?? null,
    }));
  } catch {
    return [];
  }
}
