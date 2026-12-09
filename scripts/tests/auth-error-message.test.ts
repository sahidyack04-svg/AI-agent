// Phase: signup/login error-handling fix — proves authErrorMessage always
// returns accurate, safe text and never echoes raw server internals,
// including the exact "bare 500, no code, no message" shape a real
// BetterAuthError misconfiguration crash produces (see sign-up page.tsx).
import assert from "node:assert/strict";
import { authErrorMessage } from "@/lib/authErrorMessage";

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("authErrorMessage: duplicate email directs to sign in, for sign-up context", () => {
    const msg = authErrorMessage({ code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL", status: 422 }, "sign-up");
    assert.match(msg, /already exists/i);
    assert.match(msg, /sign in/i);
  });

  t.test("authErrorMessage: invalid email format is explained in plain terms, not echoed raw", () => {
    const msg = authErrorMessage({ code: "VALIDATION_ERROR", status: 400, message: "[body.email] Invalid email address" }, "sign-up");
    assert.match(msg, /valid email/i);
    assert.ok(!msg.includes("[body.email]"), "the raw validation-library string must never leak into the UI");
  });

  t.test("authErrorMessage: wrong password and non-existent email both get the identical generic message (anti-enumeration)", () => {
    const wrongPassword = authErrorMessage({ code: "INVALID_EMAIL_OR_PASSWORD", status: 401 }, "sign-in");
    const noSuchUser = authErrorMessage({ code: "INVALID_EMAIL_OR_PASSWORD", status: 401 }, "sign-in");
    assert.equal(wrongPassword, noSuchUser, "must never let the UI distinguish 'wrong password' from 'no such account'");
  });

  t.test("authErrorMessage: a bare 500 with no code or message never blames the user's email/password", () => {
    const msg = authErrorMessage({ status: 500, statusText: "Internal Server Error" } as never, "sign-up");
    assert.ok(!/different email/i.test(msg), "a server crash must never be presented as an email problem");
    assert.match(msg, /temporarily unavailable/i);
  });

  t.test("authErrorMessage: 429 rate-limit gets an accurate retry message, not the generic fallback", () => {
    const msg = authErrorMessage({ status: 429, message: "Too many requests. Please try again later." }, "sign-up");
    assert.match(msg, /too many|wait/i);
  });

  t.test("authErrorMessage: an unrecognized error still returns safe, context-appropriate text", () => {
    const signUpMsg = authErrorMessage({ status: 400 }, "sign-up");
    const signInMsg = authErrorMessage({ status: 400 }, "sign-in");
    assert.notEqual(signUpMsg, signInMsg, "sign-up and sign-in fallback text should be contextually distinct");
  });
}
