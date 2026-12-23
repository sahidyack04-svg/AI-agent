export type SoundCue = "chime" | "spark" | "whoosh";

type Note = { freq: number; start: number; duration: number; type?: OscillatorType; gain?: number };

const CUES: Record<SoundCue, Note[]> = {
  chime: [
    { freq: 880, start: 0, duration: 0.5, type: "sine", gain: 0.14 },
    { freq: 1318.5, start: 0.08, duration: 0.45, type: "sine", gain: 0.1 },
  ],
  spark: [
    { freq: 1760, start: 0, duration: 0.12, type: "triangle", gain: 0.12 },
    { freq: 2217, start: 0.04, duration: 0.1, type: "triangle", gain: 0.08 },
  ],
  whoosh: [
    { freq: 220, start: 0, duration: 0.35, type: "sine", gain: 0.1 },
    { freq: 330, start: 0.1, duration: 0.25, type: "sine", gain: 0.07 },
  ],
};

let sharedContext: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedContext) sharedContext = new Ctor();
  if (sharedContext.state === "suspended") sharedContext.resume().catch(() => {});
  return sharedContext;
}

/** Synthesized, file-free celebration sound cues (Web Audio oscillators —
 * no audio assets, no new dependency). Only ever call this from a real user
 * click handler, never on mount/load — that discipline is what keeps a
 * "sound effect" from ever becoming an autoplaying one. Silently no-ops if
 * Web Audio isn't available (SSR, unsupported browser, suspended context
 * with no user gesture yet). */
export function playCue(cue: SoundCue) {
  const ctx = getContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  for (const note of CUES[cue]) {
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();
    osc.type = note.type ?? "sine";
    osc.frequency.value = note.freq;
    const startAt = now + note.start;
    const endAt = startAt + note.duration;
    gainNode.gain.setValueAtTime(0, startAt);
    gainNode.gain.linearRampToValueAtTime(note.gain ?? 0.12, startAt + 0.02);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, endAt);
    osc.connect(gainNode);
    gainNode.connect(ctx.destination);
    osc.start(startAt);
    osc.stop(endAt + 0.02);
  }
}
