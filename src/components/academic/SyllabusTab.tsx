"use client";

import { useEffect, useRef, useState } from "react";
import { ACCEPTED_SYLLABUS_EXTENSIONS, formatBytes, isAcceptedFile } from "@/lib/uploadHelpers";

type DraftTopic = { name: string; learningObjective?: string };
type DraftChapter = { name: string; unit?: string; topics: DraftTopic[] };
type DraftSubject = { name: string; chapters: DraftChapter[] };
type Draft = { subjects: DraftSubject[]; unclearNotes: string[] };

type SavedTopic = { id: number; name: string; learningObjective: string | null };
type SavedChapter = { id: number; name: string; unit: string | null; topics: SavedTopic[] };
type SavedSubject = { id: number; name: string; chapters: SavedChapter[] };

type SyllabusDiff = {
  newSubjects: string[];
  addedChapters: { subject: string; chapter: string; unit?: string }[];
  addedTopics: { subject: string; chapter: string; topics: string[] }[];
  removedChapters: { subject: string; chapter: string }[];
};

function DiffSummary({ diff }: { diff: SyllabusDiff }) {
  const hasChanges =
    diff.newSubjects.length > 0 || diff.addedChapters.length > 0 || diff.addedTopics.length > 0 || diff.removedChapters.length > 0;
  if (!hasChanges) {
    return <p className="rounded-lg border border-card-border bg-background p-2 text-xs text-muted">No changes compared to what&apos;s already saved.</p>;
  }
  return (
    <div className="space-y-1.5 rounded-lg border border-card-border bg-background p-3 text-xs">
      <p className="font-medium">Compared to your saved syllabus</p>
      {diff.newSubjects.length > 0 && <p className="text-emerald-600">New subject: {diff.newSubjects.join(", ")}</p>}
      {diff.addedChapters.map((c, i) => (
        <p key={`added-${i}`} className="text-emerald-600">
          New chapter in {c.subject}: {c.chapter}
        </p>
      ))}
      {diff.addedTopics.map((c, i) => (
        <p key={`modified-${i}`} className="text-accent-sage">
          {c.subject} — {c.chapter}: new topic(s) {c.topics.join(", ")}
        </p>
      ))}
      {diff.removedChapters.map((c, i) => (
        <p key={`removed-${i}`} className="text-amber-600">
          {c.subject} — {c.chapter} is no longer in this upload (not removed automatically — remove it yourself in the Subjects tab if it&apos;s really gone).
        </p>
      ))}
    </div>
  );
}

function emptyDraft(): Draft {
  return { subjects: [], unclearNotes: [] };
}

function DraftEditor({ draft, setDraft }: { draft: Draft; setDraft: (d: Draft) => void }) {
  function updateSubject(si: number, patch: Partial<DraftSubject>) {
    const subjects = draft.subjects.map((s, i) => (i === si ? { ...s, ...patch } : s));
    setDraft({ ...draft, subjects });
  }
  function updateChapter(si: number, ci: number, patch: Partial<DraftChapter>) {
    const chapters = draft.subjects[si].chapters.map((c, i) => (i === ci ? { ...c, ...patch } : c));
    updateSubject(si, { chapters });
  }
  function updateTopic(si: number, ci: number, ti: number, patch: Partial<DraftTopic>) {
    const topics = draft.subjects[si].chapters[ci].topics.map((t, i) => (i === ti ? { ...t, ...patch } : t));
    updateChapter(si, ci, { topics });
  }
  function removeSubject(si: number) {
    setDraft({ ...draft, subjects: draft.subjects.filter((_, i) => i !== si) });
  }
  function removeChapter(si: number, ci: number) {
    updateSubject(si, { chapters: draft.subjects[si].chapters.filter((_, i) => i !== ci) });
  }
  function removeTopic(si: number, ci: number, ti: number) {
    updateChapter(si, ci, { topics: draft.subjects[si].chapters[ci].topics.filter((_, i) => i !== ti) });
  }
  function addSubject() {
    setDraft({ ...draft, subjects: [...draft.subjects, { name: "New subject", chapters: [] }] });
  }
  function addChapter(si: number) {
    updateSubject(si, { chapters: [...draft.subjects[si].chapters, { name: "New chapter", topics: [] }] });
  }
  function addTopic(si: number, ci: number) {
    updateChapter(si, ci, { topics: [...draft.subjects[si].chapters[ci].topics, { name: "New topic" }] });
  }

  return (
    <div className="space-y-3">
      {draft.unclearNotes.length > 0 && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs">
          <p className="font-medium text-amber-600">Sections AIRA couldn&apos;t confidently read</p>
          <ul className="mt-1 list-disc pl-4 text-muted">
            {draft.unclearNotes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </div>
      )}

      {draft.subjects.map((subject, si) => (
        <div key={si} className="rounded-xl border border-card-border bg-background p-3">
          <div className="flex items-center gap-2">
            <input
              value={subject.name}
              onChange={(e) => updateSubject(si, { name: e.target.value })}
              className="flex-1 rounded-lg border border-card-border bg-card px-2 py-1 text-sm font-medium"
            />
            <button onClick={() => removeSubject(si)} className="text-xs text-muted hover:text-foreground">
              Remove subject
            </button>
          </div>

          <div className="mt-2 space-y-2 pl-3">
            {subject.chapters.map((chapter, ci) => (
              <div key={ci} className="rounded-lg border border-card-border bg-card p-2">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={chapter.name}
                    onChange={(e) => updateChapter(si, ci, { name: e.target.value })}
                    placeholder="Chapter name"
                    className="flex-1 rounded-lg border border-card-border bg-background px-2 py-1 text-xs"
                  />
                  <input
                    value={chapter.unit ?? ""}
                    onChange={(e) => updateChapter(si, ci, { unit: e.target.value })}
                    placeholder="Unit (optional)"
                    className="w-28 rounded-lg border border-card-border bg-background px-2 py-1 text-xs"
                  />
                  <button onClick={() => removeChapter(si, ci)} className="text-xs text-muted hover:text-foreground">
                    Remove
                  </button>
                </div>

                <div className="mt-1.5 space-y-1 pl-3">
                  {chapter.topics.map((topic, ti) => (
                    <div key={ti} className="flex items-center gap-2">
                      <input
                        value={topic.name}
                        onChange={(e) => updateTopic(si, ci, ti, { name: e.target.value })}
                        placeholder="Topic"
                        className="flex-1 rounded-lg border border-card-border bg-background px-2 py-1 text-[11px]"
                      />
                      <button onClick={() => removeTopic(si, ci, ti)} className="text-[11px] text-muted hover:text-foreground">
                        ×
                      </button>
                    </div>
                  ))}
                  <button onClick={() => addTopic(si, ci)} className="text-[11px] text-accent-sage">
                    + Add topic
                  </button>
                </div>
              </div>
            ))}
            <button onClick={() => addChapter(si)} className="text-xs text-accent-sage">
              + Add chapter
            </button>
          </div>
        </div>
      ))}

      <button onClick={addSubject} className="rounded-lg border border-card-border px-3 py-1.5 text-xs hover:bg-background">
        + Add subject
      </button>
    </div>
  );
}

// Server-side budget is parseFile's 45s + extractSyllabusStructure's 60s; give the
// client a little headroom above that so a real (if slow) response isn't cut off
// right before it would have arrived.
const CLIENT_UPLOAD_TIMEOUT_MS = 115_000;

const ACCEPTED_EXTENSIONS = ACCEPTED_SYLLABUS_EXTENSIONS;

// Elapsed-time-based stage labels — honest about what's *likely* happening server
// side (based on the real budgets above), not a fabricated progress percentage.
function stageForElapsed(sec: number): string {
  if (sec < 2) return "Uploading file…";
  if (sec < 6) return "Validating and reading the document…";
  if (sec < 20) return "Extracting content (running OCR if the file is scanned)…";
  if (sec < 90) return "Identifying subjects, chapters and topics…";
  return "Still working — this can take a while the first time while the local model loads…";
}

function StepIcon({ n }: { n: number }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      {n === 1 && <path d="M12 16V4M7 9l5-5 5 5M5 20h14" strokeLinecap="round" strokeLinejoin="round" />}
      {n === 2 && <path d="M4 7h16M4 12h10M4 17h7" strokeLinecap="round" />}
      {n === 3 && <path d="M4 6h7M4 12h7M4 18h7M15 6l2 2 4-4M15 14l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />}
      {n === 4 && <path d="M20 6 9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}

function WorkflowSteps({
  step1Done,
  step1Current,
  step2Done,
  step2Current,
  step3Done,
  step3Current,
  step4Done,
  step4Current,
}: {
  step1Done: boolean;
  step1Current: boolean;
  step2Done: boolean;
  step2Current: boolean;
  step3Done: boolean;
  step3Current: boolean;
  step4Done: boolean;
  step4Current: boolean;
}) {
  const steps = [
    { n: 1, label: "Upload Syllabus", done: step1Done, current: step1Current },
    { n: 2, label: "Extract Subjects & Chapters", done: step2Done, current: step2Current },
    { n: 3, label: "Organise Topics", done: step3Done, current: step3Current },
    { n: 4, label: "Review and Save", done: step4Done, current: step4Current },
  ];
  return (
    <div className="grid gap-2 sm:grid-cols-4">
      {steps.map((s) => (
        <div
          key={s.n}
          className={`flex items-center gap-2.5 rounded-[10px] border p-3 transition-colors ${
            s.current
              ? "border-accent-sage bg-light-sage"
              : s.done
                ? "border-card-border bg-card-secondary"
                : "border-card-border bg-card"
          }`}
        >
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
              s.done ? "bg-dark-sage text-white" : s.current ? "bg-accent-sage text-white" : "bg-light-sage text-deep-sage"
            }`}
          >
            <StepIcon n={s.n} />
          </span>
          <span className={`text-xs font-medium ${s.current || s.done ? "text-foreground" : "text-text-muted"}`}>{s.label}</span>
        </div>
      ))}
    </div>
  );
}

export default function SyllabusTab() {
  const [subjects, setSubjects] = useState<SavedSubject[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [uploadId, setUploadId] = useState<number | null>(null);
  const [rawText, setRawText] = useState<string | null>(null);
  const [diff, setDiff] = useState<SyllabusDiff | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [lastFile, setLastFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  function load() {
    fetch("/api/subjects")
      .then((r) => r.json())
      .then(setSubjects)
      .finally(() => setLoading(false));
  }
  useEffect(load, []);

  useEffect(() => {
    if (!uploading) return;
    setElapsedSec(0);
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [uploading]);

  async function runUpload(file: File) {
    setBusy(true);
    setUploading(true);
    setUploadError(null);
    setRawText(null);
    setLastFile(file);
    const controller = new AbortController();
    abortRef.current = controller;
    const timeoutId = setTimeout(() => controller.abort(), CLIENT_UPLOAD_TIMEOUT_MS);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/syllabus/upload", { method: "POST", body: form, signal: controller.signal });
      const data = await res.json();
      if (!res.ok) {
        setUploadError(data.error ?? "Upload failed.");
        return;
      }
      setRawText(data.rawText ?? null);
      setDiff(data.diff ?? null);
      if (data.structure) {
        setDraft(data.structure);
        setUploadId(data.uploadId);
        setLastFile(null);
      } else {
        setUploadError(data.error);
        setUploadId(data.uploadId ?? null);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setUploadError(
          controller.signal.reason === "user"
            ? "Upload cancelled."
            : "This is taking too long and was cancelled. You can retry, or try a smaller file or a clearer photo.",
        );
      } else {
        setUploadError("Upload failed. Check your connection and try again.");
      }
    } finally {
      clearTimeout(timeoutId);
      abortRef.current = null;
      setBusy(false);
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function cancelUpload() {
    abortRef.current?.abort("user");
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!isAcceptedFile(file, ACCEPTED_EXTENSIONS)) {
      setUploadError(`"${file.name}" isn't a supported format. Supported: ${ACCEPTED_EXTENSIONS.join(", ")}.`);
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    await runUpload(file);
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    if (busy) return;
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (!isAcceptedFile(file, ACCEPTED_EXTENSIONS)) {
      setUploadError(`"${file.name}" isn't a supported format. Supported: ${ACCEPTED_EXTENSIONS.join(", ")}.`);
      return;
    }
    runUpload(file);
  }

  async function saveDraft() {
    if (!draft) return;
    setBusy(true);
    try {
      await fetch("/api/syllabus/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uploadId, structure: draft }),
      });
      setDraft(null);
      setUploadId(null);
      setRawText(null);
      setDiff(null);
      load();
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">Loading syllabus…</div>;

  const hasSaved = subjects.length > 0 && !draft && !uploading;
  const saving = busy && !uploading && draft != null;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-serif text-2xl italic tracking-tight text-foreground">Syllabus Intelligence</h1>
        <p className="mt-1 text-sm text-text-secondary">Upload a syllabus and AIRA extracts subjects, chapters and topics for you to review before anything is saved.</p>
      </div>

      <WorkflowSteps
        step1Done={hasSaved || draft != null || uploading}
        step1Current={!draft && !uploading && !hasSaved}
        step2Done={draft != null || hasSaved}
        step2Current={uploading}
        step3Done={hasSaved || saving}
        step3Current={draft != null && !saving}
        step4Done={hasSaved}
        step4Current={saving}
      />

      <div className="space-y-3 rounded-[14px] border border-card-border bg-card p-5">
        <h2 className="text-sm font-medium">Upload a syllabus</h2>
        <p className="text-xs text-muted">Nothing is saved until you review and confirm it below.</p>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!busy) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`rounded-[10px] border-2 border-dashed p-5 text-center transition-colors ${
            isDragging ? "border-accent-sage bg-light-sage" : "border-card-border"
          }`}
        >
          <p className="text-sm">Drag and drop a syllabus file here</p>
          <p className="mt-1 text-xs text-muted">PDF, DOC(X), XLS(X), PPTX, TXT, MD, JPG, PNG, WEBP — up to 15 MB</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <label className="cursor-pointer rounded-lg border border-card-border bg-card px-3 py-1.5 text-sm hover:bg-background">
              Browse files
              <input
                ref={fileRef}
                type="file"
                accept={ACCEPTED_EXTENSIONS.join(",")}
                className="hidden"
                onChange={handleFile}
                disabled={busy}
              />
            </label>
            <button
              onClick={() => {
                setDraft(emptyDraft());
                setUploadId(null);
                setRawText(null);
                setDiff(null);
                setUploadError(null);
              }}
              className="rounded-lg border border-card-border bg-card px-3 py-1.5 text-sm hover:bg-background"
            >
              Enter manually
            </button>
          </div>
          {lastFile && !uploading && (
            <p className="mt-2 text-xs text-muted">
              {lastFile.name} · {formatBytes(lastFile.size)}
            </p>
          )}
        </div>

        {uploading && (
          <div className="flex items-center gap-3 rounded-lg border border-card-border bg-background px-3 py-2 text-xs">
            <span className="h-3 w-3 shrink-0 animate-spin rounded-full border-2 border-accent-sage border-t-transparent" />
            <span className="flex-1 text-muted">
              {lastFile ? `${lastFile.name} — ` : ""}
              {stageForElapsed(elapsedSec)} ({elapsedSec}s)
            </span>
            <button onClick={cancelUpload} className="shrink-0 font-medium text-foreground hover:underline">
              Cancel
            </button>
          </div>
        )}
        {busy && !uploading && <p className="text-xs text-muted">Working…</p>}
        {uploadError && (
          <div className="flex items-center gap-3 text-xs">
            <p className="flex-1 text-red-500">{uploadError}</p>
            {lastFile && (
              <button onClick={() => runUpload(lastFile)} className="shrink-0 font-medium text-accent-sage hover:underline">
                Retry
              </button>
            )}
          </div>
        )}

        {draft && (
          <div className="space-y-3 border-t border-card-border pt-3">
            {diff && <DiffSummary diff={diff} />}
            <DraftEditor draft={draft} setDraft={setDraft} />
            <div className="flex gap-2">
              <button
                onClick={saveDraft}
                disabled={busy || draft.subjects.length === 0}
                className="rounded-lg bg-gradient-to-br from-accent-sage to-accent-lavender px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50"
              >
                Save syllabus
              </button>
              <button onClick={() => setDraft(null)} className="rounded-lg border border-card-border px-3 py-1.5 text-sm hover:bg-background">
                Cancel
              </button>
            </div>
          </div>
        )}

        {!draft && rawText && (
          <details className="rounded-lg border border-card-border bg-background p-2 text-xs">
            <summary className="cursor-pointer text-muted">Show extracted raw text</summary>
            <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap text-[11px] text-muted">{rawText}</pre>
          </details>
        )}
      </div>

      <div className="space-y-3 rounded-[14px] border border-card-border bg-card p-5">
        <h2 className="text-sm font-medium">Saved syllabus</h2>
        {subjects.length === 0 ? (
          <p className="text-xs text-muted">No syllabus saved yet.</p>
        ) : (
          <div className="space-y-2">
            {subjects.map((s) => (
              <div key={s.id} className="rounded-lg border border-card-border bg-background p-3">
                <p className="text-sm font-medium">{s.name}</p>
                {s.chapters.length === 0 ? (
                  <p className="text-xs text-muted">No chapters yet.</p>
                ) : (
                  <ul className="mt-1 space-y-1 text-xs text-muted">
                    {s.chapters.map((c) => (
                      <li key={c.id}>
                        {c.unit ? `[${c.unit}] ` : ""}
                        {c.name}
                        {c.topics.length > 0 && <span> — {c.topics.map((t) => t.name).join(", ")}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
