"use client";

// Phase 9 — real-time, speech-to-speech Voice Mode via the Gemini Live API.
// Connects DIRECTLY from the browser to Google (lowest latency, Google's
// documented recommended pattern) using a short-lived ephemeral token
// minted by our own authenticated /api/realtime/token route — the
// permanent GOOGLE_GENERATIVE_AI_API_KEY never reaches this file. The
// session's model/system-instruction/tools are locked server-side into the
// token itself (src/lib/realtimeSession.ts); this hook deliberately sends
// no competing `config` to live.connect() so there is exactly one place
// that governs session behavior.
//
// Mic capture and playback use raw Web Audio (AudioWorklet + AudioContext),
// not SpeechRecognition/SpeechSynthesis — Gemini Live speaks and listens
// directly in PCM, and its own voice-activity detection is what makes
// barge-in genuinely real (not simulated): an `interrupted` signal from the
// server is the ONLY thing that flips playback off.
//
// Phase 9.1 hardening: every connection attempt is tagged with a generation
// number (connectionGenerationRef). Any callback or post-await step first
// checks whether its own generation is still the current one — if not, it
// is a leftover from a superseded attempt (a reconnect, a token refresh, or
// a user-initiated disconnect raced against an in-flight connect) and does
// nothing except release whatever resources it was holding. This is what
// makes reconnect/refresh/disconnect safe to call without leaking a
// WebSocket, two AudioContexts, or a live microphone stream each time.
import { useCallback, useEffect, useRef, useState } from "react";

export type RealtimeVoiceState = "idle" | "connecting" | "listening" | "thinking" | "speaking" | "interrupted" | "error";

type PendingToolCall = { id?: string; name?: string; args?: Record<string, unknown> };

const INPUT_SAMPLE_RATE = 16000;
const OUTPUT_SAMPLE_RATE = 24000;
const MAX_RECONNECT_ATTEMPTS = 3;
const TOKEN_REFRESH_MARGIN_MS = 5 * 60 * 1000; // re-mint ~5 min before the ~30 min token expiry
const CONNECT_TIMEOUT_MS = 15_000;

function base64ToInt16(base64: string): Int16Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Int16Array(bytes.buffer);
}

function int16ToBase64(pcm: Int16Array): string {
  const bytes = new Uint8Array(pcm.buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

// Mirrors the message style already used for classic Voice Mode's
// SpeechRecognition errors (src/hooks/useSpeechRecognition.ts) so mic
// problems read consistently across both Voice Modes.
function describeMicError(err: unknown): string {
  const name = err instanceof DOMException ? err.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "Microphone permission was denied. Allow microphone access in your browser settings and try again.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "No microphone found. Check your audio input device.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "Couldn't access your microphone — it may be in use by another app.";
  }
  return "Couldn't access your microphone.";
}

export function useRealtimeVoice(conversationId: number | null) {
  const [state, setState] = useState<RealtimeVoiceState>("idle");
  const [lastError, setLastError] = useState<string | null>(null);
  const [reconnecting, setReconnecting] = useState(false);
  const [userTranscript, setUserTranscript] = useState("");
  const [assistantTranscript, setAssistantTranscript] = useState("");

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the Live Session type from @google/genai, kept untyped here to avoid importing the SDK's whole type surface into this file's signature
  const sessionRef = useRef<any>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const nextPlaybackTimeRef = useRef(0);
  const scheduledSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const tokenExpireAtRef = useRef<number>(0);
  const reconnectAttemptsRef = useRef(0);
  const intentionalDisconnectRef = useRef(false);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const connectionGenerationRef = useRef(0);
  // Accumulate transcript text in refs (read synchronously on turnComplete)
  // rather than only in state — calling persistTurn from inside a setState
  // updater is a purity violation (React may invoke an updater more than
  // once) and was the one path that could double-save a turn.
  const userTranscriptRef = useRef("");
  const assistantTranscriptRef = useRef("");

  const flushPlayback = useCallback(() => {
    for (const src of scheduledSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // already stopped/finished — fine
      }
    }
    scheduledSourcesRef.current = [];
    if (outputAudioCtxRef.current) {
      nextPlaybackTimeRef.current = outputAudioCtxRef.current.currentTime;
    }
  }, []);

  const playChunk = useCallback((base64Pcm: string) => {
    const ctx = outputAudioCtxRef.current;
    if (!ctx) return;
    const pcm16 = base64ToInt16(base64Pcm);
    const float32 = new Float32Array(pcm16.length);
    for (let i = 0; i < pcm16.length; i++) float32[i] = pcm16[i] / 0x8000;

    const buffer = ctx.createBuffer(1, float32.length, OUTPUT_SAMPLE_RATE);
    buffer.copyToChannel(float32, 0);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const startAt = Math.max(ctx.currentTime, nextPlaybackTimeRef.current);
    source.start(startAt);
    nextPlaybackTimeRef.current = startAt + buffer.duration;
    scheduledSourcesRef.current.push(source);
    source.onended = () => {
      scheduledSourcesRef.current = scheduledSourcesRef.current.filter((s) => s !== source);
    };
  }, []);

  const persistTurn = useCallback(
    async (userText: string, assistantText: string) => {
      if (!conversationId || (!userText.trim() && !assistantText.trim())) return;
      try {
        await fetch(`/api/conversations/${conversationId}/realtime-turn`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userText, assistantText }),
        });
      } catch {
        // Best-effort — losing a transcript save must never crash an
        // in-progress voice session.
      }
    },
    [conversationId],
  );

  const relayToolCall = useCallback(async (call: PendingToolCall) => {
    try {
      const res = await fetch("/api/realtime/tool", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toolName: call.name, args: call.args ?? {} }),
      });
      return await res.json();
    } catch {
      return { ok: false, error: "Couldn't reach the server to run that action." };
    }
  }, []);

  // Pure resource cleanup — closes whatever session/audio/mic resources are
  // currently held. Does not touch connectionGenerationRef or
  // intentionalDisconnectRef; callers decide those separately, since
  // cleanup is needed both for a genuine user-initiated disconnect AND for
  // tearing down a previous attempt's resources right before starting a
  // new one (reconnect, token refresh).
  const releaseResources = useCallback(() => {
    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = null;
    }
    flushPlayback();
    workletNodeRef.current?.disconnect();
    workletNodeRef.current = null;
    inputAudioCtxRef.current?.close().catch(() => {});
    inputAudioCtxRef.current = null;
    outputAudioCtxRef.current?.close().catch(() => {});
    outputAudioCtxRef.current = null;
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current = null;
    try {
      sessionRef.current?.close();
    } catch {
      // already closed
    }
    sessionRef.current = null;
  }, [flushPlayback]);

  const disconnect = useCallback(() => {
    connectionGenerationRef.current += 1; // invalidate any in-flight connect attempt
    intentionalDisconnectRef.current = true;
    releaseResources();
    setReconnecting(false);
    setState("idle");
  }, [releaseResources]);

  const connectRef = useRef<() => Promise<void>>(async () => {});

  const scheduleTokenRefresh = useCallback((expireTimeIso: string) => {
    tokenExpireAtRef.current = new Date(expireTimeIso).getTime();
    const delay = Math.max(5_000, tokenExpireAtRef.current - Date.now() - TOKEN_REFRESH_MARGIN_MS);
    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    refreshTimerRef.current = setTimeout(() => {
      if (!intentionalDisconnectRef.current) connectRef.current();
    }, delay);
  }, []);

  const connect = useCallback(async () => {
    const myGeneration = (connectionGenerationRef.current += 1);
    releaseResources(); // tear down whatever the previous generation was holding
    intentionalDisconnectRef.current = false;
    setLastError(null);
    setReconnecting(false);
    setState("connecting");
    const isStale = () => connectionGenerationRef.current !== myGeneration;

    let acquiredStream: MediaStream | null = null;
    try {
      const tokenRes = await fetch("/api/realtime/token", { method: "POST" });
      const tokenBody = await tokenRes.json();
      if (isStale()) return;
      if (!tokenRes.ok) {
        throw new Error(tokenBody.error ?? "Couldn't start a real-time voice session.");
      }

      const { GoogleGenAI } = await import("@google/genai");
      if (isStale()) return;
      const ai = new GoogleGenAI({ apiKey: tokenBody.token });

      acquiredStream = await navigator.mediaDevices
        .getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } })
        .catch((err) => {
          throw new Error(describeMicError(err));
        });
      if (isStale()) {
        acquiredStream.getTracks().forEach((t) => t.stop());
        return;
      }

      const connectPromise = ai.live.connect({
        model: tokenBody.model,
        callbacks: {
          onopen: () => {
            if (isStale()) return;
            reconnectAttemptsRef.current = 0;
            setReconnecting(false);
            setState("listening");
          },
          onmessage: (message: {
            data?: string;
            serverContent?: {
              interrupted?: boolean;
              turnComplete?: boolean;
              inputTranscription?: { text?: string };
              outputTranscription?: { text?: string };
            };
            toolCall?: { functionCalls?: PendingToolCall[] };
          }) => {
            if (isStale()) return;

            if (message.serverContent?.interrupted) {
              flushPlayback();
              setState("interrupted");
              setTimeout(() => {
                if (!isStale()) setState((s) => (s === "interrupted" ? "listening" : s));
              }, 400);
              return;
            }

            if (message.toolCall?.functionCalls?.length) {
              setState("thinking");
              for (const call of message.toolCall.functionCalls) {
                relayToolCall(call).then((result) => {
                  if (isStale()) return;
                  sessionRef.current?.sendToolResponse({
                    functionResponses: [{ id: call.id, name: call.name, response: { output: result } }],
                  });
                });
              }
              return;
            }

            if (message.data) {
              setState("speaking");
              playChunk(message.data);
            }

            // Transcripts (both directions) are independent of modelTurn/audio
            // ordering per Gemini Live's own docs — accumulated in refs as
            // they stream in, flushed to storage (and cleared) on
            // turnComplete below, as a plain statement rather than inside a
            // setState updater.
            if (message.serverContent?.inputTranscription?.text) {
              userTranscriptRef.current += message.serverContent.inputTranscription.text;
              setUserTranscript(userTranscriptRef.current);
            }
            if (message.serverContent?.outputTranscription?.text) {
              assistantTranscriptRef.current += message.serverContent.outputTranscription.text;
              setAssistantTranscript(assistantTranscriptRef.current);
            }

            if (message.serverContent?.turnComplete) {
              const userText = userTranscriptRef.current;
              const assistantText = assistantTranscriptRef.current;
              userTranscriptRef.current = "";
              assistantTranscriptRef.current = "";
              setUserTranscript("");
              setAssistantTranscript("");
              persistTurn(userText, assistantText);
              setState("listening");
            }
          },
          onerror: () => {
            if (isStale()) return;
            setLastError("The real-time voice connection had an error.");
            setState("error");
          },
          onclose: () => {
            if (isStale()) return;
            sessionRef.current = null;
            if (intentionalDisconnectRef.current) {
              setState("idle");
              return;
            }
            if (reconnectAttemptsRef.current < MAX_RECONNECT_ATTEMPTS) {
              reconnectAttemptsRef.current += 1;
              const backoffMs = 1000 * 2 ** (reconnectAttemptsRef.current - 1);
              setReconnecting(true);
              setState("connecting");
              setTimeout(() => {
                if (!isStale()) connectRef.current();
              }, backoffMs);
            } else {
              setReconnecting(false);
              setLastError("Lost the real-time voice connection and couldn't reconnect. Try again, or use classic Voice Mode / Chat.");
              setState("error");
            }
          },
        },
      });

      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error("Couldn't connect — the request timed out. Check your network and try again.")), CONNECT_TIMEOUT_MS);
      });
      const session = await Promise.race([connectPromise, timeoutPromise]);

      if (isStale()) {
        try {
          session.close();
        } catch {
          // ignore
        }
        acquiredStream.getTracks().forEach((t) => t.stop());
        return;
      }

      micStreamRef.current = acquiredStream;
      sessionRef.current = session;
      scheduleTokenRefresh(tokenBody.expireTime);

      // Output playback context — created at the documented 24kHz output
      // rate so scheduled buffers never need runtime resampling.
      const AudioContextCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const outputCtx = new AudioContextCtor({ sampleRate: OUTPUT_SAMPLE_RATE });
      await outputCtx.resume().catch(() => {}); // defensive — some browsers start contexts suspended
      outputAudioCtxRef.current = outputCtx;
      nextPlaybackTimeRef.current = outputCtx.currentTime;

      // Input capture context, downsampled to 16kHz by the AudioWorklet
      // (the mic's native rate is whatever the OS/browser default is).
      const inputCtx = new AudioContextCtor();
      await inputCtx.resume().catch(() => {});
      inputAudioCtxRef.current = inputCtx;
      await inputCtx.audioWorklet.addModule("/worklets/pcm-downsampler.js");
      if (isStale()) return; // a disconnect/reconnect raced us during module loading
      const source = inputCtx.createMediaStreamSource(micStreamRef.current);
      const worklet = new AudioWorkletNode(inputCtx, "pcm-downsampler");
      worklet.port.onmessage = (ev: MessageEvent<ArrayBuffer>) => {
        if (isStale()) return;
        const pcm16 = new Int16Array(ev.data);
        sessionRef.current?.sendRealtimeInput({
          media: { data: int16ToBase64(pcm16), mimeType: `audio/pcm;rate=${INPUT_SAMPLE_RATE}` },
        });
      };
      source.connect(worklet);
      workletNodeRef.current = worklet;
    } catch (err) {
      acquiredStream?.getTracks().forEach((t) => t.stop());
      if (isStale()) return; // a newer attempt or a user disconnect already took over
      releaseResources();
      setReconnecting(false);
      setLastError(err instanceof Error ? err.message : "Couldn't start a real-time voice session.");
      setState("error");
    }
  }, [flushPlayback, persistTurn, playChunk, relayToolCall, releaseResources, scheduleTokenRefresh]);

  useEffect(() => {
    connectRef.current = connect;
  }, [connect]);

  useEffect(() => {
    return () => {
      connectionGenerationRef.current += 1;
      intentionalDisconnectRef.current = true;
      releaseResources();
    };
    // Mount/unmount boundary only (e.g. leaving Voice Mode entirely) — not
    // re-run per render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { state, lastError, reconnecting, userTranscript, assistantTranscript, connect, disconnect };
}
