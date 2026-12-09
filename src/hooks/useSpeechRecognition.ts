"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  getSpeechRecognitionCtor,
  isSpeechRecognitionSupported,
  type SpeechRecognitionLike,
} from "@/lib/speech";

const ERROR_MESSAGES: Record<string, string> = {
  "not-allowed": "Microphone permission was denied. Allow microphone access in your browser settings and try again.",
  "no-speech": "No speech detected. Try again.",
  "audio-capture": "No microphone found. Check your audio input device.",
  network: "A network error interrupted speech recognition. Check your connection and try again.",
  aborted: "Listening was stopped before you finished. Try again.",
  "service-not-allowed": "This browser's speech recognition service isn't available right now. Try again shortly, or switch to Chat Mode to type instead.",
  "language-not-supported": "This browser doesn't support speech recognition in the selected language. Try switching the language in Settings, or use Chat Mode.",
  "bad-grammar": "Speech recognition couldn't process that. Try rephrasing.",
};

// Chrome/Edge commonly report 0 or 1 rather than a graded value, so this only
// flags a genuinely low confidence score rather than treating every non-1
// result as uncertain — avoids crying wolf on every turn.
const LOW_CONFIDENCE_THRESHOLD = 0.5;

export function useSpeechRecognition(onFinalResult: (text: string, lowConfidence: boolean) => void, lang = "en-US") {
  const supported = isSpeechRecognitionSupported();
  const [listening, setListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const onFinalResultRef = useRef(onFinalResult);
  useEffect(() => {
    onFinalResultRef.current = onFinalResult;
  });

  useEffect(() => {
    if (!supported) return;
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;
    const recognition = new Ctor();
    recognition.lang = lang;
    recognition.continuous = false;
    recognition.interimResults = true;

    recognition.onstart = () => {
      setListening(true);
      setError(null);
      setInterimTranscript("");
    };

    recognition.onresult = (ev) => {
      let interim = "";
      let final = "";
      let lowestFinalConfidence = 1;
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const result = ev.results[i];
        if (result.isFinal) {
          final += result[0].transcript;
          // 0 is also what unsupported browsers report for every result, so
          // only a genuinely graded low score (not just "falsy") counts.
          if (typeof result[0].confidence === "number" && result[0].confidence > 0) {
            lowestFinalConfidence = Math.min(lowestFinalConfidence, result[0].confidence);
          }
        } else interim += result[0].transcript;
      }
      if (interim) setInterimTranscript(interim);
      if (final.trim()) {
        setInterimTranscript("");
        onFinalResultRef.current(final.trim(), lowestFinalConfidence < LOW_CONFIDENCE_THRESHOLD);
      }
    };

    recognition.onerror = (ev) => {
      setError(ERROR_MESSAGES[ev.error] ?? `Speech recognition error: ${ev.error}`);
      setListening(false);
    };

    recognition.onend = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;
    return () => {
      recognition.abort();
    };
  }, [supported, lang]);

  const start = useCallback(() => {
    if (!recognitionRef.current) return;
    setError(null);
    try {
      recognitionRef.current.start();
    } catch {
      // already started; ignore
    }
  }, []);

  const stop = useCallback(() => {
    recognitionRef.current?.stop();
  }, []);

  return { supported, listening, interimTranscript, error, start, stop };
}
