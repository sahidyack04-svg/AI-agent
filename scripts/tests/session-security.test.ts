// Tests the REAL authentication primitive — auth.api.getSession() backed by
// the database — not a mock. src/lib/session.ts's requireUserId() is a two-
// line wrapper around exactly this call (it can't be invoked directly here
// since next/headers only works inside a live Next.js request), so proving
// getSession()'s behavior is proving the actual mechanism every route and
// AI tool depends on.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";

const MARKER = "__TEST_SESSION__";

// Better Auth signs its session cookie (value is `${token}.${signature}`), so
// a Cookie header built from the raw DB token alone fails signature
// verification and never authenticates — this must reuse the real
// Set-Cookie header Better Auth itself issues via asResponse, not a
// hand-rolled reconstruction of it.
function cookieHeaderFromSetCookie(setCookie: string): string {
  // Node's fetch joins multiple Set-Cookie headers with ", " into one string.
  // A generic `\w+=` boundary regex fails here because "better-auth." itself
  // contains a hyphen (not a \w character), so split on the literal prefix
  // we actually expect instead of a generic word-boundary heuristic.
  const sessionTokenPart = setCookie
    .split(/,\s*(?=better-auth\.)/)
    .map((part) => part.trim())
    .find((part) => part.startsWith("better-auth.session_token="));
  if (!sessionTokenPart) throw new Error(`No session_token cookie in Set-Cookie header: ${setCookie}`);
  return sessionTokenPart.split(";")[0];
}

function cookieHeaders(cookieHeader: string): Headers {
  return new Headers({ cookie: cookieHeader });
}

async function createSignedInUser(): Promise<{ userId: string; email: string; token: string; cookieHeader: string; password: string }> {
  const email = `${MARKER.toLowerCase()}-${randomUUID()}@aira.test`;
  const password = `Pw-${randomUUID()}`;
  const res = (await auth.api.signUpEmail({ body: { email, password, name: MARKER }, asResponse: true })) as Response;
  const setCookie = res.headers.get("set-cookie");
  if (!setCookie) throw new Error("signUpEmail did not set a session cookie");
  const cookieHeader = cookieHeaderFromSetCookie(setCookie);

  const session = await prisma.session.findFirst({ where: { user: { email } }, orderBy: { createdAt: "desc" } });
  if (!session) throw new Error("signUpEmail did not create a session row");
  return { userId: session.userId, email, token: session.token, cookieHeader, password };
}

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("a valid session authenticates the correct user", async () => {
    const { userId, cookieHeader } = await createSignedInUser();
    try {
      const result = await auth.api.getSession({ headers: cookieHeaders(cookieHeader) });
      assert.ok(result, "a freshly created session must authenticate");
      assert.equal(result!.user.id, userId, "getSession must resolve to the user who actually owns this session, not any other user");
    } finally {
      await prisma.user.deleteMany({ where: { id: userId } });
    }
  });

  t.test("an expired session is rejected", async () => {
    const { userId, token, cookieHeader } = await createSignedInUser();
    try {
      await prisma.session.updateMany({ where: { token }, data: { expiresAt: new Date(Date.now() - 60_000) } });
      const result = await auth.api.getSession({ headers: cookieHeaders(cookieHeader) });
      assert.equal(result, null, "a session past its expiresAt must never authenticate");
    } finally {
      await prisma.user.deleteMany({ where: { id: userId } });
    }
  });

  t.test("logout invalidates the session — both the DB row and subsequent getSession calls", async () => {
    const { userId, token, cookieHeader } = await createSignedInUser();
    try {
      const before = await auth.api.getSession({ headers: cookieHeaders(cookieHeader) });
      assert.ok(before, "sanity check: session must be valid before sign-out");

      await auth.api.signOut({ headers: cookieHeaders(cookieHeader) });

      const row = await prisma.session.findFirst({ where: { token } });
      assert.equal(row, null, "sign-out must delete the session row, not just tell the client to forget it");

      const after = await auth.api.getSession({ headers: cookieHeaders(cookieHeader) });
      assert.equal(after, null, "a signed-out session token must never authenticate again");
    } finally {
      await prisma.user.deleteMany({ where: { id: userId } });
    }
  });

  t.test("a logged-out session cannot be used to read data — the exact check requireUserId() performs", async () => {
    const { userId, cookieHeader } = await createSignedInUser();
    try {
      await auth.api.signOut({ headers: cookieHeaders(cookieHeader) });
      const session = await auth.api.getSession({ headers: cookieHeaders(cookieHeader) });
      // This IS the real check: src/lib/session.ts's requireUserId() does
      // `const session = await auth.api.getSession(...); if (!session) throw UnauthorizedError`.
      assert.equal(session, null, "requireUserId()'s underlying check must see no session and must reject the request");
    } finally {
      await prisma.user.deleteMany({ where: { id: userId } });
    }
  });

  t.test("user A's session resolves only to user A's id, and a query scoped by it never reaches user B's data", async () => {
    const userA = await createSignedInUser();
    const userB = await createSignedInUser();
    const privateTaskForB = await prisma.dailyTask.create({
      data: { userId: userB.userId, title: `${MARKER} B's private task`, date: new Date(), status: "todo" },
    });
    try {
      const sessionResult = await auth.api.getSession({ headers: cookieHeaders(userA.cookieHeader) });
      assert.ok(sessionResult);
      const resolvedUserId = sessionResult!.user.id;
      assert.equal(resolvedUserId, userA.userId);
      assert.notEqual(resolvedUserId, userB.userId, "user A's session must never resolve to user B's id");

      const tasksVisibleToA = await prisma.dailyTask.findMany({ where: { userId: resolvedUserId, title: { startsWith: MARKER } } });
      assert.ok(!tasksVisibleToA.some((task) => task.id === privateTaskForB.id), "a query scoped by A's resolved session userId must never return B's task");
    } finally {
      await prisma.dailyTask.deleteMany({ where: { id: privateTaskForB.id } });
      await prisma.user.deleteMany({ where: { id: { in: [userA.userId, userB.userId] } } });
    }
  });

  t.test("an invalid (never-issued) session token is rejected", async () => {
    const result = await auth.api.getSession({ headers: cookieHeaders(`better-auth.session_token=${randomUUID()}.fake-signature`) });
    assert.equal(result, null, "a token that was never issued by signUpEmail/signInEmail must never authenticate");
  });

  t.test("a tampered session token (one character flipped from a real, correctly-signed cookie) is rejected", async () => {
    const { userId, cookieHeader } = await createSignedInUser();
    try {
      const idx = cookieHeader.indexOf("=") + 1;
      const value = cookieHeader.slice(idx);
      const flippedChar = value[0] === "a" ? "b" : "a";
      const tamperedValue = flippedChar + value.slice(1);
      const tamperedHeader = cookieHeader.slice(0, idx) + tamperedValue;
      const result = await auth.api.getSession({ headers: cookieHeaders(tamperedHeader) });
      assert.equal(result, null, "a modified token must not authenticate as the original session's user");
    } finally {
      await prisma.user.deleteMany({ where: { id: userId } });
    }
  });

  t.test("an empty or missing session cookie never authenticates", async () => {
    const resultNoCookie = await auth.api.getSession({ headers: new Headers() });
    assert.equal(resultNoCookie, null);
    const resultEmptyCookie = await auth.api.getSession({ headers: cookieHeaders("better-auth.session_token=") });
    assert.equal(resultEmptyCookie, null);
  });

  t.test("change-password: wrong current password is rejected and the real password still works afterward", async () => {
    const { userId, email, cookieHeader, password } = await createSignedInUser();
    try {
      await assert.rejects(
        () =>
          auth.api.changePassword({
            headers: cookieHeaders(cookieHeader),
            body: { currentPassword: "definitely-not-the-real-password", newPassword: "newPassword123" },
          }),
        "a wrong current password must be rejected, not silently accepted",
      );
      const stillWorks = await auth.api.signInEmail({ body: { email, password } });
      assert.ok(stillWorks, "the original password must still work — a rejected change must not have altered it");
    } finally {
      await prisma.user.deleteMany({ where: { id: userId } });
    }
  });

  t.test("change-password: correct current password succeeds, is hashed, and the account can sign in with the new one", async () => {
    const { userId, email, cookieHeader, password } = await createSignedInUser();
    try {
      const newPassword = `NewPw-${randomUUID()}`;
      const result = await auth.api.changePassword({
        headers: cookieHeaders(cookieHeader),
        body: { currentPassword: password, newPassword },
      });
      assert.ok(result, "a correct current password must be accepted");

      const account = await prisma.account.findFirst({ where: { userId, providerId: "credential" } });
      assert.ok(account?.password, "the account must still have a password hash after changing it");
      assert.notEqual(account!.password, newPassword, "the stored credential must be a hash, never the plaintext new password");
      assert.notEqual(account!.password, password, "the stored hash must actually have changed from the old password's hash");

      const signInWithNew = await auth.api.signInEmail({ body: { email, password: newPassword } });
      assert.ok(signInWithNew, "signing in with the new password must succeed");

      await assert.rejects(
        () => auth.api.signInEmail({ body: { email, password } }),
        "the old password must no longer authenticate after a successful change",
      );
    } finally {
      await prisma.user.deleteMany({ where: { id: userId } });
    }
  });

  t.test("change-password with revokeOtherSessions: true invalidates every other session for the account", async () => {
    const { userId, cookieHeader, password } = await createSignedInUser();
    try {
      // A second, independent session for the SAME account (simulating a second device).
      const secondSignIn = (await auth.api.signInEmail({
        body: { email: (await prisma.user.findUniqueOrThrow({ where: { id: userId } })).email, password },
        asResponse: true,
      })) as Response;
      const secondCookie = cookieHeaderFromSetCookie(secondSignIn.headers.get("set-cookie")!);

      const secondSessionBefore = await auth.api.getSession({ headers: cookieHeaders(secondCookie) });
      assert.ok(secondSessionBefore, "sanity check: the second device's session must be valid before the password change");

      const newPassword = `NewPw-${randomUUID()}`;
      const changeRes = (await auth.api.changePassword({
        headers: cookieHeaders(cookieHeader),
        body: { currentPassword: password, newPassword, revokeOtherSessions: true },
        asResponse: true,
      })) as Response;
      const setCookie = changeRes.headers.get("set-cookie");
      const freshCookie = setCookie ? cookieHeaderFromSetCookie(setCookie) : null;

      const secondSessionAfter = await auth.api.getSession({ headers: cookieHeaders(secondCookie) });
      assert.equal(secondSessionAfter, null, "the second device's old session must be invalidated by the password change");

      // revokeOtherSessions revokes EVERY session including the one that
      // made the request, then issues a brand-new cookie in the response —
      // the old cookie used to call changePassword is intentionally dead too.
      assert.ok(freshCookie, "a fresh session cookie must be issued to the device that performed the change");
      const firstSessionAfter = await auth.api.getSession({ headers: cookieHeaders(freshCookie!) });
      assert.ok(firstSessionAfter, "the device that initiated the password change must remain authenticated via its newly issued session");
    } finally {
      await prisma.user.deleteMany({ where: { id: userId } });
    }
  });
}
