"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { isSpeechSynthesisSupported } from "@/lib/speech";

export function useSpeechSynthesis(options?: { rate?: number; volume?: number; voiceURI?: string | null }) {
  const supported = isSpeechSynthesisSupported();
  const [speaking, setSpeaking] = useState(false);
  const [paused, setPaused] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });

  useEffect(() => {
    if (!supported) return;
    const loadVoices = () => setVoices(window.speechSynthesis.getVoices());
    loadVoices();
    window.speechSynthesis.addEventListener("voiceschanged", loadVoices);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", loadVoices);
  }, [supported]);

  useEffect(() => {
    return () => {
      if (supported) window.speechSynthesis.cancel();
    };
  }, [supported]);

  const speak = useCallback(
    (text: string, overrides?: { rate?: number; volume?: number; voiceURI?: string | null }) => {
      if (!supported || !text.trim()) return;
      window.speechSynthesis.cancel();
      const rate = overrides?.rate ?? optionsRef.current?.rate ?? 1;
      const volume = overrides?.volume ?? optionsRef.current?.volume ?? 1;
      const voiceURI = overrides?.voiceURI ?? optionsRef.current?.voiceURI ?? null;

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = rate;
      utterance.volume = volume;
      utterance.pitch = 1;
      if (voiceURI) {
        const match = window.speechSynthesis.getVoices().find((v) => v.voiceURI === voiceURI);
        if (match) utterance.voice = match;
      }
      utterance.onstart = () => {
        setSpeaking(true);
        setPaused(false);
        setError(null);
      };
      utterance.onend = () => setSpeaking(false);
      utterance.onerror = (ev) => {
        setSpeaking(false);
        if (ev.error !== "interrupted" && ev.error !== "canceled") {
          setError("Couldn't play the spoken response.");
        }
      };
      utteranceRef.current = utterance;
      window.speechSynthesis.speak(utterance);
    },
    [supported],
  );

  const stop = useCallback(() => {
    if (!supported) return;
    window.speechSynthesis.cancel();
    setSpeaking(false);
    setPaused(false);
  }, [supported]);

  const togglePause = useCallback(() => {
    if (!supported) return;
    if (paused) {
      window.speechSynthesis.resume();
      setPaused(false);
    } else {
      window.speechSynthesis.pause();
      setPaused(true);
    }
  }, [supported, paused]);

  return { supported, speaking, paused, error, voices, speak, stop, togglePause };
}
