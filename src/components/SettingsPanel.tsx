"use client";

import { useEffect, useState } from "react";
import ThemeToggle from "./ThemeToggle";
import { isSpeechRecognitionSupported, isSpeechSynthesisSupported } from "@/lib/speech";

export default function SettingsPanel() {
  const [stt, setStt] = useState(false);
  const [tts, setTts] = useState(false);

  useEffect(() => {
    setStt(isSpeechRecognitionSupported());
    setTts(isSpeechSynthesisSupported());
  }, []);

  return (
    <div className="space-y-4 rounded-2xl border border-card-border bg-card p-5">
      <h2 className="text-sm font-medium">Settings</h2>

      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm">Appearance</p>
          <p className="text-xs text-muted">Auto follows your system theme.</p>
        </div>
        <ThemeToggle />
      </div>

      <div className="border-t border-card-border pt-4">
        <p className="text-sm">Voice capabilities in this browser</p>
        <ul className="mt-2 space-y-1 text-xs text-muted">
          <li>Speech recognition (microphone input): {stt ? "Supported ✓" : "Not supported ✗"}</li>
          <li>Speech synthesis (spoken replies): {tts ? "Supported ✓" : "Not supported ✗"}</li>
        </ul>
        {(!stt || !tts) && (
          <p className="mt-2 text-xs text-muted">
            For full voice support, use a recent version of Chrome or Edge.
          </p>
        )}
      </div>

      <div className="border-t border-card-border pt-4">
        <p className="text-sm">AI model</p>
        <p className="mt-1 text-xs text-muted">
          Running fully locally via Ollama — no data leaves this machine, no API costs.
        </p>
      </div>
    </div>
  );
}
