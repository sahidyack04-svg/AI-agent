"use client";

import { useState } from "react";

export default function ExportTab() {
  const [downloading, setDownloading] = useState(false);

  async function download() {
    setDownloading(true);
    try {
      const res = await fetch("/api/export");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `aira-academic-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="space-y-3 rounded-2xl border border-card-border bg-card p-5">
      <h2 className="text-sm font-medium">Backup &amp; Export</h2>
      <p className="text-xs text-muted">
        Download everything AIRA has saved about your academics as a single JSON file: your profile (grade, curriculum, exam system,
        school information), subjects, chapters, topics, terms, previous test results, and every diagnostic/practice assessment with
        its questions and answers. It does not include app preferences (voice, theme, location, WhatsApp settings) or chat history —
        this is an academic-data export only. Nothing is deleted or changed by exporting.
      </p>
      <button
        onClick={download}
        disabled={downloading}
        className="rounded-lg bg-gradient-to-br from-accent-sage to-accent-lavender px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50"
      >
        {downloading ? "Preparing…" : "Download backup (JSON)"}
      </button>
    </div>
  );
}
