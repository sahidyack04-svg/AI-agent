"use client";

import { useEffect, useState } from "react";

function greetingForHour(hour: number): string {
  if (hour < 5) return "Still up? Burning the midnight oil.";
  if (hour < 12) return "Good morning! How are you today?";
  if (hour < 17) return "Good afternoon! Ready for today's tasks?";
  if (hour < 21) return "Good evening! Shall we check your study progress?";
  return "Winding down for the night?";
}

export default function Greeting() {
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
      <h1 className="text-2xl font-semibold tracking-tight">{greetingForHour(now.getHours())}</h1>
      <p className="mt-1 text-sm text-muted">
        {dateStr} · {timeStr}
      </p>
    </div>
  );
}
