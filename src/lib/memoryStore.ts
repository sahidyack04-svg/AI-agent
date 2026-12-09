import { prisma } from "@/lib/db";

export const MEMORY_CATEGORIES = ["preference", "goal", "project", "instruction", "context", "plan", "other"] as const;
export type MemoryCategory = (typeof MEMORY_CATEGORIES)[number];

export function normalizeMemoryCategory(value: unknown): MemoryCategory {
  return MEMORY_CATEGORIES.includes(value as MemoryCategory) ? (value as MemoryCategory) : "other";
}

// Shared by the /api/memory route (user-entered) and the save_memory AI tool
// (model-inferred) so both get identical dedup behavior: the same label
// (case-insensitive) updates the existing memory instead of creating a
// duplicate — the new content replaces the old explicitly, never silently
// merged or dropped.
export async function upsertMemory(
  userId: string,
  input: {
    label: string;
    content: string;
    pinned?: boolean;
    category?: string;
    source?: "user_explicit" | "ai_inferred";
    confidence?: number | null;
  },
): Promise<{ id: number; label: string; content: string; wasUpdate: boolean; protected: boolean }> {
  const existing = await prisma.memoryEntry.findFirst({
    where: { userId, label: { equals: input.label, mode: "insensitive" } },
  });

  // Never let a model-inferred guess silently overwrite something the user
  // explicitly told AIRA to remember — if the model wants to update it, the
  // user should see and confirm that through the Settings memory UI instead.
  if (existing && existing.source === "user_explicit" && (input.source ?? "user_explicit") === "ai_inferred") {
    return { id: existing.id, label: existing.label, content: existing.content, wasUpdate: false, protected: true };
  }

  const data = {
    userId,
    label: input.label,
    content: input.content,
    pinned: input.pinned ?? true,
    category: normalizeMemoryCategory(input.category),
    source: input.source ?? "user_explicit",
    confidence: input.source === "ai_inferred" ? (input.confidence ?? null) : null,
  };

  const entry = existing
    ? await prisma.memoryEntry.update({ where: { id: existing.id }, data })
    : await prisma.memoryEntry.create({ data });

  return { id: entry.id, label: entry.label, content: entry.content, wasUpdate: Boolean(existing), protected: false };
}
