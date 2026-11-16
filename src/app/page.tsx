"use client";

import { useState } from "react";
import Greeting from "@/components/Greeting";
import Sidebar, { type Section } from "@/components/Sidebar";
import ModeToggle, { type Mode } from "@/components/ModeToggle";
import VoiceMode from "@/components/VoiceMode";
import ChatMode from "@/components/ChatMode";
import SettingsPanel from "@/components/SettingsPanel";

function ComingSoonCard({ title, phase }: { title: string; phase: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-card-border bg-card p-10 text-center">
      <h2 className="text-lg font-medium">{title}</h2>
      <p className="mt-2 text-sm text-muted">Coming in {phase} — not built yet.</p>
    </div>
  );
}

const PHASE_BY_SECTION: Record<Section, string> = {
  assistant: "",
  schedule: "Phase 4",
  weather: "Phase 4",
  study: "Phase 5",
  activities: "Phase 5",
  settings: "",
};

const TITLE_BY_SECTION: Record<Section, string> = {
  assistant: "",
  schedule: "Today's Schedule",
  weather: "Weather",
  study: "Study Progress",
  activities: "Recent Activities",
  settings: "",
};

export default function Home() {
  const [section, setSection] = useState<Section>("assistant");
  const [mode, setMode] = useState<Mode>("voice");

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-6 p-4 sm:p-6">
      <header>
        <Greeting />
      </header>

      <div className="flex flex-1 flex-col gap-6 lg:flex-row">
        <Sidebar active={section} onSelect={setSection} />

        <main className="min-h-[70vh] flex-1">
          {section === "assistant" && (
            <div className="flex h-full flex-col gap-4">
              <div className="flex justify-center">
                <ModeToggle mode={mode} onChange={setMode} />
              </div>
              <div className="min-h-[60vh] flex-1">
                {mode === "voice" ? <VoiceMode /> : <ChatMode />}
              </div>
            </div>
          )}

          {section === "settings" && <SettingsPanel />}

          {section !== "assistant" && section !== "settings" && (
            <ComingSoonCard title={TITLE_BY_SECTION[section]} phase={PHASE_BY_SECTION[section]} />
          )}
        </main>
      </div>
    </div>
  );
}
