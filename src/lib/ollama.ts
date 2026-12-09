import { addDays, parseDateKey, startOfLocalDay } from "@/lib/dateKey";
import { streamText, isStepCount } from "ai";
import { google } from "@ai-sdk/google";
import { createAiraTools } from "@/lib/aiTools";
import { chooseChatProvider, isQuotaError, GEMINI_PRIMARY_MODEL, GEMINI_FALLBACK_MODELS } from "@/lib/modelRouter";

const OLLAMA_HOST = process.env.OLLAMA_HOST ?? "http://localhost:11434";
const OLLAMA_MODEL = process.env.OLLAMA_MODEL ?? "llama3.2:3b";
const OLLAMA_VISION_MODEL = process.env.OLLAMA_VISION_MODEL ?? "moondream";
const OLLAMA_NUM_CTX = Number(process.env.OLLAMA_NUM_CTX ?? 4096);

// Still used for messaging/the handful of Ollama-only structured-extraction
// helpers below (those are genuinely unreachable from Vercel, no fallback
// attempted — see their call sites in chat/route.ts). The MAIN chat/voice
// stream's provider choice now goes through src/lib/modelRouter.ts's real
// reachability/configuration check instead of trusting this flag alone —
// see streamOllamaChat.
export const ON_VERCEL = Boolean(process.env.VERCEL);

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
  images?: string[]; // base64, no data: prefix
};

/**
 * Turns a raw thrown error from either model path into one honest, specific
 * sentence instead of dumping a stack-shaped message (e.g. "RetryError
 * [AI_RetryError]: Failed after 3 attempts...") at the user. Never invents a
 * cause it can't actually detect — falls through to a generic-but-honest
 * message rather than guessing.
 */
export function describeModelError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  const lower = message.toLowerCase();
  if (lower.includes("quota") || lower.includes("resource_exhausted") || lower.includes("429")) {
    return ON_VERCEL
      ? "AIRA's shared AI service has temporarily hit its usage limit. Please try again in a few minutes."
      : "The local AI model reported a rate limit. Please try again in a moment.";
  }
  if (lower.includes("econnrefused") || lower.includes("fetch failed") || lower.includes("network")) {
    return ON_VERCEL
      ? "Couldn't reach the AI service right now — this is likely a temporary network issue. Please try again."
      : "Couldn't reach Ollama at localhost:11434 — make sure it's running ('ollama serve') and try again.";
  }
  if (lower.includes("timeout") || lower.includes("timed out")) {
    return "That took too long to respond and timed out. Please try again — if this keeps happening, try a shorter question.";
  }
  if (lower.includes("safety") || lower.includes("blocked") || lower.includes("prohibited_content")) {
    return "That request was blocked by the AI provider's safety filters. Try rephrasing the question.";
  }
  return ON_VERCEL
    ? "AIRA couldn't get a response from the AI service just now. Please try again."
    : "AIRA couldn't get a response from the local model just now. Please try again.";
}

export type StreamMeta = { provider: "gemini" | "ollama"; model: string; fellBack: boolean };

export async function* streamOllamaChat(
  userId: string,
  messages: ChatMessage[],
  opts?: { signal?: AbortSignal; vision?: boolean; meta?: Partial<StreamMeta> },
): AsyncGenerator<string> {
  const provider = await chooseChatProvider(ON_VERCEL);
  if (provider === "none") {
    throw new Error("No AI provider is currently configured or reachable.");
  }

  if (provider === "gemini") {
    // Gemini is text-only here — an attached image is dropped rather than
    // sent, since there's no local Ollama vision model to fall back to
    // either. The system prompt is passed separately, same as Gemini's own
    // convention (and matches what the AI SDK expects generally).
    const systemMessages = messages.filter((m) => m.role === "system");
    const conversationMessages = messages.filter((m) => m.role !== "system");
    const systemText = systemMessages.map((m) => m.content).join("\n\n") || undefined;
    const convMessages = conversationMessages.map((m) => ({ role: m.role, content: m.content }));

    const modelsToTry = [GEMINI_PRIMARY_MODEL, ...GEMINI_FALLBACK_MODELS];
    let lastErr: unknown;
    for (let i = 0; i < modelsToTry.length; i++) {
      const modelName = modelsToTry[i];
      try {
        const result = streamText({
          model: google(modelName),
          system: systemText,
          messages: convMessages,
          tools: createAiraTools(userId),
          stopWhen: isStepCount(8),
          abortSignal: opts?.signal,
        });
        const iterator = result.textStream[Symbol.asyncIterator]();
        // Forces the request to actually start here, so a rejection (e.g.
        // quota) surfaces BEFORE anything is yielded to the caller — only
        // then is it safe to silently retry with a same-tier fallback model
        // without risking duplicate or half-sent output.
        const first = await iterator.next();
        if (opts?.meta) {
          opts.meta.provider = "gemini";
          opts.meta.model = modelName;
          opts.meta.fellBack = i > 0;
        }
        if (!first.done) yield first.value;
        while (true) {
          const next = await iterator.next();
          if (next.done) break;
          yield next.value;
        }
        return;
      } catch (err) {
        lastErr = err;
        const isLastModel = i === modelsToTry.length - 1;
        if (!isQuotaError(err) || isLastModel) throw err;
        // quota error on the first chunk of a non-final model — nothing was
        // yielded yet for this attempt, so retrying from scratch with the
        // next same-tier model is safe.
      }
    }
    throw lastErr;
  }

  if (opts?.meta) {
    opts.meta.provider = "ollama";
    opts.meta.model = opts?.vision ? OLLAMA_VISION_MODEL : OLLAMA_MODEL;
    opts.meta.fellBack = false;
  }
  const model = opts?.vision ? OLLAMA_VISION_MODEL : OLLAMA_MODEL;

  const res = await fetch(`${OLLAMA_HOST}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages,
      stream: true,
      // keeps the model resident between requests instead of reloading it
      // from disk on every turn, which otherwise dominates response latency
      keep_alive: "30m",
      options: { num_ctx: OLLAMA_NUM_CTX },
    }),
    signal: opts?.signal,
  });

  if (!res.ok || !res.body) {
    throw new Error(`Ollama request failed: ${res.status} ${await res.text().catch(() => "")}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.trim()) continue;
      const parsed = JSON.parse(line) as { message?: { content?: string }; done?: boolean };
      if (parsed.message?.content) {
        yield parsed.message.content;
      }
    }
  }
}

export type ReminderIntent = {
  text: string;
  whenIso: string;
  repeat: "once" | "daily" | "weekly";
  channel: "app" | "whatsapp";
};

// Small local models are unreliable at ISO date ARITHMETIC ("day after
// tomorrow" from an arbitrary current date), but reliable at CLASSIFYING
// which relative day phrase was used. So the model only identifies relative_days
// (or an explicit calendar date) and a time-of-day — the actual Date is then
// computed deterministically in code (see resolveReminderWhen), never trusted
// from model arithmetic. This is what makes "day after tomorrow" never collapse
// into "tomorrow" or "today".
const REMINDER_TOOL = {
  type: "function",
  function: {
    name: "schedule_reminder",
    description: "Schedule a reminder for the user, optionally delivered via WhatsApp.",
    parameters: {
      type: "object",
      properties: {
        text: { type: "string", description: "What to remind the user about" },
        relative_days: {
          type: "number",
          description:
            "0 = today, 1 = tomorrow, 2 = day after tomorrow, 7 = in a week, etc. Use 0 if the user only gave a time (e.g. 'remind me at 6pm') with no day phrase. Ignored if specific_date is set.",
        },
        specific_date: {
          type: "string",
          description: "YYYY-MM-DD, ONLY if the user named an explicit calendar date (e.g. 'on March 5th'). Otherwise omit.",
        },
        time: { type: "string", description: "24h HH:mm if a specific time was mentioned, e.g. '18:00'. Omit if no time was stated." },
        repeat: { type: "string", enum: ["once", "daily", "weekly"] },
        channel: { type: "string", enum: ["app", "whatsapp"] },
      },
      required: ["text", "relative_days"],
    },
  },
};

/** Deterministic date resolution — the one and only place that turns the
 * model's relative-day classification into an actual Date. */
function resolveReminderWhen(now: Date, relativeDays: number, specificDate: string | null, time: string | null): Date {
  let base: Date;
  if (specificDate && /^\d{4}-\d{2}-\d{2}$/.test(specificDate)) {
    base = parseDateKey(specificDate);
  } else {
    base = addDays(startOfLocalDay(now), Number.isFinite(relativeDays) ? Math.round(relativeDays) : 0);
  }

  if (time && /^\d{1,2}:\d{2}$/.test(time)) {
    const [h, m] = time.split(":").map(Number);
    base.setHours(h, m, 0, 0);
  } else {
    base.setHours(9, 0, 0, 0); // sensible default for a day-only reminder with no stated time
  }

  // A bare "remind me at 6pm" with no day phrase means today if that time
  // hasn't passed yet, otherwise tomorrow — but only when no explicit date
  // or relative-day phrase was given (relativeDays === 0 from the "no day
  // phrase" default, not from an explicit "today").
  if (!specificDate && relativeDays === 0 && base.getTime() <= now.getTime()) {
    base = addDays(base, 1);
  }

  return base;
}

/**
 * Uses Ollama's native tool-calling (non-streaming) to turn a natural-language
 * reminder request into a structured spec. Returns null if the model didn't
 * call the tool (i.e. it decided this wasn't actually a reminder request).
 */
export async function extractReminderIntent(userMessage: string, nowIso: string): Promise<ReminderIntent | null> {
  const now = new Date(nowIso);
  const res = await fetch(`${OLLAMA_HOST}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: OLLAMA_MODEL,
      stream: false,
      messages: [
        {
          role: "system",
          content: `The current date and time is ${nowIso} (today is day 0). If the user is asking to be reminded of something, call schedule_reminder. Classify WHICH relative day they meant (relative_days) or extract an explicit calendar date (specific_date) — do not compute a final date yourself, just identify the day. Only call the tool if this is genuinely a reminder request.`,
        },
        { role: "user", content: userMessage },
      ],
      tools: [REMINDER_TOOL],
      options: { num_ctx: OLLAMA_NUM_CTX },
    }),
    signal: AbortSignal.timeout(20000),
  });

  if (!res.ok) return null;
  const data = await res.json();
  const call = data?.message?.tool_calls?.[0];
  if (!call || call.function?.name !== "schedule_reminder") return null;

  const args = call.function.arguments;
  if (!args?.text) return null;

  const relativeDays = typeof args.relative_days === "number" ? args.relative_days : Number(args.relative_days);
  const when = resolveReminderWhen(
    now,
    Number.isFinite(relativeDays) ? relativeDays : 0,
    typeof args.specific_date === "string" ? args.specific_date : null,
    typeof args.time === "string" ? args.time : null,
  );
  if (Number.isNaN(when.getTime())) return null;

  return {
    text: String(args.text),
    whenIso: when.toISOString(),
    repeat: ["once", "daily", "weekly"].includes(args.repeat) ? args.repeat : "once",
    channel: args.channel === "whatsapp" ? "whatsapp" : "app",
  };
}

export type ExtractedTopic = { name: string; learningObjective?: string };
export type ExtractedChapter = { name: string; unit?: string; topics: ExtractedTopic[] };
export type ExtractedSubject = { name: string; chapters: ExtractedChapter[] };
export type SyllabusStructure = { subjects: ExtractedSubject[]; unclearNotes: string[] };

// A flat row-per-topic shape, not nested subjects->chapters->topics: small local
// models are unreliable at producing correctly nested tool-call arguments (observed
// llama3.2:3b emitting Python-repr strings and mismatched braces for nested schemas),
// but are reliable at flat arrays of rows. Rows are grouped into the nested
// SyllabusStructure shape in extractSyllabusStructure below.
const SYLLABUS_TOOL = {
  type: "function",
  function: {
    name: "save_syllabus",
    description: "Save one row per topic (or per chapter, if it has no listed topics) found in the syllabus text.",
    parameters: {
      type: "object",
      properties: {
        rows: {
          type: "array",
          description: "Every subject/chapter/topic row found in the syllabus text.",
          items: {
            type: "object",
            properties: {
              subject: { type: "string" },
              unit: { type: "string", description: "Unit or section this chapter belongs to, if stated" },
              chapter: { type: "string" },
              topic: { type: "string", description: "Leave empty if this chapter has no sub-topics listed" },
              learningObjective: { type: "string" },
            },
            required: ["subject", "chapter"],
          },
        },
        unclearNotes: {
          type: "array",
          description: "Short notes about any sections of the syllabus that were missing, unreadable, or ambiguous. Empty array if none.",
          items: { type: "string" },
        },
      },
      required: ["rows", "unclearNotes"],
    },
  },
};

function asString(v: unknown): string | undefined {
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
}

/**
 * Small local models (llama3.2:3b included) sometimes return nested array/object
 * tool-call arguments as JSON-encoded strings instead of native JSON values.
 * This unwraps that one level so downstream validation sees real arrays/objects.
 */
function coerceJson(v: unknown): unknown {
  if (typeof v !== "string") return v;
  try {
    return JSON.parse(v);
  } catch {
    return v;
  }
}

function asArray(v: unknown): unknown[] {
  const coerced = coerceJson(v);
  return Array.isArray(coerced) ? coerced : [];
}

/**
 * Extracts subjects/chapters/topics from raw syllabus text using Ollama tool-calling,
 * the same mechanism as extractReminderIntent. Returns null (rather than throwing or
 * guessing) if the model's output can't be validated into the expected shape, so the
 * caller can fall back to showing the raw text for manual entry.
 */
export async function extractSyllabusStructure(text: string): Promise<SyllabusStructure | null> {
  const res = await fetch(`${OLLAMA_HOST}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: OLLAMA_MODEL,
      stream: false,
      messages: [
        {
          role: "system",
          content:
            "You extract academic syllabus structure from raw document text. The text may be prose/outline style, or a CSV/spreadsheet table (lines like 'Chapter,Topic,Max Marks' with one data row per topic) — in table form, treat the sheet name or a dedicated column as the subject, a 'Chapter' column as chapter, and a 'Topic' column as topic. Call save_syllabus with one row per topic (or one row per chapter, leaving topic empty, if it lists no sub-topics). Use the subject name exactly as it appears in the text, character for character — do not shorten, generalize, translate, or rename it. Do not invent chapters or topics that aren't present in the text. If a section is missing, unreadable, or unclear, add a short note to unclearNotes instead of guessing its content.",
        },
        { role: "user", content: text },
      ],
      tools: [SYLLABUS_TOOL],
      options: { num_ctx: OLLAMA_NUM_CTX },
    }),
    signal: AbortSignal.timeout(60000),
  });

  if (!res.ok) return null;
  const data = await res.json();
  const call = data?.message?.tool_calls?.[0];
  if (!call || call.function?.name !== "save_syllabus") return null;

  const args = call.function.arguments;
  if (!args) return null;
  const rawRows = asArray(args.rows);
  if (rawRows.length === 0) return null;

  // Group flat {subject, unit, chapter, topic, learningObjective} rows into
  // Subject -> Chapter -> Topic, preserving first-seen order.
  const subjects: ExtractedSubject[] = [];
  const subjectIndex = new Map<string, number>();
  const chapterIndex = new Map<string, number>(); // keyed by `${subjectName} ${chapterName}`

  for (const rawRowUnknown of rawRows) {
    const row = rawRowUnknown as Record<string, unknown>;
    const subjectName = asString(row?.subject);
    const chapterName = asString(row?.chapter);
    if (!subjectName || !chapterName) continue;

    if (!subjectIndex.has(subjectName)) {
      subjectIndex.set(subjectName, subjects.length);
      subjects.push({ name: subjectName, chapters: [] });
    }
    const subject = subjects[subjectIndex.get(subjectName)!];

    const chapterKey = `${subjectName} ${chapterName}`;
    if (!chapterIndex.has(chapterKey)) {
      chapterIndex.set(chapterKey, subject.chapters.length);
      subject.chapters.push({ name: chapterName, unit: asString(row?.unit), topics: [] });
    }
    const chapter = subject.chapters[chapterIndex.get(chapterKey)!];

    const topicName = asString(row?.topic);
    if (topicName && !chapter.topics.some((t) => t.name === topicName)) {
      chapter.topics.push({ name: topicName, learningObjective: asString(row?.learningObjective) });
    }
  }

  if (subjects.length === 0) return null;

  const unclearNotes = asArray(args.unclearNotes).filter((n): n is string => typeof n === "string");

  return { subjects, unclearNotes };
}

export type ExtractedExamResult = {
  subject: string;
  score: number;
  maxScore: number;
  examType?: string;
  date?: string;
  chapterOrTopic?: string;
};

const EXAM_RESULTS_TOOL = {
  type: "function",
  function: {
    name: "save_exam_results",
    description: "Save the exam/test results extracted from the provided report card or marksheet text.",
    parameters: {
      type: "object",
      properties: {
        results: {
          type: "array",
          items: {
            type: "object",
            properties: {
              subject: { type: "string" },
              score: { type: "number", description: "Marks obtained" },
              maxScore: { type: "number", description: "Maximum possible marks" },
              examType: { type: "string", description: "e.g. unit_test, monthly, term, midterm, final" },
              date: { type: "string", description: "ISO date of the exam, if stated" },
              chapterOrTopic: { type: "string", description: "Chapter or topic the marks relate to, if stated" },
            },
            required: ["subject", "score", "maxScore"],
          },
        },
      },
      required: ["results"],
    },
  },
};

/**
 * Extracts subject-wise marks from raw report-card/marksheet text. Returns null if
 * nothing valid could be extracted, so the caller falls back to manual entry rather
 * than saving fabricated scores.
 */
export async function extractExamResults(text: string): Promise<ExtractedExamResult[] | null> {
  const res = await fetch(`${OLLAMA_HOST}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: OLLAMA_MODEL,
      stream: false,
      messages: [
        {
          role: "system",
          content:
            "You extract subject-wise exam marks from raw report card or marksheet text. Call save_exam_results with every subject/score pair you can actually find. Only include rows where both the score and maximum score are stated or clearly computable from the text. Never invent marks.",
        },
        { role: "user", content: text },
      ],
      tools: [EXAM_RESULTS_TOOL],
      options: { num_ctx: OLLAMA_NUM_CTX },
    }),
    signal: AbortSignal.timeout(60000),
  });

  if (!res.ok) return null;
  const data = await res.json();
  const call = data?.message?.tool_calls?.[0];
  if (!call || call.function?.name !== "save_exam_results") return null;

  const args = call.function.arguments;
  if (!args) return null;
  const rawResults = asArray(args.results);

  const results: ExtractedExamResult[] = [];
  for (const rawUnknown of rawResults) {
    const raw = rawUnknown as Record<string, unknown>;
    const subject = asString(raw?.subject);
    const score = typeof raw?.score === "number" ? raw.score : Number(raw?.score);
    const maxScore = typeof raw?.maxScore === "number" ? raw.maxScore : Number(raw?.maxScore);
    if (!subject || !Number.isFinite(score) || !Number.isFinite(maxScore) || maxScore <= 0) continue;
    results.push({ subject, score, maxScore, examType: asString(raw?.examType), date: asString(raw?.date), chapterOrTopic: asString(raw?.chapterOrTopic) });
  }

  return results.length > 0 ? results : null;
}

/** Transcribes a photographed/scanned page (syllabus or report card) into plain text via the vision model. */
export async function transcribeImage(userId: string, base64: string, hint: string): Promise<string> {
  let out = "";
  for await (const chunk of streamOllamaChat(
    userId,
    [
      {
        role: "user",
        content: `Transcribe all text visible in this image as plain text, preserving structure (headings, lists, tables as rows). This is a photo of ${hint}. Do not summarize or omit anything — transcribe exactly what's written.`,
        images: [base64],
      },
    ],
    { vision: true },
  )) {
    out += chunk;
  }
  return out.trim();
}

export type AssessmentQuestionType = "mcq" | "short_answer" | "structured" | "calculation" | "application";
const QUESTION_TYPES: AssessmentQuestionType[] = ["mcq", "short_answer", "structured", "calculation", "application"];

export type GeneratedQuestion = {
  type: AssessmentQuestionType;
  prompt: string;
  options?: string[];
  correctAnswer: string;
  maxScore: number;
};

const GENERATE_QUESTIONS_TOOL = {
  type: "function",
  function: {
    name: "save_questions",
    description: "Save the generated assessment questions.",
    parameters: {
      type: "object",
      properties: {
        questions: {
          type: "array",
          items: {
            type: "object",
            properties: {
              type: { type: "string", enum: QUESTION_TYPES },
              prompt: { type: "string" },
              options: {
                type: "array",
                description: "4 answer options, MCQ only. Omit for other question types.",
                items: { type: "string" },
              },
              correctAnswer: {
                type: "string",
                description: "For MCQ, the exact text of the correct option. Otherwise the reference answer.",
              },
            },
            required: ["type", "prompt", "correctAnswer"],
          },
        },
      },
      required: ["questions"],
    },
  },
};

/**
 * Generates assessment questions from the student's own syllabus scope (never invents
 * topics beyond what's passed in). Flat single-level array, matching the schema shape
 * this local model handles reliably (see extractSyllabusStructure's history above).
 * Returns null if nothing valid could be produced.
 */
export async function generateAssessmentQuestions(opts: {
  subjectName: string;
  scopeLabel: string;
  objectives: string[];
  difficulty: string;
  count: number;
  excludePrompts: string[];
}): Promise<GeneratedQuestion[] | null> {
  const objectivesLine = opts.objectives.length ? ` Learning objectives: ${opts.objectives.join("; ")}.` : "";
  const excludeLine = opts.excludePrompts.length
    ? ` Do not repeat or closely rephrase any of these already-asked questions: ${opts.excludePrompts.map((p) => `"${p}"`).join(", ")}.`
    : "";

  const res = await fetch(`${OLLAMA_HOST}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: OLLAMA_MODEL,
      stream: false,
      messages: [
        {
          role: "system",
          content:
            `You write exam-style assessment questions for a student studying ${opts.subjectName}, scoped strictly to: ${opts.scopeLabel}.${objectivesLine} ` +
            `Write ${opts.count} questions at "${opts.difficulty}" difficulty, mixing types from mcq/short_answer/structured/calculation/application as appropriate for the subject. ` +
            `MCQ questions need exactly 4 options with one correct. Call save_questions with the result. Never ask about anything outside the given scope.${excludeLine}`,
        },
        { role: "user", content: "Generate the questions now." },
      ],
      tools: [GENERATE_QUESTIONS_TOOL],
      options: { num_ctx: OLLAMA_NUM_CTX },
    }),
    signal: AbortSignal.timeout(90000),
  });

  if (!res.ok) return null;
  const data = await res.json();
  const call = data?.message?.tool_calls?.[0];
  if (!call || call.function?.name !== "save_questions") return null;

  const args = call.function.arguments;
  if (!args) return null;
  const rawQuestions = asArray(args.questions);

  const excludeSet = new Set(opts.excludePrompts.map((p) => p.trim().toLowerCase()));
  const seen = new Set<string>();
  const questions: GeneratedQuestion[] = [];

  for (const rawUnknown of rawQuestions) {
    const raw = rawUnknown as Record<string, unknown>;
    const type = asString(raw?.type) as AssessmentQuestionType | undefined;
    const prompt = asString(raw?.prompt);
    const correctAnswer = asString(raw?.correctAnswer);
    if (!type || !QUESTION_TYPES.includes(type) || !prompt || !correctAnswer) continue;

    const key = prompt.trim().toLowerCase();
    if (excludeSet.has(key) || seen.has(key)) continue; // anti-repeat
    seen.add(key);

    const options = type === "mcq" ? asArray(raw.options).filter((o): o is string => typeof o === "string" && o.trim().length > 0) : undefined;
    if (type === "mcq" && (!options || options.length < 2)) continue; // unusable MCQ, drop rather than guess
    if (type === "mcq" && !options!.some((o) => o.trim().toLowerCase() === correctAnswer.trim().toLowerCase())) {
      continue; // model's correctAnswer doesn't match any of its own options — unanswerable, drop it rather than ship a broken question
    }

    questions.push({ type, prompt, options, correctAnswer, maxScore: 1 });
  }

  return questions.length > 0 ? questions : null;
}

export type FreeTextEvaluation = {
  isCorrect: boolean;
  scoreAwarded: number;
  feedback: string;
  // Only meaningful when isCorrect is false — the model's own judgment of
  // WHY, reusing this same evaluation call rather than a separate one.
  mistakeCategory: string | null;
};

const EVALUATE_ANSWER_TOOL = {
  type: "function",
  function: {
    name: "save_evaluation",
    description: "Save the evaluation of the student's answer.",
    parameters: {
      type: "object",
      properties: {
        isCorrect: { type: "boolean" },
        scoreAwarded: { type: "number", description: "0 to maxScore, allowing partial credit" },
        feedback: { type: "string", description: "Brief explanation of what was right or wrong" },
        mistakeCategory: {
          type: "string",
          enum: ["conceptual", "calculation", "formula", "missing_keywords", "misreading", "incomplete", "unit_error", "other"],
          description: "Only when isCorrect is false: the single best category for why the answer was wrong. Omit when isCorrect is true.",
        },
      },
      required: ["isCorrect", "scoreAwarded", "feedback"],
    },
  },
};

/**
 * Grades a free-text answer (short_answer/structured/calculation/application) against
 * a reference answer. MCQ is graded in plain code elsewhere — never via the model,
 * since exact-match grading doesn't need an LLM and removes a failure mode.
 */
export async function evaluateFreeTextAnswer(opts: {
  prompt: string;
  correctAnswer: string;
  studentAnswer: string;
  maxScore: number;
}): Promise<FreeTextEvaluation | null> {
  const res = await fetch(`${OLLAMA_HOST}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: OLLAMA_MODEL,
      stream: false,
      messages: [
        {
          role: "system",
          content:
            "You mark a student's answer against a reference answer. An answer that shows correct method but never reaches a final numeric answer, or that hedges with uncertainty (e.g. \"not sure of the final value\"), is NOT fully correct — mark isCorrect false and award partial credit (roughly half of maxScore), not full credit. Only award full credit when the final answer is actually correct, or the question doesn't require a specific final value. Call save_evaluation with your result. Keep feedback to 1-2 sentences, specific about what was right or wrong. If isCorrect is false, also set mistakeCategory to the single best-fitting category for why — never guess a category when the answer is actually correct.",
        },
        {
          role: "user",
          content: `Question: ${opts.prompt}\nReference answer: ${opts.correctAnswer}\nMax score: ${opts.maxScore}\nStudent's answer: ${opts.studentAnswer}`,
        },
      ],
      tools: [EVALUATE_ANSWER_TOOL],
      options: { num_ctx: OLLAMA_NUM_CTX },
    }),
    signal: AbortSignal.timeout(60000),
  });

  if (!res.ok) return null;
  const data = await res.json();
  const call = data?.message?.tool_calls?.[0];
  if (!call || call.function?.name !== "save_evaluation") return null;

  const args = call.function.arguments;
  if (!args) return null;
  const isCorrect = typeof args.isCorrect === "boolean" ? args.isCorrect : coerceJson(args.isCorrect) === true;
  const scoreAwarded = typeof args.scoreAwarded === "number" ? args.scoreAwarded : Number(args.scoreAwarded);
  const feedback = asString(args.feedback);
  if (!Number.isFinite(scoreAwarded) || !feedback) return null;
  const mistakeCategory = !isCorrect ? asString(args.mistakeCategory) : null;

  return { isCorrect, scoreAwarded: Math.max(0, Math.min(opts.maxScore, scoreAwarded)), feedback, mistakeCategory: mistakeCategory || null };
}

export type CalculationVerification = { formula: string; givens: Record<string, number>; unit: string | null };

const VERIFY_CALCULATION_TOOL = {
  type: "function",
  function: {
    name: "save_verification",
    description: "Save the formula and input values that produce the claimed answer to this calculation question.",
    parameters: {
      type: "object",
      properties: {
        formula: {
          type: "string",
          description: "The arithmetic formula as a plain expression using variable names, e.g. 'sqrt(2*g*h)' or 'd/t'. Use g for gravity (9.8) if needed.",
        },
        givens: {
          type: "array",
          description: "The known input values from the question, as {name, value} pairs matching variable names used in the formula.",
          items: {
            type: "object",
            properties: { name: { type: "string" }, value: { type: "number" } },
            required: ["name", "value"],
          },
        },
        unit: { type: "string", description: "The unit of the final answer, e.g. 'm/s'." },
      },
      required: ["formula", "givens"],
    },
  },
};

/**
 * Reconstructs the formula and inputs behind a calculation question's claimed answer —
 * a second, independent model call from a different angle than generation, so the two
 * can be checked against each other with evaluateFormula (src/lib/mathVerify.ts) instead
 * of trusting either one blindly. Returns null if nothing usable comes back.
 */
export async function verifyCalculation(opts: { prompt: string; claimedAnswer: string }): Promise<CalculationVerification | null> {
  const res = await fetch(`${OLLAMA_HOST}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: OLLAMA_MODEL,
      stream: false,
      messages: [
        {
          role: "system",
          content:
            "Given a calculation question and its claimed answer, work out the formula and input values that would produce that answer. Call save_verification with the result. Use standard physics/math formulas and correct units.",
        },
        { role: "user", content: `Question: ${opts.prompt}\nClaimed answer: ${opts.claimedAnswer}` },
      ],
      tools: [VERIFY_CALCULATION_TOOL],
      options: { num_ctx: OLLAMA_NUM_CTX },
    }),
    signal: AbortSignal.timeout(60000),
  });

  if (!res.ok) return null;
  const data = await res.json();
  const call = data?.message?.tool_calls?.[0];
  if (!call || call.function?.name !== "save_verification") return null;

  const args = call.function.arguments;
  if (!args) return null;
  const formula = asString(args.formula);
  if (!formula) return null;

  const givens: Record<string, number> = {};
  for (const rawUnknown of asArray(args.givens)) {
    const raw = rawUnknown as Record<string, unknown>;
    const name = asString(raw?.name);
    const value = typeof raw?.value === "number" ? raw.value : Number(raw?.value);
    if (name && Number.isFinite(value)) givens[name.toLowerCase()] = value;
  }

  return { formula, givens, unit: asString(args.unit) ?? null };
}

export type ExtractedDailyTask = {
  title: string;
  category: "study" | "assignment" | "reading" | "personal" | "other";
  priority: "high" | "medium" | "low";
  estimatedMinutes?: number;
  dueTime?: string;
};

const DAILY_TASKS_TOOL = {
  type: "function",
  function: {
    name: "save_daily_tasks",
    description: "Save the user's list of things they want to accomplish today as structured tasks.",
    parameters: {
      type: "object",
      properties: {
        tasks: {
          type: "array",
          description: "One entry per distinct task the user mentioned. Do not invent tasks they didn't mention.",
          items: {
            type: "object",
            properties: {
              title: { type: "string", description: "Short task title, in the user's own words" },
              category: { type: "string", enum: ["study", "assignment", "reading", "personal", "other"] },
              priority: { type: "string", enum: ["high", "medium", "low"], description: "Guess based on urgency language (e.g. 'exam tomorrow' = high); default medium" },
              estimatedMinutes: { type: "number", description: "Only if a duration was stated or strongly implied (e.g. 'for one hour')" },
              dueTime: { type: "string", description: "24h HH:mm, only if a specific time was stated" },
            },
            required: ["title", "category", "priority"],
          },
        },
      },
      required: ["tasks"],
    },
  },
};

/**
 * Turns free-text daily planning input ("Study Physics for one hour. Finish
 * my English assignment.") into structured tasks. Returns null — never a
 * guessed/fabricated list — if Ollama is unreachable or returns nothing
 * usable, so the caller falls back to heuristicSplitTasks (plain titles,
 * no invented categories/priorities/durations).
 */
export async function extractDailyTasks(rawText: string): Promise<ExtractedDailyTask[] | null> {
  try {
    const res = await fetch(`${OLLAMA_HOST}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        stream: false,
        messages: [
          {
            role: "system",
            content:
              "The user is listing tasks they want to accomplish today, often one per sentence or line. Call save_daily_tasks with one entry per distinct task. Keep each title close to the user's own wording — don't rewrite it into something else. Never merge two distinct tasks into one, and never split one task into two.",
          },
          { role: "user", content: rawText },
        ],
        tools: [DAILY_TASKS_TOOL],
        options: { num_ctx: OLLAMA_NUM_CTX },
      }),
      signal: AbortSignal.timeout(20000),
    });

    if (!res.ok) return null;
    const data = await res.json();
    const call = data?.message?.tool_calls?.[0];
    if (!call || call.function?.name !== "save_daily_tasks") return null;

    const args = call.function.arguments;
    if (!args) return null;
    const rawTasks = asArray(args.tasks);

    const CATEGORIES = ["study", "assignment", "reading", "personal", "other"] as const;
    const PRIORITIES = ["high", "medium", "low"] as const;

    const tasks: ExtractedDailyTask[] = [];
    for (const rawUnknown of rawTasks) {
      const row = rawUnknown as Record<string, unknown>;
      const title = asString(row?.title);
      if (!title) continue;
      const category = (CATEGORIES as readonly string[]).includes(asString(row?.category) ?? "")
        ? (row.category as ExtractedDailyTask["category"])
        : "other";
      const priority = (PRIORITIES as readonly string[]).includes(asString(row?.priority) ?? "")
        ? (row.priority as ExtractedDailyTask["priority"])
        : "medium";
      const estimatedMinutes = typeof row?.estimatedMinutes === "number" ? row.estimatedMinutes : undefined;
      const dueTime = /^\d{1,2}:\d{2}$/.test(asString(row?.dueTime) ?? "") ? asString(row?.dueTime) : undefined;
      tasks.push({ title, category, priority, estimatedMinutes, dueTime });
    }

    return tasks.length > 0 ? tasks : null;
  } catch {
    return null;
  }
}

export type CheckinTaskStatus = "completed" | "uncertain" | "not_mentioned";
export type CheckinResult = { taskId: number; status: CheckinTaskStatus }[];

const CHECKIN_TOOL = {
  type: "function",
  function: {
    name: "save_checkin",
    description: "Save how the user's evening check-in response maps onto today's task list.",
    parameters: {
      type: "object",
      properties: {
        results: {
          type: "array",
          description: "One entry per task id given, in the same order.",
          items: {
            type: "object",
            properties: {
              taskId: { type: "number" },
              status: {
                type: "string",
                enum: ["completed", "uncertain", "not_mentioned"],
                description:
                  "'completed' only if the user clearly stated this exact task is done. 'uncertain' if they mentioned the subject/activity but it's not clear the task itself was finished (e.g. 'worked on physics' when the task is 'finish physics assignment'). 'not_mentioned' if nothing in their response relates to this task at all.",
              },
            },
            required: ["taskId", "status"],
          },
        },
        summary: { type: "string", description: "One warm sentence summarizing the day, based only on what the user said." },
      },
      required: ["results", "summary"],
    },
  },
};

/**
 * Compares the user's free-text evening answer against today's open tasks.
 * Deliberately conservative — 'uncertain' is the required output whenever the
 * user only mentions a related subject/activity without clearly confirming the
 * specific task is done, so the caller can ask for explicit confirmation rather
 * than auto-completing anything. Returns null (never a guessed mapping) if
 * Ollama is unavailable or returns nothing usable.
 */
export async function compareCheckinResponse(
  tasks: { id: number; title: string }[],
  rawText: string,
): Promise<{ results: CheckinResult; summary: string } | null> {
  try {
    const res = await fetch(`${OLLAMA_HOST}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        stream: false,
        messages: [
          {
            role: "system",
            content:
              `Today's tasks, by id: ${tasks.map((t) => `#${t.id} "${t.title}"`).join("; ")}. ` +
              "The user is answering 'how was your day / what did you manage to complete'. Call save_checkin with a status for every task id listed above. Never mark a task 'completed' just because the user mentioned the related subject or activity in passing — only when they clearly say that specific task is done. When in doubt, use 'uncertain', not 'completed'.",
          },
          { role: "user", content: rawText },
        ],
        tools: [CHECKIN_TOOL],
        options: { num_ctx: OLLAMA_NUM_CTX },
      }),
      signal: AbortSignal.timeout(20000),
    });

    if (!res.ok) return null;
    const data = await res.json();
    const call = data?.message?.tool_calls?.[0];
    if (!call || call.function?.name !== "save_checkin") return null;

    const args = call.function.arguments;
    if (!args) return null;
    const validIds = new Set(tasks.map((t) => t.id));
    const statuses: CheckinTaskStatus[] = ["completed", "uncertain", "not_mentioned"];

    const results: CheckinResult = [];
    for (const rawUnknown of asArray(args.results)) {
      const row = rawUnknown as Record<string, unknown>;
      const taskId = typeof row?.taskId === "number" ? row.taskId : Number(row?.taskId);
      const status = asString(row?.status);
      if (!validIds.has(taskId) || !status || !(statuses as string[]).includes(status)) continue;
      results.push({ taskId, status: status as CheckinTaskStatus });
    }

    // Any task the model omitted defaults to not_mentioned rather than being dropped.
    const covered = new Set(results.map((r) => r.taskId));
    for (const t of tasks) {
      if (!covered.has(t.id)) results.push({ taskId: t.id, status: "not_mentioned" });
    }

    const summary = asString(args.summary) ?? "";
    return { results, summary };
  } catch {
    return null;
  }
}

const TASK_COMPLETION_TOOL = {
  type: "function",
  function: {
    name: "mark_task_done",
    description: "Identify which of today's open tasks (if any) the user just said they finished.",
    parameters: {
      type: "object",
      properties: {
        taskId: {
          type: "number",
          description: "The id of the task the user clearly said is now done. Omit entirely if no task is clearly completed.",
        },
      },
      required: [],
    },
  },
};

/**
 * Detects a clear, specific task-completion statement in a normal chat
 * message ("I finished my biology revision") against today's OPEN tasks only.
 * Deliberately conservative — same bar as compareCheckinResponse: a vague
 * mention of the related subject is not enough, and this returns null (never
 * a guess) unless one task is unambiguously identified. Called only when a
 * cheap keyword pre-filter in the chat route suggests completion language.
 */
export async function extractTaskCompletionIntent(
  message: string,
  openTasks: { id: number; title: string }[],
): Promise<number | null> {
  if (openTasks.length === 0) return null;
  try {
    const res = await fetch(`${OLLAMA_HOST}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        stream: false,
        messages: [
          {
            role: "system",
            content:
              `Today's open tasks, by id: ${openTasks.map((t) => `#${t.id} "${t.title}"`).join("; ")}. ` +
              "If the user's message clearly states ONE of these specific tasks is now finished/done/completed, call mark_task_done with its id. If they only mention a related subject or activity in passing, or it's ambiguous which task (or none), do not call the tool with a taskId — omit it or don't call the tool at all. Never guess.",
          },
          { role: "user", content: message },
        ],
        tools: [TASK_COMPLETION_TOOL],
        options: { num_ctx: OLLAMA_NUM_CTX },
      }),
      signal: AbortSignal.timeout(20000),
    });

    if (!res.ok) return null;
    const data = await res.json();
    const call = data?.message?.tool_calls?.[0];
    if (!call || call.function?.name !== "mark_task_done") return null;

    const args = call.function.arguments;
    const taskId = typeof args?.taskId === "number" ? args.taskId : Number(args?.taskId);
    if (!Number.isFinite(taskId)) return null;
    return openTasks.some((t) => t.id === taskId) ? taskId : null;
  } catch {
    return null;
  }
}

export type TaskRescheduleIntent = { taskId: number; relativeDays?: number; weekday?: string; specificDate?: string };

const TASK_RESCHEDULE_TOOL = {
  type: "function",
  function: {
    name: "reschedule_task",
    description: "Identify which task the user wants moved to a different day, and which day.",
    parameters: {
      type: "object",
      properties: {
        taskId: { type: "number", description: "The id of the task to move. Omit if no specific task is clearly identified." },
        relative_days: { type: "number", description: "0 = today, 1 = tomorrow, 2 = day after tomorrow, etc. Omit if a weekday or specific_date is used instead." },
        weekday: { type: "string", description: "A weekday name like 'friday', if the user named one (e.g. 'until Friday')." },
        specific_date: { type: "string", description: "YYYY-MM-DD, only if the user named an explicit calendar date." },
      },
      required: ["taskId"],
    },
  },
};

/**
 * "Move maths to tomorrow" / "Postpone reading until Friday" — identifies
 * WHICH task and WHICH day was meant; same conservative, never-guess bar as
 * extractTaskCompletionIntent. The actual date is resolved deterministically
 * by resolveRelativeDate in src/lib/relativeDay.ts, not by the model.
 */
export async function extractTaskRescheduleIntent(
  message: string,
  openTasks: { id: number; title: string }[],
): Promise<TaskRescheduleIntent | null> {
  if (openTasks.length === 0) return null;
  try {
    const res = await fetch(`${OLLAMA_HOST}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        stream: false,
        messages: [
          {
            role: "system",
            content:
              `Today's open tasks, by id: ${openTasks.map((t) => `#${t.id} "${t.title}"`).join("; ")}. ` +
              "If the user clearly asks to move/postpone/reschedule ONE of these specific tasks to a different day, call reschedule_task identifying that task's id and the target day (relative_days, weekday, or specific_date — only one). If it's ambiguous which task, or no day is given, don't call the tool.",
          },
          { role: "user", content: message },
        ],
        tools: [TASK_RESCHEDULE_TOOL],
        options: { num_ctx: OLLAMA_NUM_CTX },
      }),
      signal: AbortSignal.timeout(20000),
    });

    if (!res.ok) return null;
    const data = await res.json();
    const call = data?.message?.tool_calls?.[0];
    if (!call || call.function?.name !== "reschedule_task") return null;

    const args = call.function.arguments;
    const taskId = typeof args?.taskId === "number" ? args.taskId : Number(args?.taskId);
    if (!openTasks.some((t) => t.id === taskId)) return null;

    return {
      taskId,
      relativeDays: typeof args?.relative_days === "number" ? args.relative_days : undefined,
      weekday: typeof args?.weekday === "string" ? args.weekday : undefined,
      specificDate: typeof args?.specific_date === "string" ? args.specific_date : undefined,
    };
  } catch {
    return null;
  }
}

const TASK_DELETE_TOOL = {
  type: "function",
  function: {
    name: "delete_task",
    description: "Identify which task the user wants permanently removed.",
    parameters: {
      type: "object",
      properties: {
        taskId: { type: "number", description: "The id of the task to delete. Omit if not clearly identified." },
      },
      required: ["taskId"],
    },
  },
};

/**
 * "Delete my chemistry task" — identifies the task only. This is
 * destructive, so the caller must show a confirmation before actually
 * deleting (see TASK_DELETE_CONFIRM marker in src/lib/reminderMarker.ts) —
 * this function never deletes anything itself.
 */
export async function extractTaskDeleteIntent(
  message: string,
  tasks: { id: number; title: string }[],
): Promise<number | null> {
  if (tasks.length === 0) return null;
  try {
    const res = await fetch(`${OLLAMA_HOST}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        stream: false,
        messages: [
          {
            role: "system",
            content:
              `Today's tasks, by id: ${tasks.map((t) => `#${t.id} "${t.title}"`).join("; ")}. ` +
              "If the user clearly asks to delete/remove one of these specific tasks, call delete_task with its id. If ambiguous or no task is named, don't call the tool.",
          },
          { role: "user", content: message },
        ],
        tools: [TASK_DELETE_TOOL],
        options: { num_ctx: OLLAMA_NUM_CTX },
      }),
      signal: AbortSignal.timeout(20000),
    });

    if (!res.ok) return null;
    const data = await res.json();
    const call = data?.message?.tool_calls?.[0];
    if (!call || call.function?.name !== "delete_task") return null;

    const args = call.function.arguments;
    const taskId = typeof args?.taskId === "number" ? args.taskId : Number(args?.taskId);
    return tasks.some((t) => t.id === taskId) ? taskId : null;
  } catch {
    return null;
  }
}

export type TaskAddIntent = { title: string; category: "study" | "assignment" | "reading" | "personal" | "other"; priority: "high" | "medium" | "low" };

const TASK_ADD_TOOL = {
  type: "function",
  function: {
    name: "add_task",
    description: "Add a single new task the user mentioned wanting to do today.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "Short task title, close to the user's own wording." },
        category: { type: "string", enum: ["study", "assignment", "reading", "personal", "other"] },
        priority: { type: "string", enum: ["high", "medium", "low"] },
      },
      required: ["title"],
    },
  },
};

/**
 * "Add a new physics revision task" — a single additive task from a normal
 * chat message, separate from the full multi-task morning planning flow
 * (extractDailyTasks above). Low-risk (non-destructive), so unlike delete
 * this is applied directly without a confirmation step.
 */
export async function extractTaskAddIntent(message: string): Promise<TaskAddIntent | null> {
  try {
    const res = await fetch(`${OLLAMA_HOST}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        stream: false,
        messages: [
          {
            role: "system",
            content:
              "If the user is asking to add a single new task/to-do for today, call add_task. If this isn't actually a request to add a task, don't call the tool.",
          },
          { role: "user", content: message },
        ],
        tools: [TASK_ADD_TOOL],
        options: { num_ctx: OLLAMA_NUM_CTX },
      }),
      signal: AbortSignal.timeout(20000),
    });

    if (!res.ok) return null;
    const data = await res.json();
    const call = data?.message?.tool_calls?.[0];
    if (!call || call.function?.name !== "add_task") return null;

    const args = call.function.arguments;
    const title = asString(args?.title);
    if (!title) return null;
    const CATEGORIES = ["study", "assignment", "reading", "personal", "other"] as const;
    const PRIORITIES = ["high", "medium", "low"] as const;
    const category = (CATEGORIES as readonly string[]).includes(asString(args?.category) ?? "") ? (args.category as TaskAddIntent["category"]) : "other";
    const priority = (PRIORITIES as readonly string[]).includes(asString(args?.priority) ?? "") ? (args.priority as TaskAddIntent["priority"]) : "medium";
    return { title, category, priority };
  } catch {
    return null;
  }
}

export async function isOllamaAvailable(): Promise<boolean> {
  // On Vercel, "available" means the Gateway fallback is in play — there's
  // no local Ollama to probe, and AI Gateway needs no separate health check.
  if (ON_VERCEL) return true;
  try {
    const res = await fetch(`${OLLAMA_HOST}/api/tags`, { signal: AbortSignal.timeout(2000) });
    return res.ok;
  } catch {
    return false;
  }
}
