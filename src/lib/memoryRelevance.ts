// Picks which saved memories are worth sending to the model for THIS turn,
// instead of unconditionally dumping every pinned memory into every single
// chat request regardless of relevance. Deliberately simple (keyword overlap,
// not embeddings) — full semantic search needs a vector store, which is a
// separate infrastructure decision, not a drop-in code change.
export type RelevanceMemory = { id: number; label: string; content: string; updatedAt: Date; category?: string; pinned?: boolean };

const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "but", "is", "are", "was", "were", "be", "been",
  "to", "of", "in", "on", "at", "for", "with", "about", "my", "me", "i", "you",
  "it", "this", "that", "what", "how", "do", "does", "can", "could", "would",
  "should", "please", "want", "need", "help", "today", "tomorrow",
]);

export function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2 && !STOPWORDS.has(w)),
  );
}

// Below this count, every memory is cheap enough to just always include —
// filtering only matters once the list is large enough that sending
// everything would be wasteful or dilute the model's attention.
const ALWAYS_INCLUDE_THRESHOLD = 6;

export function selectRelevantMemories<T extends RelevanceMemory>(
  message: string,
  memories: T[],
  limit = 8,
): T[] {
  if (memories.length <= ALWAYS_INCLUDE_THRESHOLD) return memories;

  // "instruction" memories (recurring user directives like "always answer in
  // Tamil") must never be dropped by keyword ranking just because this turn's
  // message doesn't happen to overlap with their wording.
  const instructions = memories.filter((m) => m.category === "instruction");
  const rest = memories.filter((m) => m.category !== "instruction");
  const restLimit = Math.max(0, limit - instructions.length);

  const messageWords = tokenize(message);
  let rankedRest: T[];

  if (messageWords.size === 0) {
    rankedRest = [...rest].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  } else {
    // pinned is a soft relevance boost, not a hard gate — it used to be the
    // only way a memory could surface at all, which meant unpinned entries
    // were invisible to the model no matter how relevant they were.
    const scored = rest.map((m) => {
      const memoryWords = tokenize(`${m.label} ${m.content}`);
      let overlap = 0;
      for (const w of messageWords) if (memoryWords.has(w)) overlap++;
      return { memory: m, score: overlap + (m.pinned ? 0.5 : 0) };
    });

    const matched = scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score);
    rankedRest =
      matched.length > 0
        ? matched.map((s) => s.memory)
        // Nothing matched by keyword — fall back to the most recently updated
        // memories rather than silently sending nothing, since the user may be
        // referencing something indirectly the keyword match can't catch.
        : [...rest].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  }

  return [...instructions, ...rankedRest.slice(0, restLimit)];
}
