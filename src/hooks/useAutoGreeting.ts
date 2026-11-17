"use client";

import { useEffect, useRef, useState } from "react";
import type { useSpeechSynthesis } from "./useSpeechSynthesis";
import type { Settings } from "./useSettings";

type TtsHook = ReturnType<typeof useSpeechSynthesis>;

export function useAutoGreeting(settings: Settings, settingsLoaded: boolean, tts: TtsHook) {
  const [bootstrapped, setBootstrapped] = useState(false);
  const [greetingText, setGreetingText] = useState<string | null>(null);
  const [greetingConversationId, setGreetingConversationId] = useState<number | null>(null);
  const [voiceBlocked, setVoiceBlocked] = useState(false);
  const ranRef = useRef(false);

  useEffect(() => {
    if (!settingsLoaded || !settings.userName || ranRef.current) return;
    ranRef.current = true;

    (async () => {
      if (!settings.autoGreeting) {
        setBootstrapped(true);
        return;
      }
      try {
        const res = await fetch("/api/greeting", { method: "POST" });
        const data = await res.json();
        if (data.inserted) {
          const text = data.message.content as string;
          setGreetingText(text);
          setGreetingConversationId(data.conversationId);
          if (settings.voiceEnabled && tts.supported) {
            tts.speak(text, {
              rate: settings.speechRate,
              volume: settings.speechVolume,
              voiceURI: settings.preferredVoice,
            });
            setTimeout(() => {
              if (!tts.speaking && !tts.error) setVoiceBlocked(true);
            }, 900);
          }
        }
      } catch {
        // non-fatal; greeting is a nicety, not a core requirement
      } finally {
        setBootstrapped(true);
      }
    })();
    // Intentionally runs only once, when settings finish loading — not on every
    // settings/tts change, which would re-trigger the greeting insert attempt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsLoaded, settings.userName]);

  function enableVoice() {
    setVoiceBlocked(false);
    if (greetingText) {
      tts.speak(greetingText, {
        rate: settings.speechRate,
        volume: settings.speechVolume,
        voiceURI: settings.preferredVoice,
      });
    }
  }

  return { bootstrapped, greetingText, greetingConversationId, voiceBlocked, enableVoice };
}
