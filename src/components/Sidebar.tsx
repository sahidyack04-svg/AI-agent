"use client";

import type { ReactNode } from "react";

export type Section = "assistant" | "discover" | "schedule" | "weather" | "study" | "activities" | "settings";

const NAV: { id: Section; label: string; icon: ReactNode; ready: boolean }[] = [
  { id: "assistant", label: "AIRA Assistant", icon: <SparkIcon />, ready: true },
  { id: "discover", label: "Discover for Me", icon: <CompassIcon />, ready: true },
  { id: "schedule", label: "Today's Schedule", icon: <CalendarIcon />, ready: true },
  { id: "weather", label: "Weather", icon: <CloudIcon />, ready: true },
  { id: "study", label: "Study Progress", icon: <BookIcon />, ready: true },
  { id: "activities", label: "Recent Activities", icon: <ActivityIcon />, ready: true },
  { id: "settings", label: "Settings", icon: <GearIcon />, ready: true },
];

export default function Sidebar({
  active,
  onSelect,
}: {
  active: Section;
  onSelect: (s: Section) => void;
}) {
  return (
    <nav className="flex gap-2 overflow-x-auto pb-1 lg:w-56 lg:flex-col lg:overflow-visible lg:pb-0">
      {NAV.map((item) => (
        <button
          key={item.id}
          onClick={() => onSelect(item.id)}
          className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm transition-colors lg:shrink ${
            active === item.id
              ? "bg-gradient-to-br from-accent-blue to-accent-violet text-white"
              : "text-muted hover:bg-card hover:text-foreground"
          }`}
        >
          <span className="opacity-90">{item.icon}</span>
          <span className="whitespace-nowrap">{item.label}</span>
          {!item.ready && active !== item.id && (
            <span className="ml-auto hidden rounded-full bg-background px-1.5 py-0.5 text-[10px] text-muted lg:inline">
              soon
            </span>
          )}
        </button>
      ))}
    </nav>
  );
}

function iconProps() {
  return { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2 } as const;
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
function CloudIcon() {
  return (
    <svg {...iconProps()}>
      <path d="M7 18a4 4 0 1 1 .6-7.96A5 5 0 0 1 17 11a3.5 3.5 0 0 1 0 7H7Z" />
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
function ActivityIcon() {
  return (
    <svg {...iconProps()}>
      <path d="M3 12h4l2 8 4-16 2 8h6" strokeLinecap="round" strokeLinejoin="round" />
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
function GearIcon() {
  return (
    <svg {...iconProps()}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </svg>
  );
}
