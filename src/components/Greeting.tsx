"use client";

import { useEffect, useState } from "react";

function greetingForHour(hour: number, name: string | null): string {
  const who = name ? `, ${name}` : "";
  if (hour < 5) return `Still up${who}? Burning the midnight oil.`;
  if (hour < 12) return `Good morning${who}!`;
  if (hour < 17) return `Good afternoon${who}!`;
  if (hour < 21) return `Good evening${who}!`;
  return `Winding down for the night${who}?`;
}

export default function Greeting({ userName = null }: { userName?: string | null }) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000 * 30);
    return () => clearInterval(id);
  }, []);

  if (!now) {
    return <div className="h-16" />;
  }

  const dateStr = now.toLocaleDateString(undefined, {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const timeStr = now.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">{greetingForHour(now.getHours(), userName)}</h1>
      <p className="mt-1 text-sm text-muted">
        {dateStr} · {timeStr}
      </p>
    </div>
  );
}
