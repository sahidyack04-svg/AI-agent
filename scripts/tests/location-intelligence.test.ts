// Integration tests for Location Intelligence. Matching this suite's
// existing convention (no live AI-provider calls in tests — see
// knowledge-studio.test.ts), these also never make a real network call to
// Nominatim/Overpass/Google News: global.fetch is temporarily stubbed so
// the REAL parsing and graceful-failure code paths run deterministically,
// without depending on an external service being up during CI.
import assert from "node:assert/strict";
import { prisma } from "@/lib/db";
import Parser from "rss-parser";
import { haversineKm, reverseGeocode, forwardGeocode, nearbyPlaces, localNews } from "@/lib/location";
import { buildLocationContextBlock } from "@/lib/locationContext";
import { createAiraTools } from "@/lib/aiTools";
import { testUserId, secondTestUserId } from "./testUsers";

const MARKER = "__TEST_LOCATION__";

async function withStubbedFetch<T>(stub: typeof fetch, fn: () => Promise<T>): Promise<T> {
  const original = global.fetch;
  global.fetch = stub;
  try {
    return await fn();
  } finally {
    global.fetch = original;
  }
}

function jsonResponse(body: unknown, ok = true): Response {
  return { ok, json: async () => body } as Response;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function callTool<T>(tool: any, input: unknown): Promise<T> {
  return (await tool.execute(input, { toolCallId: "test", messages: [] })) as T;
}

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("haversineKm: distance from a point to itself is zero", () => {
    assert.equal(haversineKm(12.97, 77.59, 12.97, 77.59), 0);
  });

  t.test("haversineKm: London to Paris is a real ~344km, not a guess", () => {
    const km = haversineKm(51.5074, -0.1278, 48.8566, 2.3522);
    assert.ok(km > 330 && km < 360, `expected ~344km, got ${km}`);
  });

  t.test("reverseGeocode: parses a real Nominatim-shaped response into city/state/country", async () => {
    const result = await withStubbedFetch(
      (async () => jsonResponse({ address: { city: "Chennai", state: "Tamil Nadu", country: "India" }, display_name: "Chennai, Tamil Nadu, India" })) as typeof fetch,
      () => reverseGeocode(13.08, 80.27),
    );
    assert.deepEqual(result, { label: "Chennai, Tamil Nadu, India", city: "Chennai", state: "Tamil Nadu", country: "India" });
  });

  t.test("reverseGeocode: a failed lookup returns null, never a guessed place", async () => {
    const result = await withStubbedFetch(
      (async () => jsonResponse({}, false)) as typeof fetch,
      () => reverseGeocode(0, 0),
    );
    assert.equal(result, null);
  });

  t.test("reverseGeocode: a network error returns null instead of throwing", async () => {
    const result = await withStubbedFetch(
      (async () => { throw new Error("network down"); }) as unknown as typeof fetch,
      () => reverseGeocode(0, 0),
    );
    assert.equal(result, null);
  });

  t.test("forwardGeocode: no results returns null, never a fabricated coordinate", async () => {
    const result = await withStubbedFetch((async () => jsonResponse([])) as typeof fetch, () => forwardGeocode(`${MARKER}-nonexistent-place-xyz`));
    assert.equal(result, null);
  });

  t.test("forwardGeocode: parses the first real result's coordinates", async () => {
    const result = await withStubbedFetch(
      (async () => jsonResponse([{ display_name: "Eiffel Tower, Paris, France", lat: "48.8584", lon: "2.2945" }])) as typeof fetch,
      () => forwardGeocode("Eiffel Tower"),
    );
    assert.deepEqual(result, { label: "Eiffel Tower, Paris, France", lat: 48.8584, lon: 2.2945 });
  });

  t.test("nearbyPlaces: sends the correct Overpass tag filter per category (regression test for quote construction)", async () => {
    const captured: { body: string | null } = { body: null };
    await withStubbedFetch(
      (async (_url: unknown, init?: { body?: string }) => {
        captured.body = init?.body ?? null;
        return jsonResponse({ elements: [] });
      }) as unknown as typeof fetch,
      () => nearbyPlaces(13.08, 80.27, "school"),
    );
    assert.ok(captured.body?.includes('["amenity"="school"]'), `Overpass query must contain a valid tag filter, got: ${captured.body}`);
  });

  t.test("nearbyPlaces: real elements are sorted by real distance; unnamed elements are skipped", async () => {
    const places = await withStubbedFetch(
      (async () =>
        jsonResponse({
          elements: [
            { tags: { name: "Far Library" }, lat: 13.2, lon: 80.5 },
            { tags: {}, lat: 13.081, lon: 80.271 }, // no name — must be skipped, never a placeholder entry
            { tags: { name: "Near Library" }, lat: 13.081, lon: 80.271 },
          ],
        })) as typeof fetch,
      () => nearbyPlaces(13.08, 80.27, "library"),
    );
    assert.equal(places.length, 2, "the unnamed OSM node must be filtered out");
    assert.equal(places[0].name, "Near Library");
    assert.ok(places[0].distanceKm < places[1].distanceKm);
  });

  t.test("nearbyPlaces: a failed request returns an empty list, never an invented place", async () => {
    const places = await withStubbedFetch((async () => jsonResponse({}, false)) as typeof fetch, () => nearbyPlaces(0, 0, "hospital"));
    assert.deepEqual(places, []);
  });

  t.test("localNews: a feed-parsing failure returns an empty list, never an invented headline", async () => {
    // rss-parser has no injectable client, so the module-level Parser
    // instance's own prototype method is stubbed directly — the real
    // catch-and-return-[] path in localNews() runs, just without a live
    // network call.
    const original = Parser.prototype.parseURL;
    Parser.prototype.parseURL = async () => {
      throw new Error("simulated feed failure");
    };
    try {
      const items = await localNews(`${MARKER} Nowhere City`);
      assert.deepEqual(items, []);
    } finally {
      Parser.prototype.parseURL = original;
    }
  });

  t.test("localNews: a real feed shape is parsed into honest headline objects", async () => {
    const original = Parser.prototype.parseURL;
    Parser.prototype.parseURL = async () =>
      ({ items: [{ title: `${MARKER} Local event - Some Publisher`, link: "https://example.com/a", isoDate: "2026-01-01T00:00:00Z" }] }) as never;
    try {
      const items = await localNews(`${MARKER} Somewhere City`);
      assert.equal(items.length, 1);
      assert.equal(items[0].url, "https://example.com/a");
      assert.equal(items[0].publishedAt, "2026-01-01T00:00:00Z");
    } finally {
      Parser.prototype.parseURL = original;
    }
  });

  t.test("buildLocationContextBlock: no location set -> asks one simple question, never guesses a city", async () => {
    const userId = testUserId();
    await prisma.settings.upsert({ where: { userId }, update: { latitude: null, longitude: null }, create: { userId } });
    const block = await buildLocationContextBlock(userId);
    assert.ok(block.toLowerCase().includes("which city"), "must prompt for a location rather than guessing one");
  });

  t.test("buildLocationContextBlock: location set -> states it plainly and says not to ask again", async () => {
    const userId = testUserId();
    try {
      await prisma.settings.upsert({ where: { userId }, update: { latitude: 13.08, longitude: 80.27, locationLabel: `${MARKER} Chennai, India` }, create: { userId, latitude: 13.08, longitude: 80.27, locationLabel: `${MARKER} Chennai, India` } });
      const block = await buildLocationContextBlock(userId);
      assert.ok(block.includes(`${MARKER} Chennai, India`));
      assert.ok(block.toLowerCase().includes("don't ask again") || block.toLowerCase().includes("without asking again"));
    } finally {
      await prisma.settings.update({ where: { userId }, data: { latitude: null, longitude: null, locationLabel: null } });
    }
  });

  t.test("get_location tool: never includes raw latitude/longitude in its returned payload", async () => {
    const userId = testUserId();
    try {
      await prisma.settings.upsert({ where: { userId }, update: { latitude: 13.08, longitude: 80.27 }, create: { userId, latitude: 13.08, longitude: 80.27 } });
      const tools = createAiraTools(userId);
      const result = await callTool<Record<string, unknown>>(tools.get_location, {});
      assert.equal(result.hasLocation, true);
      assert.ok(!("latitude" in result) && !("longitude" in result), "precise coordinates must never be echoed back in a tool result");
    } finally {
      await prisma.settings.update({ where: { userId }, data: { latitude: null, longitude: null } });
    }
  });

  t.test("get_local_weather/get_nearby_places/get_distance_to: honestly refuse without guessing when no location is set", async () => {
    const userId = testUserId();
    await prisma.settings.upsert({ where: { userId }, update: { latitude: null, longitude: null }, create: { userId } });
    const tools = createAiraTools(userId);

    const weather = await callTool<{ ok: boolean }>(tools.get_local_weather, {});
    assert.equal(weather.ok, false);

    const nearby = await callTool<{ ok: boolean }>(tools.get_nearby_places, { category: "library" });
    assert.equal(nearby.ok, false);

    const distance = await callTool<{ ok: boolean }>(tools.get_distance_to, { placeName: "Eiffel Tower" });
    assert.equal(distance.ok, false);
  });

  t.test("AI tool isolation: a user's location tools only ever read their own saved settings", async () => {
    const userId = testUserId();
    const otherUserId = secondTestUserId();
    try {
      await prisma.settings.upsert({ where: { userId: otherUserId }, update: { locationLabel: `${MARKER} Other User City` }, create: { userId: otherUserId, locationLabel: `${MARKER} Other User City` } });
      await prisma.settings.upsert({ where: { userId }, update: { locationLabel: `${MARKER} This User City` }, create: { userId, locationLabel: `${MARKER} This User City` } });

      const tools = createAiraTools(userId);
      const result = await callTool<{ locationLabel: string | null }>(tools.get_location, {});
      assert.equal(result.locationLabel, `${MARKER} This User City`);
      assert.notEqual(result.locationLabel, `${MARKER} Other User City`);
    } finally {
      await prisma.settings.update({ where: { userId }, data: { locationLabel: null } });
      await prisma.settings.update({ where: { userId: otherUserId }, data: { locationLabel: null } });
    }
  });
}
