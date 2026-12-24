"use client";

import { useCallback, useEffect, useState } from "react";

export type Settings = {
  id: number;
  userName: string | null;
  helpWith: string | null;
  userContext: string | null;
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
  enabledReminderCategories: string;
  celebrationsEnabled: boolean;
  planningSkippedDate: string | null;
  eveningCheckInEnabled: boolean;
  eveningCheckInTime: string;
  eveningCheckInDoneDate: string | null;
  eveningCheckInSkippedDate: string | null;
  grade: string | null;
  curriculum: string | null;
  examSystem: string | null;
  academicYear: string | null;
  targetExam: string | null;
  academicOnboardingStep: string | null;
  academicOnboarded: boolean;
  schoolName: string | null;
  schoolLocation: string | null;
  schoolWebsite: string | null;
  schoolCalendarNotes: string | null;
  schoolWorkingDays: string | null;
  schoolExamScheduleNotes: string | null;
  mediumOfInstruction: string | null;
  classSection: string | null;
  preferredLanguage: string | null;
  explanationStyle: "simple" | "detailed" | "balanced" | null;
  responseLength: "short" | "medium" | "long" | null;
  learningPreference: string | null;
  currentPriorities: string | null;
  isGuest: boolean;
  timezone: string | null;
  leaderboardOptIn: boolean;
  realtimeVoiceEnabled: boolean;
  briefingSections: string | null;
  accentColor: "lavender" | "periwinkle" | "mauve" | "champagne" | null;
  seasonalModeEnabled: boolean;
  festivalDecorationsEnabled: boolean;
  animationIntensity: "off" | "low" | "medium" | "high";
  manualSeasonalTheme: string | null;
  festivalRegion: "everywhere" | "global" | null;
  momentsEnabled: boolean;
  celebrationSoundEnabled: boolean;
  birthday: string | null; // "MM-DD", never a full date of birth
};

const DEFAULTS: Settings = {
  id: 1,
  userName: null,
  helpWith: null,
  userContext: null,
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
  enabledReminderCategories: "",
  celebrationsEnabled: true,
  planningSkippedDate: null,
  eveningCheckInEnabled: true,
  eveningCheckInTime: "19:00",
  eveningCheckInDoneDate: null,
  eveningCheckInSkippedDate: null,
  grade: null,
  curriculum: null,
  examSystem: null,
  academicYear: null,
  targetExam: null,
  academicOnboardingStep: null,
  academicOnboarded: false,
  schoolName: null,
  schoolLocation: null,
  schoolWebsite: null,
  schoolCalendarNotes: null,
  schoolWorkingDays: null,
  schoolExamScheduleNotes: null,
  mediumOfInstruction: null,
  classSection: null,
  preferredLanguage: null,
  explanationStyle: null,
  responseLength: null,
  learningPreference: null,
  currentPriorities: null,
  isGuest: false,
  timezone: null,
  leaderboardOptIn: false,
  realtimeVoiceEnabled: false,
  briefingSections: null,
  accentColor: null,
  seasonalModeEnabled: true,
  festivalDecorationsEnabled: true,
  animationIntensity: "medium",
  manualSeasonalTheme: null,
  festivalRegion: null,
  momentsEnabled: true,
  celebrationSoundEnabled: false,
  birthday: null,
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

// Must be called on sign-out: without this, a client-side navigation (not a
// full page reload) straight into a different account on the same browser
// tab would keep serving the PREVIOUS user's cached settings — including
// personalisation preferences and academic profile fields — until some
// unrelated update happened to overwrite them. Signing out always resets
// this before the next sign-in can mount anything that reads it.
export function resetSettingsCache() {
  sharedSettings = DEFAULTS;
  sharedLoaded = false;
  inFlight = null;
  notify();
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
