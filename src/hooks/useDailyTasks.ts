"use client";

import { useCallback, useEffect, useState } from "react";

export type DailyTask = {
  id: number;
  title: string;
  description: string | null;
  category: "study" | "assignment" | "reading" | "personal" | "other";
  priority: "high" | "medium" | "low";
  dueTime: string | null;
  estimatedMinutes: number | null;
  status: "todo" | "in_progress" | "completed" | "postponed";
  order: number;
  source: "manual" | "carried_forward";
};

/** Shared today's-tasks state for DailyCheckInCard and TodaysFocusPanel so a
 * mutation from either one keeps both in sync without double-fetching. */
export function useDailyTasks() {
  const [tasks, setTasks] = useState<DailyTask[]>([]);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(() => {
    return fetch("/api/daily-tasks")
      .then((r) => r.json())
      .then((data: DailyTask[]) => setTasks(data))
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { tasks, loaded, refresh };
}
