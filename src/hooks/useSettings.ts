"use client";

import { useCallback, useEffect, useState } from "react";

export type Settings = {
  id: number;
  voiceEnabled: boolean;
  autoGreeting: boolean;
  preferredVoice: string | null;
  speechRate: number;
  theme: "system" | "light" | "dark";
  galaxyIntensity: "off" | "low" | "medium" | "high";
  latitude: number | null;
  longitude: number | null;
  locationLabel: string | null;
};

const DEFAULTS: Settings = {
  id: 1,
  voiceEnabled: true,
  autoGreeting: true,
  preferredVoice: null,
  speechRate: 1,
  theme: "system",
  galaxyIntensity: "medium",
  latitude: null,
  longitude: null,
  locationLabel: null,
};

export function useSettings() {
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((s) => setSettings(s))
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  const update = useCallback(async (patch: Partial<Settings>) => {
    setSettings((s) => ({ ...s, ...patch }));
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        const updated = await res.json();
        setSettings(updated);
      }
    } catch {
      // keep optimistic local value; next load will reconcile
    }
  }, []);

  return { settings, loaded, update };
}
