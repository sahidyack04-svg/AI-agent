// Phase 9 — runs in the AudioWorkletGlobalScope (not the main thread).
// Downsamples the microphone's native sample rate to 16-bit PCM, 16kHz,
// mono — the exact input format Gemini Live's API documents — and posts
// each resulting buffer back to the main thread for base64-encoding and
// sending over the realtime session. Linear interpolation, not a true
// anti-aliasing filter: adequate for speech, intentionally simple since
// this runs on the audio render thread where heavy work causes glitching.
class PCMDownsamplerWorklet extends AudioWorkletProcessor {
  constructor() {
    super();
    this.targetSampleRate = 16000;
  }

  process(inputs) {
    const input = inputs[0];
    const channel = input && input[0];
    if (!channel || channel.length === 0) return true;

    const ratio = sampleRate / this.targetSampleRate;
    const outLength = Math.floor(channel.length / ratio);
    if (outLength <= 0) return true;

    const pcm16 = new Int16Array(outLength);
    for (let i = 0; i < outLength; i++) {
      const srcIndex = i * ratio;
      const i0 = Math.floor(srcIndex);
      const i1 = Math.min(i0 + 1, channel.length - 1);
      const frac = srcIndex - i0;
      const sample = channel[i0] + (channel[i1] - channel[i0]) * frac;
      const clamped = Math.max(-1, Math.min(1, sample));
      pcm16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    }

    this.port.postMessage(pcm16.buffer, [pcm16.buffer]);
    return true;
  }
}

registerProcessor("pcm-downsampler", PCMDownsamplerWorklet);
