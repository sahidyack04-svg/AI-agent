"use client";

import { useCallback, useState } from "react";
import type { StagedAttachment } from "./useChat";

export type UploadingFile = {
  localId: string;
  fileName: string;
  sizeBytes: number;
  status: "uploading" | "done" | "error";
  result?: StagedAttachment;
  error?: string;
};

export function useFileUpload() {
  const [files, setFiles] = useState<UploadingFile[]>([]);

  const addFiles = useCallback((fileList: FileList | File[]) => {
    const list = Array.from(fileList);
    for (const file of list) {
      const localId = `${file.name}-${Date.now()}-${Math.random()}`;
      setFiles((f) => [...f, { localId, fileName: file.name, sizeBytes: file.size, status: "uploading" }]);

      const form = new FormData();
      form.append("file", file);

      fetch("/api/upload", { method: "POST", body: form })
        .then((r) => r.json())
        .then((data: StagedAttachment & { error?: string }) => {
          setFiles((f) =>
            f.map((item) =>
              item.localId === localId
                ? data.error && !data.extractedText && !data.isImage
                  ? { ...item, status: "error", error: data.error }
                  : { ...item, status: "done", result: data }
                : item,
            ),
          );
        })
        .catch(() => {
          setFiles((f) =>
            f.map((item) => (item.localId === localId ? { ...item, status: "error", error: "Upload failed" } : item)),
          );
        });
    }
  }, []);

  function removeFile(localId: string) {
    setFiles((f) => f.filter((item) => item.localId !== localId));
  }

  function clear() {
    setFiles([]);
  }

  const readyAttachments: StagedAttachment[] = files
    .filter((f) => f.status === "done" && f.result)
    .map((f) => f.result as StagedAttachment);

  const busy = files.some((f) => f.status === "uploading");

  return { files, addFiles, removeFile, clear, readyAttachments, busy };
}
