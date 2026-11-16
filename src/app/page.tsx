"use client";

import { useState } from "react";
import Greeting from "@/components/Greeting";
import Sidebar, { type Section } from "@/components/Sidebar";
import ModeToggle, { type Mode } from "@/components/ModeToggle";
import VoiceMode from "@/components/VoiceMode";
import ChatMode from "@/components/ChatMode";
import SettingsPanel from "@/components/SettingsPanel";
import ScheduleWeatherPanel from "@/components/ScheduleWeatherPanel";
import StudyProgressPanel from "@/components/StudyProgressPanel";
import ActivitiesPanel from "@/components/ActivitiesPanel";
import { useSettings } from "@/hooks/useSettings";
import { useSpeechSynthesis } from "@/hooks/useSpeechSynthesis";
import { useAutoGreeting } from "@/hooks/useAutoGreeting";

export default function Home() {
  const [section, setSection] = useState<Section>("assistant");
  const [mode, setMode] = useState<Mode>("voice");
  const { settings, loaded: settingsLoaded } = useSettings();
  const tts = useSpeechSynthesis({ rate: settings.speechRate, voiceURI: settings.preferredVoice });
  const { bootstrapped, greetingText, voiceBlocked, enableVoice } = useAutoGreeting(
    settings,
    settingsLoaded,
    tts,
  );

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-6 p-4 sm:p-6">
      <header>
        <Greeting />
      </header>

      {greetingText && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-card-border bg-card px-4 py-2.5 text-sm">
          <span>{greetingText}</span>
          {voiceBlocked && (
            <button
              onClick={enableVoice}
              className="rounded-full bg-gradient-to-br from-accent-blue to-accent-violet px-3 py-1 text-xs font-medium text-white"
            >
              Enable AIRA Voice
            </button>
          )}
        </div>
      )}

      <div className="flex flex-1 flex-col gap-6 lg:flex-row">
        <Sidebar active={section} onSelect={setSection} />

        <main className="min-h-[70vh] flex-1">
          {!bootstrapped ? (
            <div className="flex h-full items-center justify-center text-sm text-muted">Loading…</div>
          ) : (
            <>
              {section === "assistant" && (
                <div className="flex h-full flex-col gap-4">
                  <div className="flex justify-center">
                    <ModeToggle mode={mode} onChange={setMode} />
                  </div>
                  <div className="min-h-[60vh] flex-1">
                    {mode === "voice" ? <VoiceMode tts={tts} /> : <ChatMode tts={tts} />}
                  </div>
                </div>
              )}

              {section === "schedule" && <ScheduleWeatherPanel view="schedule" />}
              {section === "weather" && <ScheduleWeatherPanel view="weather" />}
              {section === "study" && <StudyProgressPanel />}
              {section === "activities" && <ActivitiesPanel />}
              {section === "settings" && <SettingsPanel />}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
