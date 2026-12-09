// Phase 9 — proves ephemeral-token minting never leaks the real API key
// into the URL/body (header only), fails clearly when unconfigured, and
// that a quota-shaped provider response is classified correctly for the
// token route's fallback messaging. Uses a stubbed global.fetch — no real
// network call, no real Gemini request, no billing implication whatsoever.
import assert from "node:assert/strict";
import { mintEphemeralToken, RealtimeConfigError, buildRealtimeSessionConfig } from "@/lib/realtimeSession";
import { isQuotaError } from "@/lib/modelRouter";

const ORIGINAL_FETCH = global.fetch;
const ORIGINAL_KEY = process.env.GOOGLE_GENERATIVE_AI_API_KEY;

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("mintEphemeralToken: sends the API key as a header, never in the URL or body", async () => {
    let capturedUrl = "";
    let capturedHeaders: Record<string, string> = {};
    let capturedBody = "";
    process.env.GOOGLE_GENERATIVE_AI_API_KEY = "__FAKE_TEST_KEY__";
    // @ts-expect-error -- stubbing global fetch for this test only
    global.fetch = async (url: string, init: { headers: Record<string, string>; body: string }) => {
      capturedUrl = String(url);
      capturedHeaders = init.headers;
      capturedBody = init.body;
      return { ok: true, json: async () => ({ name: "token/abc", expireTime: "2026-12-01T00:00:00Z" }) };
    };

    try {
      const config = buildRealtimeSessionConfig([], "system text");
      const token = await mintEphemeralToken(config);
      assert.equal(token.name, "token/abc");
      assert.ok(!capturedUrl.includes("__FAKE_TEST_KEY__"), "the API key must never appear in the URL");
      assert.ok(!capturedBody.includes("__FAKE_TEST_KEY__"), "the API key must never appear in the request body");
      assert.equal(capturedHeaders["x-goog-api-key"], "__FAKE_TEST_KEY__", "the API key must be sent as a header");
      const parsedBody = JSON.parse(capturedBody);
      assert.equal(parsedBody.uses, 1, "a minted token must only be usable to start one new session");
      assert.equal(parsedBody.bidiGenerateContentSetup.model, "models/gemini-3.8-live");
    } finally {
      global.fetch = ORIGINAL_FETCH;
      process.env.GOOGLE_GENERATIVE_AI_API_KEY = ORIGINAL_KEY;
    }
  });

  t.test("mintEphemeralToken: throws a clear, typed error when the server has no Gemini key configured", async () => {
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    try {
      const config = buildRealtimeSessionConfig([], "system text");
      await assert.rejects(() => mintEphemeralToken(config), RealtimeConfigError);
    } finally {
      process.env.GOOGLE_GENERATIVE_AI_API_KEY = ORIGINAL_KEY;
    }
  });

  t.test("a simulated 429/quota response is classified as a quota error, never silently retried on a pricier model", async () => {
    process.env.GOOGLE_GENERATIVE_AI_API_KEY = "__FAKE_TEST_KEY__";
    // @ts-expect-error -- stubbing global fetch for this test only
    global.fetch = async () => ({ ok: false, status: 429, text: async () => "RESOURCE_EXHAUSTED: quota exceeded" });

    try {
      const config = buildRealtimeSessionConfig([], "system text");
      await assert.rejects(
        () => mintEphemeralToken(config),
        (err: unknown) => {
          assert.ok(isQuotaError(err), "a 429/RESOURCE_EXHAUSTED response must be recognised as a quota error");
          return true;
        },
      );
    } finally {
      global.fetch = ORIGINAL_FETCH;
      process.env.GOOGLE_GENERATIVE_AI_API_KEY = ORIGINAL_KEY;
    }
  });
}
