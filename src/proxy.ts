import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

// Cheap cookie-presence check only — not a substitute for real session
// validation. Every route and AI tool still calls requireUserId() itself
// (see src/lib/session.ts), which verifies the session against the database.
// This proxy exists purely to redirect unauthenticated page loads to a
// public auth page instead of showing a broken app shell.
const PUBLIC_PATHS = ["/welcome", "/sign-in", "/sign-up"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const sessionCookie = getSessionCookie(request);
  const isPublicPath = PUBLIC_PATHS.includes(pathname);

  if (!sessionCookie && !isPublicPath) {
    // /welcome (name-only guest quick-start) is the default landing
    // experience; /sign-in and /sign-up remain directly reachable for anyone
    // who already knows they want the email/password path.
    const url = new URL("/welcome", request.url);
    url.searchParams.set("from", pathname);
    return NextResponse.redirect(url);
  }

  if (sessionCookie && isPublicPath) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
