"use client";

import { useEffect, useState } from "react";
import Dashboard from "@/components/Dashboard";
import TopBar from "@/components/TopBar";
import Sidebar, { type Section } from "@/components/Sidebar";
import ModeToggle, { type Mode } from "@/components/ModeToggle";
import VoiceMode from "@/components/VoiceMode";
import RealtimeVoiceMode from "@/components/RealtimeVoiceMode";
import ChatMode from "@/components/ChatMode";
import ConversationSidebar from "@/components/ConversationSidebar";
import SettingsPanel from "@/components/SettingsPanel";
import ScheduleWeatherPanel from "@/components/ScheduleWeatherPanel";
import StudyProgressPanel from "@/components/StudyProgressPanel";
import AcademicPanel from "@/components/academic/AcademicPanel";
import SyllabusTab from "@/components/academic/SyllabusTab";
import ActivitiesPanel from "@/components/ActivitiesPanel";
import LeaderboardPanel from "@/components/LeaderboardPanel";
import ProjectsPanel from "@/components/ProjectsPanel";
import KnowledgeStudioPanel from "@/components/KnowledgeStudioPanel";
import FocusPanel from "@/components/FocusPanel";
import DecisionsPanel from "@/components/DecisionsPanel";
import SkillsPanel from "@/components/SkillsPanel";
import WeeklyReviewPanel from "@/components/WeeklyReviewPanel";
import DiscoverPanel from "@/components/DiscoverPanel";
import WhatsAppRemindersPanel from "@/components/WhatsAppRemindersPanel";
import WhatsAppAutoReplyPanel from "@/components/WhatsAppAutoReplyPanel";
import OnboardingGate from "@/components/OnboardingGate";
import { useSettings } from "@/hooks/useSettings";
import { useSpeechSynthesis } from "@/hooks/useSpeechSynthesis";
import { useAutoGreeting } from "@/hooks/useAutoGreeting";

const SECTION_TITLES: Record<Section, string> = {
  dashboard: "Dashboard",
  assistant: "Chat",
  discover: "Discover",
  syllabus: "Syllabus Intelligence",
  schedule: "Today's Schedule",
  study: "Study Progress",
  academics: "Academic Progress",
  activities: "Recent Activities",
  leaderboard: "Leaderboard",
  projects: "Project Mentor",
  knowledge: "Knowledge Studio",
  focus: "Focus",
  decisions: "Decisions",
  skills: "Skills & Growth",
  "weekly-review": "Weekly Review",
  whatsapp: "WhatsApp Reminders",
  settings: "Settings",
};

const SECTION_SUBTITLES: Partial<Record<Section, string>> = {
  dashboard: "Your day, at a glance.",
  assistant: "Talk or type — AIRA remembers the conversation either way.",
  discover: "Stories picked from your interests.",
  syllabus: "Upload or review your syllabus structure.",
  schedule: "Classes, timetable and local weather.",
  study: "Chapter-by-chapter progress across subjects.",
  academics: "Scores, assessments and improvement plans.",
  activities: "A log of what you've studied and logged recently.",
  leaderboard: "Weekly, monthly and all-time rankings for members who opt in.",
  projects: "Turn ideas into real projects, track milestones and tasks, and get AI-powered development help.",
  knowledge: "Upload documents and search them by meaning, with real source citations.",
  focus: "Timed focus sessions, breaks, and your real daily/weekly focus totals.",
  decisions: "A record of decisions AIRA has helped you think through.",
  skills: "Skills you're developing, with real logged activities and resources.",
  "weekly-review": "A real, regenerable summary of your week — add your own notes any time.",
  whatsapp: "Connection status and delivery history.",
  settings: "Voice, appearance, memory and account preferences.",
};

export default function Home() {
  const [section, setSection] = useState<Section>("dashboard");
  const [mode, setMode] = useState<Mode>("voice");
  const [activeConversationId, setActiveConversationId] = useState<number | null>(null);
  // Phase 9 — if the real-time voice connection fails unrecoverably, the
  // user can fall back to classic VoiceMode for the rest of this session
  // without needing to turn the Settings toggle off first.
  const [forceClassicVoice, setForceClassicVoice] = useState(false);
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
      <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-6 p-4 sm:gap-8 sm:p-6 lg:p-8">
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
    <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-6 p-4 sm:gap-8 sm:p-6 lg:p-8">
      <TopBar
        title={SECTION_TITLES[section]}
        subtitle={SECTION_SUBTITLES[section]}
        userName={settings.userName}
        onOpenSettings={() => setSection("settings")}
      />

      {bannerText && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-card-border bg-card px-4 py-2.5 text-sm">
          <span>{bannerText}</span>
          {voiceBlocked && (
            <button
              onClick={enableVoice}
              className="rounded-full bg-gradient-to-br from-accent-sage to-accent-lavender px-3 py-1 text-xs font-medium text-white"
            >
              Enable AIRA Voice
            </button>
          )}
        </div>
      )}

      <div className="flex flex-1 flex-col gap-6 lg:flex-row lg:gap-8">
        <Sidebar active={section} onSelect={setSection} />

        <main className="min-h-[70vh] flex-1">
          {!bootstrapped || !settings.userName ? (
            <div className="flex h-full items-center justify-center text-sm text-muted">Loading…</div>
          ) : (
            <>
              {section === "dashboard" && (
                <Dashboard
                  onNavigate={setSection}
                  onOpenChat={() => {
                    setMode("chat");
                    setSection("assistant");
                  }}
                  onStartVoice={() => {
                    setMode("voice");
                    setSection("assistant");
                  }}
                />
              )}

              {section === "assistant" && (
                <div className="flex h-full flex-col gap-4 lg:flex-row">
                  <ConversationSidebar activeId={activeConversationId} setActiveId={setActiveConversationId} />
                  <div className="flex flex-1 flex-col gap-4">
                    <div className="flex justify-center">
                      <ModeToggle mode={mode} onChange={setMode} />
                    </div>
                    <div className="min-h-[60vh] flex-1">
                      {mode === "voice" ? (
                        settings.realtimeVoiceEnabled && !forceClassicVoice ? (
                          <RealtimeVoiceMode
                            conversationId={activeConversationId}
                            onSwitchToChat={() => setMode("chat")}
                            onOpenSettings={() => setSection("settings")}
                            onFallbackToClassic={() => setForceClassicVoice(true)}
                          />
                        ) : (
                          <VoiceMode
                            conversationId={activeConversationId}
                            tts={tts}
                            speechLang={settings.speechLang}
                            onSwitchToChat={() => setMode("chat")}
                            onOpenSettings={() => setSection("settings")}
                          />
                        )
                      ) : (
                        <ChatMode conversationId={activeConversationId} tts={tts} />
                      )}
                    </div>
                  </div>
                </div>
              )}

              {section === "discover" && <DiscoverPanel />}
              {section === "syllabus" && <SyllabusTab />}
              {section === "schedule" && <ScheduleWeatherPanel />}
              {section === "study" && <StudyProgressPanel />}
              {section === "academics" && <AcademicPanel />}
              {section === "activities" && <ActivitiesPanel />}
              {section === "leaderboard" && <LeaderboardPanel />}
              {section === "projects" && <ProjectsPanel />}
              {section === "knowledge" && <KnowledgeStudioPanel />}
              {section === "focus" && <FocusPanel />}
              {section === "decisions" && <DecisionsPanel />}
              {section === "skills" && <SkillsPanel />}
              {section === "weekly-review" && <WeeklyReviewPanel />}
              {section === "whatsapp" && (
                <div className="space-y-10">
                  <WhatsAppRemindersPanel />
                  <div className="border-t border-card-border pt-8">
                    <WhatsAppAutoReplyPanel />
                  </div>
                </div>
              )}
              {section === "settings" && <SettingsPanel onOpenWhatsApp={() => setSection("whatsapp")} />}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
