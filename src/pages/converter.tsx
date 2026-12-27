"use client";

import { useEffect, useRef, useState } from "react";
import {
  Archive,
  ArrowLeftRight,
  Check,
  FileAudio2,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileType2,
  FileVideo2,
  RotateCcw,
  Upload,
  X,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import Button from "@/components/Button";
import PageHeader from "@/components/PageHeader";
import SectionCard from "@/components/SectionCard";
import { getApiBaseUrl } from "@/lib/tracex";

type Format = { ext: string; name: string; group: string };
type Status = "idle" | "running" | "done" | "error";

type Capabilities = {
  available: boolean;
  maxFileSizeBytes?: number;
  categories?: Record<string, boolean>;
};

const FORMAT_GROUPS = [
  {
    key: "Documents",
    icon: FileText,
    formats: [
      ["pdf", "PDF"],
      ["docx", "Word"],
      ["txt", "Plain Text"],
      ["html", "HTML"],
    ],
  },
  { key: "Presentations", icon: FileType2, formats: [["pptx", "PowerPoint"]] },
  {
    key: "Spreadsheets",
    icon: FileSpreadsheet,
    formats: [
      ["xlsx", "Excel"],
      ["csv", "CSV"],
      ["tsv", "TSV"],
    ],
  },
  {
    key: "Images",
    icon: FileImage,
    formats: [
      ["jpg", "JPEG"],
      ["png", "PNG"],
      ["webp", "WebP"],
      ["avif", "AVIF"],
    ],
  },
  {
    key: "Audio",
    icon: FileAudio2,
    formats: [
      ["mp3", "MP3"],
      ["wav", "WAV"],
      ["m4a", "M4A"],
      ["flac", "FLAC"],
      ["aac", "AAC"],
    ],
  },
  {
    key: "Video",
    icon: FileVideo2,
    formats: [
      ["mp4", "MP4"],
      ["mov", "MOV"],
      ["mkv", "MKV"],
      ["webm", "WebM"],
      ["avi", "AVI"],
    ],
  },
  { key: "Archives", icon: Archive, formats: [["zip", "ZIP Archive"]] },
] as const;

const EXTRA_TARGETS: Record<string, string> = {
  compress: "Compress PDF",
  split: "Split PDF",
  merge: "Merge PDFs",
  extract: "Extract ZIP",
  gif: "Animated GIF",
};

const FORMATS: Format[] = FORMAT_GROUPS.flatMap((group) =>
  group.formats.map(([ext, name]) => ({ ext, name, group: group.key }))
);

const TARGETS: Record<string, string[]> = {
  pdf: ["docx", "txt", "html", "png", "jpg", "compress", "split", "merge"],
  docx: ["pdf", "txt", "html"],
  txt: ["pdf", "docx", "html"],
  html: ["pdf", "docx", "txt"],
  pptx: ["pdf"],
  xlsx: ["pdf", "csv", "tsv"],
  csv: ["pdf", "xlsx", "tsv"],
  tsv: ["pdf", "xlsx", "csv"],
  jpg: ["png", "webp", "avif"],
  png: ["jpg", "webp", "avif"],
  webp: ["jpg", "png", "avif"],
  avif: ["jpg", "png", "webp"],
  mp3: ["wav", "m4a", "flac", "aac"],
  wav: ["mp3", "m4a", "flac", "aac"],
  m4a: ["mp3", "wav", "flac", "aac"],
  flac: ["mp3", "wav", "m4a", "aac"],
  aac: ["mp3", "wav", "m4a", "flac"],
  mp4: ["mov", "mkv", "webm", "gif", "mp3", "wav", "m4a", "flac", "aac"],
  mov: ["mp4", "mkv", "webm", "gif", "mp3", "wav", "m4a", "flac", "aac"],
  mkv: ["mp4", "mov", "webm", "gif", "mp3", "wav", "m4a", "flac", "aac"],
  webm: ["mp4", "mov", "mkv", "gif", "mp3", "wav", "m4a", "flac", "aac"],
  avi: ["mp4", "mov", "mkv", "webm", "gif", "mp3", "wav"],
  zip: ["extract"],
};

function labelFor(ext: string) {
  return EXTRA_TARGETS[ext] || FORMATS.find((f) => f.ext === ext)?.name || ext.toUpperCase();
}

function extensionOf(name: string) {
  return name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] || "";
}

function matchesSource(file: File, source: string) {
  const ext = extensionOf(file.name);
  return source === "jpg" ? ext === "jpg" || ext === "jpeg" : ext === source;
}

export default function ConverterPage() {
  const [from, setFrom] = useState("pdf");
  const [to, setTo] = useState("txt");
  const [files, setFiles] = useState<File[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState("");
  const [progress, setProgress] = useState(0);
  const [capabilities, setCapabilities] = useState<Capabilities | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const apiBase = getApiBaseUrl();

  useEffect(() => {
    let active = true;
    fetch("/api/converter")
      .then((res) => res.json())
      .then((data: Capabilities) => {
        if (active) setCapabilities(data);
      })
      .catch(() => {
        if (active) setCapabilities({ available: false });
      });
    return () => {
      active = false;
      xhrRef.current?.abort();
    };
  }, []);

  const validTargets = TARGETS[from] || [];
  const maxBytes = capabilities?.maxFileSizeBytes ?? 100 * 1024 * 1024;

  function addFiles(list: FileList | File[]) {
    const incoming = Array.from(list);
    const compatible = incoming.filter((file) => matchesSource(file, from));
    const withinLimit = compatible.filter((file) => file.size <= maxBytes);
    if (incoming.length > compatible.length) {
      setMessage(`Ignored files that do not match ${from.toUpperCase()}.`);
    } else if (compatible.length > withinLimit.length) {
      setMessage(`Some files exceeded the ${(maxBytes / 1024 / 1024).toFixed(0)} MB limit.`);
    } else {
      setMessage("");
    }
    if (withinLimit.length) {
      setFiles((prev) => [...prev, ...withinLimit].slice(0, 10));
      setStatus("idle");
    }
  }

  function handleFromChange(nextFrom: string) {
    xhrRef.current?.abort();
    setFrom(nextFrom);
    setTo((TARGETS[nextFrom] || [])[0] || "pdf");
    setFiles((prev) => prev.filter((f) => matchesSource(f, nextFrom)));
    setStatus("idle");
    setMessage("");
    setProgress(0);
  }

  function convert() {
    if (!files.length || status === "running") return;
    if (from === "pdf" && to === "merge" && files.length < 2) {
      setStatus("error");
      setMessage("Select at least 2 PDF files to merge.");
      return;
    }

    const form = new FormData();
    form.append("from", from);
    form.append("to", to);
    files.forEach((f) => form.append("files", f));

    setStatus("running");
    setProgress(0);
    setMessage("Uploading files to TraceX conversion backend...");

    const xhr = new XMLHttpRequest();
    xhrRef.current = xhr;
    xhr.open("POST", `${apiBase}/api/convert`);
    xhr.responseType = "blob";

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return;
      const pct = Math.round((event.loaded / event.total) * 100);
      setProgress(pct);
      if (pct >= 100) setMessage("Processing on server...");
    };

    xhr.onload = async () => {
      xhrRef.current = null;
      if (xhr.status < 200 || xhr.status >= 300) {
        let errorMessage = "Conversion failed.";
        try {
          const parsed = JSON.parse(await xhr.response.text()) as { error?: string };
          if (parsed.error) errorMessage = parsed.error;
        } catch {
          // Keep default error message.
        }
        setStatus("error");
        setMessage(errorMessage);
        return;
      }

      const blob = xhr.response as Blob;
      const disposition = xhr.getResponseHeader("Content-Disposition") || "";
      const match = disposition.match(/filename="?([^";]+)"?/);
      const fallbackExt =
        to === "extract" || to === "split" ? "zip" : to === "merge" || to === "compress" ? "pdf" : to;
      const fallback =
        files.length > 1
          ? `tracex-${to}-files.zip`
          : `${files[0].name.replace(/\.[^.]+$/, "")}.${fallbackExt}`;
      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = match?.[1] || fallback;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 3000);

      setProgress(100);
      setStatus("done");
      setMessage("Conversion complete. Download started.");
    };

    xhr.onerror = () => {
      xhrRef.current = null;
      setStatus("error");
      setMessage("Could not reach the conversion backend. Check NEXT_PUBLIC_API_URL and tracex-be.");
    };

    xhr.onabort = () => {
      xhrRef.current = null;
      setStatus("idle");
      setProgress(0);
      setMessage("Conversion cancelled.");
    };

    xhr.send(form);
  }

  return (
    <AppShell>
      <PageHeader
        title="File Converter"
        subtitle="Documents, images, audio, video, PDF tools, and safe ZIP extraction."
      />

      {capabilities && (
        <div
          className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-xs"
          style={{ borderColor: "var(--border)", background: "var(--surface)" }}
        >
          <span className="flex items-center gap-2">
            <span
              className="h-2 w-2 rounded-full"
              style={{
                background: capabilities.available ? "var(--success)" : "var(--warning)",
              }}
            />
            {capabilities.available
              ? "Conversion backend connected."
              : "Conversion backend offline. Start tracex-be or configure NEXT_PUBLIC_API_URL."}
          </span>
          {capabilities.available && capabilities.categories && (
            <div className="flex flex-wrap gap-1.5 text-[10px]">
              {Object.entries(capabilities.categories).map(([key, ready]) => (
                <span
                  key={key}
                  className="rounded border px-2 py-0.5 capitalize"
                  style={{
                    borderColor: "var(--border)",
                    color: ready ? "var(--success)" : "var(--muted)",
                  }}
                >
                  {key}: {ready ? "ready" : "missing binary"}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      <SectionCard title="1. Choose formats" description="Only valid conversions for your source format are shown.">
        <div className="grid gap-4 md:grid-cols-[1fr_auto_1fr] md:items-end">
          <div>
            <label className="mb-1.5 block text-xs font-medium" htmlFor="conv-from">From</label>
            <select
              id="conv-from"
              value={from}
              onChange={(e) => handleFromChange(e.target.value)}
              className="h-11 w-full rounded-xl border px-3 text-sm"
              style={{ background: "var(--surface-solid)", borderColor: "var(--border)", color: "var(--text)" }}
            >
              {FORMAT_GROUPS.map((group) => (
                <optgroup key={group.key} label={group.key}>
                  {group.formats.map(([ext, name]) => (
                    <option key={ext} value={ext}>
                      {ext.toUpperCase()} — {name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          <div className="flex justify-center pb-2.5" style={{ color: "var(--muted)" }}>
            <ArrowLeftRight size={18} />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium" htmlFor="conv-to">To / Action</label>
            <select
              id="conv-to"
              value={to}
              onChange={(e) => { setTo(e.target.value); setStatus("idle"); setMessage(""); }}
              className="h-11 w-full rounded-xl border px-3 text-sm"
              style={{ background: "var(--surface-solid)", borderColor: "var(--border)", color: "var(--text)" }}
            >
              {validTargets.map((ext) => (
                <option key={ext} value={ext}>
                  {ext.toUpperCase()} — {labelFor(ext)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </SectionCard>

      <SectionCard title="2. Upload files" description={`Accepts up to 10 ${from.toUpperCase()} files (max ${(maxBytes / 1024 / 1024).toFixed(0)} MB each).`}>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={from === "jpg" ? ".jpg,.jpeg" : `.${from}`}
          className="hidden"
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files);
            e.currentTarget.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            addFiles(e.dataTransfer.files);
          }}
          className="flex min-h-[160px] w-full flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-8 text-center transition-colors hover:border-[var(--primary)]"
          style={{ borderColor: "var(--border)", background: "var(--background-soft)" }}
        >
          <Upload size={22} style={{ color: "var(--primary)" }} />
          <p className="mt-3 text-sm font-semibold">Drop {from.toUpperCase()} files here or click to browse</p>
          <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
            Temporary server files are cleaned up immediately after conversion.
          </p>
        </button>

        {files.length > 0 && (
          <div className="mt-4 divide-y rounded-xl border" style={{ borderColor: "var(--border)" }}>
            {files.map((file, idx) => (
              <div key={`${file.name}-${idx}`} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                <span className="truncate font-medium">{file.name}</span>
                <span className="flex items-center gap-3 shrink-0" style={{ color: "var(--muted)" }}>
                  {(file.size / 1024 / 1024).toFixed(2)} MB
                  <button
                    type="button"
                    aria-label={`Remove ${file.name}`}
                    onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                    className="rounded p-1 hover:bg-[var(--surface-hover)]"
                  >
                    <X size={14} />
                  </button>
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <Button
            variant="secondary"
            onClick={() => {
              xhrRef.current?.abort();
              setFiles([]);
              setStatus("idle");
              setMessage("");
              setProgress(0);
            }}
          >
            <RotateCcw size={14} /> Reset
          </Button>
          <Button
            onClick={convert}
            disabled={!files.length || status === "running"}
          >
            {status === "running" ? "Converting..." : `Convert to ${to.toUpperCase()}`}
          </Button>
        </div>

        {(message || status === "running") && (
          <div
            className="mt-4 rounded-xl border px-4 py-3 text-xs"
            style={{
              borderColor: "var(--border)",
              background: "var(--background-soft)",
              color: status === "error" ? "var(--danger)" : status === "done" ? "var(--success)" : "var(--text)",
            }}
          >
            <p className="flex items-center gap-2">
              {status === "done" && <Check size={14} />}
              {message}
            </p>
            {status === "running" && (
              <div className="mt-2 h-1.5 overflow-hidden rounded-full" style={{ background: "var(--border)" }}>
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${progress}%`, background: "var(--primary)" }}
                />
              </div>
            )}
          </div>
        )}
      </SectionCard>
    </AppShell>
  );
}
