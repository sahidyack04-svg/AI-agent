"use client";

/**
 * fetch() with a hard client-side timeout and a manual abort handle, so a slow
 * or stuck backend call (local-LLM generation, OCR, etc.) always resolves one
 * way or another instead of leaving a "Loading…" state stuck forever.
 */
export function abortableFetch(url: string, init: RequestInit, timeoutMs: number) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  const promise = fetch(url, { ...init, signal: controller.signal }).finally(() => clearTimeout(timeoutId));
  return { promise, controller };
}

/** True if `err` is the AbortError raised by cancelling or timing out an abortableFetch. */
export function isAbortError(err: unknown): err is DOMException {
  return err instanceof DOMException && err.name === "AbortError";
}

/** Distinguishes a user-initiated cancel (reason "user") from a timeout abort (no reason). */
export function wasUserCancelled(controller: AbortController): boolean {
  return controller.signal.reason === "user";
}
