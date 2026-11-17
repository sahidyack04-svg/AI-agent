const MARKER_RE = /\n*\[\[REMINDER_CONFIRM:(\d+)\]\]\s*$/;

export function parseReminderMarker(content: string): { cleanText: string; reminderId: number | null } {
  const match = content.match(MARKER_RE);
  if (!match) return { cleanText: content, reminderId: null };
  return { cleanText: content.replace(MARKER_RE, ""), reminderId: Number(match[1]) };
}
