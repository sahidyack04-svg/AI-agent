// Maps a better-auth client error ({ code?, status, message? }) to accurate,
// user-facing text. The raw error never reaches the UI directly: better-auth
// messages can be a validation-library string (e.g. "[body.email] Invalid
// email address") or, on an unhandled server crash, nothing at all (just a
// bare status) — see the sign-up/sign-in pages for how BetterAuthError
// (missing BETTER_AUTH_SECRET) surfaced as a bare 500 with no message/code.
export type AuthClientError = { code?: string | null; status?: number; message?: string | null };

export function authErrorMessage(error: AuthClientError, context: "sign-up" | "sign-in"): string {
  switch (error.code) {
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
    case "USER_ALREADY_EXISTS":
      return "An account with this email already exists. Please sign in instead.";
    case "VALIDATION_ERROR":
    case "INVALID_EMAIL":
      return "Please enter a valid email address.";
    case "PASSWORD_TOO_SHORT":
      return "Password must be at least 8 characters.";
    case "PASSWORD_TOO_LONG":
      return "Password must be at most 128 characters.";
    case "INVALID_PASSWORD":
      return "Please enter a password.";
    case "INVALID_EMAIL_OR_PASSWORD":
      // Deliberately generic — never confirm or deny that an email is
      // registered, so this never becomes an account-enumeration oracle. The
      // "new here?" nudge is equally true whether the email doesn't exist or
      // the password was wrong, so it adds guidance without leaking which.
      return "Incorrect email or password. New here? Create an account below.";
  }

  if (error.status === 429) {
    return "Too many attempts. Please wait a moment and try again.";
  }

  if (error.status && error.status >= 500) {
    // The server rejected the request for a reason that has nothing to do
    // with what the user typed (e.g. a misconfiguration) — never blame their
    // email/password for this. Technical detail stays server-side; better-auth
    // already logs the real cause there.
    return context === "sign-up"
      ? "Account creation is temporarily unavailable. Please try again shortly."
      : "Sign-in is temporarily unavailable. Please try again shortly.";
  }

  return context === "sign-up"
    ? "Couldn't create your account. Please try again."
    : "Couldn't sign in. Please try again.";
}
