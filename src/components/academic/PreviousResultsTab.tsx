"use client";

import { useEffect, useRef, useState } from "react";
import { abortableFetch, isAbortError, wasUserCancelled } from "@/lib/abortableFetch";
import { ACCEPTED_SYLLABUS_EXTENSIONS, formatBytes, isAcceptedFile } from "@/lib/uploadHelpers";

// Server budget is parseFile's 45s + extractExamResults' 60s.
const UPLOAD_TIMEOUT_MS = 115_000;

type Subject = { id: number; name: string };
type Score = {
  id: number;
  score: number;
  maxScore: number;
  label: string | null;
  examType: string | null;
  source: string;
  date: string;
  subject: { name: string };
  chapter: { name: string } | null;
};

type PendingRow = {
  subject: string;
  score: number;
  maxScore: number;
  examType?: string;
  date?: string;
  chapterOrTopic?: string;
};

const EXAM_TYPES = ["unit_test", "monthly", "term", "midterm", "final", "other"];

export default function PreviousResultsTab() {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [history, setHistory] = useState<Score[]>([]);
  const [loading, setLoading] = useState(true);

  const [pendingId, setPendingId] = useState<number | null>(null);
  const [rows, setRows] = useState<PendingRow[]>([]);
  const [rawText, setRawText] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [lastFile, setLastFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [manual, setManual] = useState({ subjectId: "", score: "", maxScore: "", examType: "", label: "" });

  function load() {
    Promise.all([
      fetch("/api/subjects").then((r) => r.json()),
      fetch("/api/scores").then((r) => r.json()),
    ])
      .then(([subs, scores]) => {
        setSubjects(subs.map((s: { id: number; name: string }) => ({ id: s.id, name: s.name })));
        setHistory(scores);
      })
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
    const form = new FormData();
    form.append("file", file);
    const { promise, controller } = abortableFetch("/api/exam-results/upload", { method: "POST", body: form }, UPLOAD_TIMEOUT_MS);
    abortRef.current = controller;
    try {
      const res = await promise;
      const data = await res.json();
      if (!res.ok) {
        setUploadError(data.error ?? "Upload failed.");
        return;
      }
      setRawText(data.rawText ?? null);
      setPendingId(data.pendingId ?? null);
      if (data.results?.length > 0) {
        setRows(data.results);
        setLastFile(null);
      } else {
        setUploadError(data.error);
      }
    } catch (err) {
      if (isAbortError(err)) {
        setUploadError(
          wasUserCancelled(controller) ? "Upload cancelled." : "This is taking too long and was cancelled. You can retry, or try a smaller file.",
        );
      } else {
        setUploadError("Upload failed. Check your connection and try again.");
      }
    } finally {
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
    if (!isAcceptedFile(file, ACCEPTED_SYLLABUS_EXTENSIONS)) {
      setUploadError(`"${file.name}" isn't a supported format. Supported: ${ACCEPTED_SYLLABUS_EXTENSIONS.join(", ")}.`);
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
    if (!isAcceptedFile(file, ACCEPTED_SYLLABUS_EXTENSIONS)) {
      setUploadError(`"${file.name}" isn't a supported format. Supported: ${ACCEPTED_SYLLABUS_EXTENSIONS.join(", ")}.`);
      return;
    }
    runUpload(file);
  }

  function updateRow(i: number, patch: Partial<PendingRow>) {
    setRows((r) => r.map((row, idx) => (idx === i ? { ...row, ...patch } : row)));
  }
  function removeRow(i: number) {
    setRows((r) => r.filter((_, idx) => idx !== i));
  }

  async function confirmRows() {
    setBusy(true);
    try {
      await fetch("/api/exam-results/pending", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pendingId,
          rows: rows.map((r) => ({
            subjectName: r.subject,
            score: Number(r.score),
            maxScore: Number(r.maxScore),
            examType: r.examType || undefined,
            date: r.date || undefined,
            chapterOrTopic: r.chapterOrTopic || undefined,
          })),
        }),
      });
      setRows([]);
      setPendingId(null);
      setRawText(null);
      load();
    } finally {
      setBusy(false);
    }
  }

  function discard() {
    if (pendingId) fetch(`/api/exam-results/pending?id=${pendingId}`, { method: "DELETE" });
    setRows([]);
    setPendingId(null);
    setRawText(null);
    setUploadError(null);
  }

  async function addManual(e: React.FormEvent) {
    e.preventDefault();
    const score = Number(manual.score);
    const maxScore = Number(manual.maxScore);
    if (!manual.subjectId || !Number.isFinite(score) || !Number.isFinite(maxScore) || maxScore <= 0) return;
    await fetch("/api/scores", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subjectId: Number(manual.subjectId),
        score,
        maxScore,
        examType: manual.examType || undefined,
        label: manual.label || undefined,
      }),
    });
    setManual({ subjectId: "", score: "", maxScore: "", examType: "", label: "" });
    load();
  }

  if (loading) return <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">Loading previous results…</div>;

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-2xl border border-card-border bg-card p-5">
        <h2 className="text-sm font-medium">Previous Results</h2>
        <p className="text-xs text-muted">Extracted marks are never saved until you review and confirm them.</p>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!busy) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
            isDragging ? "border-accent-sage bg-accent-sage/5" : "border-card-border"
          }`}
        >
          <p className="text-sm">Drag and drop a report card or marksheet here</p>
          <p className="mt-1 text-xs text-muted">PDF or photo (JPG, PNG, WEBP) — up to 15 MB</p>
          <label className="mt-3 inline-block w-fit cursor-pointer rounded-lg border border-card-border bg-card px-3 py-1.5 text-sm hover:bg-background">
            Browse files
            <input
              ref={fileRef}
              type="file"
              accept={ACCEPTED_SYLLABUS_EXTENSIONS.join(",")}
              className="hidden"
              onChange={handleFile}
              disabled={busy}
            />
          </label>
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
              {lastFile ? `${lastFile.name} — ` : ""}Extracting marks… ({elapsedSec}s)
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

        {rows.length > 0 && (
          <div className="space-y-2 border-t border-card-border pt-3">
            <p className="text-xs font-medium text-muted">Review before saving</p>
            {rows.map((row, i) => (
              <div key={i} className="grid grid-cols-2 gap-2 rounded-lg border border-card-border bg-background p-2 sm:grid-cols-6">
                <input
                  value={row.subject}
                  onChange={(e) => updateRow(i, { subject: e.target.value })}
                  placeholder="Subject"
                  className="rounded-lg border border-card-border bg-card px-2 py-1 text-xs sm:col-span-2"
                />
                <input
                  value={row.score}
                  onChange={(e) => updateRow(i, { score: Number(e.target.value) })}
                  type="number"
                  placeholder="Score"
                  className="rounded-lg border border-card-border bg-card px-2 py-1 text-xs"
                />
                <input
                  value={row.maxScore}
                  onChange={(e) => updateRow(i, { maxScore: Number(e.target.value) })}
                  type="number"
                  placeholder="Out of"
                  className="rounded-lg border border-card-border bg-card px-2 py-1 text-xs"
                />
                <select
                  value={row.examType ?? ""}
                  onChange={(e) => updateRow(i, { examType: e.target.value })}
                  className="rounded-lg border border-card-border bg-card px-2 py-1 text-xs"
                >
                  <option value="">Exam type…</option>
                  {EXAM_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t.replace("_", " ")}
                    </option>
                  ))}
                </select>
                <button onClick={() => removeRow(i)} className="text-xs text-muted hover:text-foreground">
                  Remove
                </button>
              </div>
            ))}
            <div className="flex gap-2">
              <button
                onClick={confirmRows}
                disabled={busy}
                className="rounded-lg bg-gradient-to-br from-accent-sage to-accent-lavender px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50"
              >
                Confirm &amp; save
              </button>
              <button onClick={discard} className="rounded-lg border border-card-border px-3 py-1.5 text-sm hover:bg-background">
                Discard
              </button>
            </div>
          </div>
        )}

        {rows.length === 0 && rawText && (
          <details className="rounded-lg border border-card-border bg-background p-2 text-xs">
            <summary className="cursor-pointer text-muted">Show extracted raw text</summary>
            <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap text-[11px] text-muted">{rawText}</pre>
          </details>
        )}

        <form onSubmit={addManual} className="grid grid-cols-2 gap-2 border-t border-card-border pt-3 sm:grid-cols-5">
          <select
            value={manual.subjectId}
            onChange={(e) => setManual((f) => ({ ...f, subjectId: e.target.value }))}
            className="rounded-lg border border-card-border bg-background px-2 py-1 text-xs"
          >
            <option value="">Subject…</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <input
            value={manual.score}
            onChange={(e) => setManual((f) => ({ ...f, score: e.target.value }))}
            type="number"
            placeholder="Score"
            className="rounded-lg border border-card-border bg-background px-2 py-1 text-xs"
          />
          <input
            value={manual.maxScore}
            onChange={(e) => setManual((f) => ({ ...f, maxScore: e.target.value }))}
            type="number"
            placeholder="Out of"
            className="rounded-lg border border-card-border bg-background px-2 py-1 text-xs"
          />
          <select
            value={manual.examType}
            onChange={(e) => setManual((f) => ({ ...f, examType: e.target.value }))}
            className="rounded-lg border border-card-border bg-background px-2 py-1 text-xs"
          >
            <option value="">Exam type…</option>
            {EXAM_TYPES.map((t) => (
              <option key={t} value={t}>
                {t.replace("_", " ")}
              </option>
            ))}
          </select>
          <button type="submit" className="rounded-lg border border-card-border px-2 py-1 text-xs hover:bg-background">
            Add
          </button>
        </form>
      </div>

      <div className="space-y-2 rounded-2xl border border-card-border bg-card p-5">
        <h2 className="text-sm font-medium">History</h2>
        {history.length === 0 ? (
          <p className="text-xs text-muted">No results recorded yet.</p>
        ) : (
          <ul className="space-y-1 text-xs text-muted">
            {history.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-1.5">
                <span className="text-foreground">{s.subject.name}</span>
                <span>
                  {s.score}/{s.maxScore}
                </span>
                {s.examType && <span>· {s.examType.replace("_", " ")}</span>}
                {s.label && <span>· {s.label}</span>}
                <span>· {new Date(s.date).toLocaleDateString()}</span>
                {s.source === "upload" && <span className="rounded-full bg-background px-1.5 py-0.5 text-[10px]">from upload</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
