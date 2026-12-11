import { getKnowledgeDashboardSummary } from "@/lib/knowledgeSearch";

/**
 * Compact knowledge-library state for chat/voice — same "only what's
 * actually saved" rule as academicContext.ts/personalContext.ts/
 * projectContext.ts. Never lists document content here (that's what
 * search_documents is for) — just real counts so AIRA knows the library
 * exists and roughly what's in it.
 */
export async function buildKnowledgeContextBlock(userId: string): Promise<string> {
  const summary = await getKnowledgeDashboardSummary(userId);
  if (summary.totalDocuments === 0) return "";

  const lines: string[] = [
    `- ${summary.readyCount} document(s) ready to search${summary.processingCount ? `, ${summary.processingCount} still processing` : ""}${summary.failedCount ? `, ${summary.failedCount} failed processing` : ""}.`,
  ];
  if (summary.recentDocuments.length > 0) {
    lines.push(`- Recent uploads: ${summary.recentDocuments.slice(0, 3).map((d) => d.fileName).join("; ")}.`);
  }

  return `The user's Knowledge Studio state (use this, don't ask what they already uploaded):\n${lines.join("\n")}`;
}
