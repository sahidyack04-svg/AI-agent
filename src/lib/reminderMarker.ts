const MARKER_RE = /\n*\[\[REMINDER_CONFIRM:(\d+)\]\]\s*$/;

export function parseReminderMarker(content: string): { cleanText: string; reminderId: number | null } {
  const match = content.match(MARKER_RE);
  if (!match) return { cleanText: content, reminderId: null };
  return { cleanText: content.replace(MARKER_RE, ""), reminderId: Number(match[1]) };
}

// Same pattern, reused for confirming a destructive task deletion proposed
// in natural language ("delete my chemistry task") before it actually
// happens — mirrors the reminder-confirmation marker above.
const TASK_DELETE_MARKER_RE = /\n*\[\[TASK_DELETE_CONFIRM:(\d+)\]\]\s*$/;

export function parseTaskDeleteMarker(content: string): { cleanText: string; taskId: number | null } {
  const match = content.match(TASK_DELETE_MARKER_RE);
  if (!match) return { cleanText: content, taskId: null };
  return { cleanText: content.replace(TASK_DELETE_MARKER_RE, ""), taskId: Number(match[1]) };
}
