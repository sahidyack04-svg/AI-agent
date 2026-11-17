"use client";

import { useCallback, useEffect, useState } from "react";

export type Settings = {
  id: number;
  userName: string | null;
  voiceEnabled: boolean;
  autoGreeting: boolean;
  preferredVoice: string | null;
  speechRate: number;
  speechVolume: number;
  speechLang: string;
  theme: "system" | "light" | "dark";
  galaxyIntensity: "off" | "low" | "medium" | "high";
  latitude: number | null;
  longitude: number | null;
  locationLabel: string | null;
  whatsappDiscoverySummary: boolean;
  discoverySummaryTime: string;
};

const DEFAULTS: Settings = {
  id: 1,
  userName: null,
  voiceEnabled: true,
  autoGreeting: true,
  preferredVoice: null,
  speechRate: 1,
  speechVolume: 1,
  speechLang: "en-US",
  theme: "system",
  galaxyIntensity: "medium",
  latitude: null,
  longitude: null,
  locationLabel: null,
  whatsappDiscoverySummary: false,
  discoverySummaryTime: "08:00",
};

// Every useSettings() call shares this module-scoped store instead of fetching
// its own independent copy — otherwise an update made via one mounted instance
// (e.g. the Settings page) wouldn't be visible to another (e.g. the header
// greeting) until a full reload.
let sharedSettings: Settings = DEFAULTS;
let sharedLoaded = false;
let inFlight: Promise<void> | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const l of listeners) l();
}

function ensureLoaded() {
  if (sharedLoaded || inFlight) return inFlight;
  inFlight = fetch("/api/settings")
    .then((r) => r.json())
    .then((s: Settings) => {
      sharedSettings = s;
    })
    .catch(() => {})
    .finally(() => {
      sharedLoaded = true;
      inFlight = null;
      notify();
    });
  return inFlight;
}

export function useSettings() {
  const [, setTick] = useState(0);

  useEffect(() => {
    const listener = () => setTick((t) => t + 1);
    listeners.add(listener);
    ensureLoaded();
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const update = useCallback(async (patch: Partial<Settings>) => {
    sharedSettings = { ...sharedSettings, ...patch };
    notify();
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        sharedSettings = await res.json();
        notify();
      }
    } catch {
      // keep optimistic local value; next load will reconcile
    }
  }, []);

  return { settings: sharedSettings, loaded: sharedLoaded, update };
}
