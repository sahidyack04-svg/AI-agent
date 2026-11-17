"use client";

import { useEffect, useState } from "react";
import Greeting from "@/components/Greeting";
import Sidebar, { type Section } from "@/components/Sidebar";
import ModeToggle, { type Mode } from "@/components/ModeToggle";
import VoiceMode from "@/components/VoiceMode";
import ChatMode from "@/components/ChatMode";
import ConversationSidebar from "@/components/ConversationSidebar";
import SettingsPanel from "@/components/SettingsPanel";
import ScheduleWeatherPanel from "@/components/ScheduleWeatherPanel";
import StudyProgressPanel from "@/components/StudyProgressPanel";
import ActivitiesPanel from "@/components/ActivitiesPanel";
import DiscoverPanel from "@/components/DiscoverPanel";
import OnboardingGate from "@/components/OnboardingGate";
import { useSettings } from "@/hooks/useSettings";
import { useSpeechSynthesis } from "@/hooks/useSpeechSynthesis";
import { useAutoGreeting } from "@/hooks/useAutoGreeting";

export default function Home() {
  const [section, setSection] = useState<Section>("assistant");
  const [mode, setMode] = useState<Mode>("voice");
  const [activeConversationId, setActiveConversationId] = useState<number | null>(null);
  const { settings, loaded: settingsLoaded, update } = useSettings();
  const tts = useSpeechSynthesis({
    rate: settings.speechRate,
    volume: settings.speechVolume,
    voiceURI: settings.preferredVoice,
  });
  const { bootstrapped, greetingText, greetingConversationId, voiceBlocked, enableVoice } = useAutoGreeting(
    settings,
    settingsLoaded,
    tts,
  );
  const [bannerText, setBannerText] = useState<string | null>(null);

  useEffect(() => {
    if (greetingText) setBannerText(greetingText);
  }, [greetingText]);

  useEffect(() => {
    if (greetingConversationId) setActiveConversationId(greetingConversationId);
  }, [greetingConversationId]);

  // Needs an active conversation to land in even when no greeting fired (already active today).
  useEffect(() => {
    if (!bootstrapped || activeConversationId !== null || !settings.userName) return;
    fetch("/api/conversations")
      .then((r) => r.json())
      .then(async (data: { conversations: { id: number }[] }) => {
        if (data.conversations.length > 0) {
          setActiveConversationId(data.conversations[0].id);
        } else {
          const res = await fetch("/api/conversations", { method: "POST" });
          const conv = await res.json();
          setActiveConversationId(conv.id);
        }
      })
      .catch(() => {});
  }, [bootstrapped, activeConversationId, settings.userName]);

  if (settingsLoaded && !settings.userName) {
    return (
      <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-6 p-4 sm:p-6">
        <OnboardingGate
          onComplete={({ userName, conversationId, greeting }) => {
            update({ userName });
            setActiveConversationId(conversationId);
            setBannerText(greeting);
          }}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-6 p-4 sm:p-6">
      <header>
        <Greeting userName={settings.userName} />
      </header>

      {bannerText && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-card-border bg-card px-4 py-2.5 text-sm">
          <span>{bannerText}</span>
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
          {!bootstrapped || !settings.userName ? (
            <div className="flex h-full items-center justify-center text-sm text-muted">Loading…</div>
          ) : (
            <>
              {section === "assistant" && (
                <div className="flex h-full flex-col gap-4 lg:flex-row">
                  <ConversationSidebar activeId={activeConversationId} setActiveId={setActiveConversationId} />
                  <div className="flex flex-1 flex-col gap-4">
                    <div className="flex justify-center">
                      <ModeToggle mode={mode} onChange={setMode} />
                    </div>
                    <div className="min-h-[60vh] flex-1">
                      {mode === "voice" ? (
                        <VoiceMode conversationId={activeConversationId} tts={tts} speechLang={settings.speechLang} />
                      ) : (
                        <ChatMode conversationId={activeConversationId} tts={tts} />
                      )}
                    </div>
                  </div>
                </div>
              )}

              {section === "discover" && <DiscoverPanel />}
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
