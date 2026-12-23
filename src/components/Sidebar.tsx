"use client";

import { useEffect, useState, type ReactNode } from "react";
import SidebarGlance from "./SidebarGlance";
import LogoMoment from "./seasonal/LogoMoment";

export type Section =
  | "dashboard"
  | "assistant"
  | "discover"
  | "syllabus"
  | "schedule"
  | "study"
  | "academics"
  | "activities"
  | "leaderboard"
  | "projects"
  | "knowledge"
  | "focus"
  | "decisions"
  | "skills"
  | "weekly-review"
  | "whatsapp"
  | "settings";

type NavItem = { id: Section; label: string; icon: ReactNode };

const GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Overview",
    items: [
      { id: "dashboard", label: "Dashboard", icon: <HomeIcon /> },
      { id: "assistant", label: "Chat", icon: <SparkIcon /> },
    ],
  },
  {
    label: "Academics",
    items: [
      { id: "syllabus", label: "Syllabus Intelligence", icon: <LayersIcon /> },
      { id: "schedule", label: "Today's Schedule", icon: <CalendarIcon /> },
      { id: "study", label: "Study Progress", icon: <BookIcon /> },
      { id: "academics", label: "Academic Progress", icon: <GraduationCapIcon /> },
      { id: "activities", label: "Recent Activities", icon: <ActivityIcon /> },
      { id: "leaderboard", label: "Leaderboard", icon: <LeaderboardIcon /> },
    ],
  },
  {
    label: "Projects",
    items: [
      { id: "projects", label: "Project Mentor", icon: <ProjectIcon /> },
      { id: "knowledge", label: "Knowledge Studio", icon: <KnowledgeIcon /> },
    ],
  },
  {
    label: "Life OS",
    items: [
      { id: "focus", label: "Focus", icon: <FocusIcon /> },
      { id: "skills", label: "Skills & Growth", icon: <SkillIcon /> },
      { id: "decisions", label: "Decisions", icon: <DecisionIcon /> },
      { id: "weekly-review", label: "Weekly Review", icon: <ReviewIcon /> },
    ],
  },
  {
    label: "Personal",
    items: [
      { id: "discover", label: "Discover", icon: <CompassIcon /> },
      { id: "whatsapp", label: "WhatsApp Reminders", icon: <WhatsAppIcon /> },
    ],
  },
];

const COLLAPSE_KEY = "aira-sidebar-collapsed";

export default function Sidebar({
  active,
  onSelect,
}: {
  active: Section;
  onSelect: (s: Section) => void;
}) {
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    setCollapsed(localStorage.getItem(COLLAPSE_KEY) === "1");
  }, []);

  function toggleCollapsed() {
    setCollapsed((c) => {
      const next = !c;
      localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
      return next;
    });
  }

  return (
    <aside
      className={`sidebar-surface flex flex-col gap-4 rounded-2xl border border-sidebar-border p-3 text-sidebar-foreground lg:shrink-0 lg:p-4 ${
        collapsed ? "lg:w-[72px]" : "lg:w-60"
      }`}
    >
      <div className="flex items-center justify-between gap-2 px-1.5 pb-1 pt-1">
        <div className="flex items-center gap-2.5">
          <SparkMark />
          {!collapsed && (
            <span
              className="bg-gradient-to-br from-accent-champagne to-accent-lavender bg-clip-text font-serif text-xl italic tracking-tight text-transparent"
              style={{ filter: "drop-shadow(0 1px 0 rgba(0,0,0,0.25))" }}
            >
              AIRA
            </span>
          )}
          {!collapsed && <LogoMoment />}
        </div>
        <button
          onClick={toggleCollapsed}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-lg text-sidebar-muted transition-colors hover:bg-sidebar-elevated hover:text-sidebar-foreground lg:flex"
        >
          <CollapseIcon flipped={collapsed} />
        </button>
      </div>

      <nav className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:gap-4 lg:overflow-visible lg:pb-0">
        {GROUPS.map((group) => (
          <div key={group.label} className="flex shrink-0 gap-1.5 lg:flex-col lg:gap-1">
            {!collapsed && (
              <p className="hidden px-3 pb-1 text-[10px] font-semibold uppercase tracking-wide text-sidebar-muted lg:block">
                {group.label}
              </p>
            )}
            {group.items.map((item) => (
              <button
                key={item.id}
                onClick={() => onSelect(item.id)}
                title={collapsed ? item.label : undefined}
                className={`flex shrink-0 items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm transition-all lg:shrink ${
                  collapsed ? "lg:justify-center" : ""
                } ${
                  active === item.id
                    ? "border-sidebar-border bg-sidebar-active font-medium text-sidebar-active-foreground"
                    : "border-transparent text-sidebar-muted hover:bg-sidebar-elevated hover:text-sidebar-foreground"
                }`}
                style={active === item.id ? { boxShadow: "0 0 0 1px rgba(110,127,191,0.3), 0 2px 10px -2px rgba(110,127,191,0.45)" } : undefined}
              >
                <span className={active === item.id ? "opacity-100 text-accent-champagne" : "opacity-80"}>{item.icon}</span>
                {!collapsed && <span className="whitespace-nowrap">{item.label}</span>}
              </button>
            ))}
          </div>
        ))}
      </nav>

      {!collapsed && (
        <div className="hidden flex-1 flex-col justify-center lg:flex">
          <SidebarGlance onOpenDashboard={() => onSelect("dashboard")} />
        </div>
      )}

      <div className="border-t border-sidebar-border pt-2">
        <button
          onClick={() => onSelect("settings")}
          title={collapsed ? "Settings" : undefined}
          className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm transition-colors ${
            collapsed ? "justify-center" : ""
          } ${
            active === "settings"
              ? "bg-sidebar-active font-medium text-sidebar-active-foreground"
              : "text-sidebar-muted hover:bg-sidebar-elevated hover:text-sidebar-foreground"
          }`}
        >
          <GearIcon />
          {!collapsed && <span>Settings</span>}
        </button>

        {!collapsed && (
          <div className="mt-2 hidden items-center gap-2 px-1.5 text-[11px] text-sidebar-muted lg:flex">
            <SparkMark small />
            <span>Calm, focused clarity.</span>
          </div>
        )}
      </div>
    </aside>
  );
}

// A restrained celestial mark for the wordmark/footer — a single four-point
// spark, not a busy illustration.
function SparkMark({ small = false }: { small?: boolean }) {
  const size = small ? 14 : 20;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="shrink-0 opacity-90">
      <path d="M12 2v6M12 16v6M2 12h6M16 12h6" strokeLinecap="round" />
      <path d="M12 9a3 3 0 0 0 3 3 3 3 0 0 0-3 3 3 3 0 0 0-3-3 3 3 0 0 0 3-3Z" />
    </svg>
  );
}

function iconProps() {
  return { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2 } as const;
}

function CollapseIcon({ flipped }: { flipped: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ transform: flipped ? "rotate(180deg)" : undefined }}>
      <path d="M15 5 8 12l7 7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SparkIcon() {
  return (
    <svg {...iconProps()}>
      <path d="M12 2v4M12 18v4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M2 12h4M18 12h4M4.9 19.1l2.8-2.8M16.3 7.7l2.8-2.8" strokeLinecap="round" />
    </svg>
  );
}
function CalendarIcon() {
  return (
    <svg {...iconProps()}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" strokeLinecap="round" />
    </svg>
  );
}
function HomeIcon() {
  return (
    <svg {...iconProps()}>
      <path d="M4 10.5 12 4l8 6.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6 9.5V20h12V9.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M10 20v-6h4v6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function LayersIcon() {
  return (
    <svg {...iconProps()}>
      <path d="M12 3 3 8l9 5 9-5-9-5Z" strokeLinejoin="round" />
      <path d="M3 13l9 5 9-5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function BookIcon() {
  return (
    <svg {...iconProps()}>
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5v-16Z" />
      <path d="M4 5.5v16" />
    </svg>
  );
}
function GraduationCapIcon() {
  return (
    <svg {...iconProps()}>
      <path d="M2 9.5 12 5l10 4.5-10 4.5-10-4.5Z" strokeLinejoin="round" />
      <path d="M6 11.5V17c0 1.1 2.69 2.5 6 2.5s6-1.4 6-2.5v-5.5" strokeLinecap="round" />
      <path d="M22 9.5V15" strokeLinecap="round" />
    </svg>
  );
}
function ActivityIcon() {
  return (
    <svg {...iconProps()}>
      <path d="M3 12h4l2 8 4-16 2 8h6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function LeaderboardIcon() {
  return (
    <svg {...iconProps()}>
      <path d="M8 20h8M10 20v-6M14 20v-9M6 14H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1h2M18 11h2a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1h-2" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="9" y="3" width="6" height="8" rx="1" />
    </svg>
  );
}
function CompassIcon() {
  return (
    <svg {...iconProps()}>
      <circle cx="12" cy="12" r="10" />
      <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
    </svg>
  );
}
function ProjectIcon() {
  return (
    <svg {...iconProps()}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M8 9h8M8 13h5" strokeLinecap="round" />
      <path d="M8 17h3" strokeLinecap="round" />
    </svg>
  );
}
function KnowledgeIcon() {
  return (
    <svg {...iconProps()}>
      <path d="M4 6.5A2.5 2.5 0 0 1 6.5 4H11v16H6.5A2.5 2.5 0 0 0 4 22.5v-16Z" />
      <path d="M20 6.5A2.5 2.5 0 0 0 17.5 4H13v16h4.5a2.5 2.5 0 0 1 2.5 2.5v-16Z" />
    </svg>
  );
}
function FocusIcon() {
  return (
    <svg {...iconProps()}>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}
function SkillIcon() {
  return (
    <svg {...iconProps()}>
      <path d="M12 2 9 7l-5 .7 3.6 3.5L6.8 16 12 13.3 17.2 16l-.8-4.8L20 7.7 15 7Z" strokeLinejoin="round" />
    </svg>
  );
}
function DecisionIcon() {
  return (
    <svg {...iconProps()}>
      <path d="M12 3v4" strokeLinecap="round" />
      <path d="M12 7 5 19h14L12 7Z" strokeLinejoin="round" />
      <path d="M9 19v0M15 19v0" strokeLinecap="round" />
    </svg>
  );
}
function ReviewIcon() {
  return (
    <svg {...iconProps()}>
      <path d="M3 12a9 9 0 1 0 3-6.7" strokeLinecap="round" />
      <path d="M3 4v4h4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12 8v4l3 2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function WhatsAppIcon() {
  return (
    <svg {...iconProps()}>
      <path d="M20 12a8 8 0 1 1-14.5-4.6L4 20l4.8-1.4A8 8 0 0 1 20 12Z" strokeLinejoin="round" />
      <path d="M9 10.5c.3 2 2.4 4 4.5 4.3" strokeLinecap="round" />
    </svg>
  );
}
function GearIcon() {
  return (
    <svg {...iconProps()}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </svg>
  );
}
