"use client";

import { useRef, useState } from "react";
import {
  Bot,
  Copy,
  Download,
  FileText,
  Globe,
  Image as ImageIcon,
  Mic,
  MicOff,
  Music,
  Sparkles,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import Button from "@/components/Button";
import PageHeader from "@/components/PageHeader";
import SectionCard from "@/components/SectionCard";
import { useToast } from "@/components/ToastProvider";
import { auth } from "@/lib/firebase";
import { logUserActivity } from "@/lib/tracex";

type NoteXMode =
  | "summary"
  | "mindmap"
  | "flashcards"
  | "mcq"
  | "qa"
  | "revision"
  | "notes"
  | "paraphrase"
  | "explain"
  | "translate";

type Flashcard = { q: string; a: string };
type McqItem = { question: string; options: string[]; answer: string };
type MindMapData = { root: string; branches: Array<{ label: string; detail: string }> };

const MODES: Array<{ id: NoteXMode; label: string; note: string }> = [
  { id: "summary", label: "Summary", note: "Local or AI" },
  { id: "mindmap", label: "Mind Map", note: "Local or AI" },
  { id: "flashcards", label: "Flashcards", note: "Local or AI" },
  { id: "mcq", label: "MCQs", note: "Local or AI" },
  { id: "qa", label: "Q&A", note: "Local or AI" },
  { id: "revision", label: "Revision Sheet", note: "Local or AI" },
  { id: "notes", label: "Structured Notes", note: "Local or AI" },
  { id: "paraphrase", label: "Paraphrase", note: "Requires Groq" },
  { id: "explain", label: "Explain", note: "Requires Groq" },
  { id: "translate", label: "Translate", note: "Requires Groq" },
];

export default function NoteXPage() {
  const { toast } = useToast();
  const [inputTab, setInputTab] = useState<"text" | "url" | "file">("text");
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [mode, setMode] = useState<NoteXMode>("summary");
  const [targetLanguage, setTargetLanguage] = useState("Spanish");
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [engine, setEngine] = useState<"groq" | "local-extractive" | null>(null);
  const [output, setOutput] = useState("");
  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);
  const [flippedIdx, setFlippedIdx] = useState<Record<number, boolean>>({});
  const [mcqs, setMcqs] = useState<McqItem[]>([]);
  const [mcqAnswers, setMcqAnswers] = useState<Record<number, string>>({});
  const [mindMap, setMindMap] = useState<MindMapData | null>(null);
  const [fileNotice, setFileNotice] = useState("");
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  function toggleVoiceTyping() {
    const speechWindow = window as unknown as {
      SpeechRecognition?: new () => {
        continuous: boolean;
        interimResults: boolean;
        lang: string;
        onresult: (e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        continuous: boolean;
        interimResults: boolean;
        lang: string;
        onresult: (e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };

    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const SpeechCtor = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!SpeechCtor) {
      toast("Voice typing is not supported in this browser.", "error");
      return;
    }

    const rec = new SpeechCtor();
    rec.continuous = true;
    rec.interimResults = false;
    rec.lang = "en-US";
    rec.onresult = (event) => {
      const latest = event.results[event.results.length - 1]?.[0]?.transcript || "";
      if (latest) setText((prev) => `${prev}${prev ? " " : ""}${latest}`);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  }

  async function handleFileSelect(file: File | undefined) {
    if (!file) return;
    setFileNotice("");
    setError("");
    const ext = file.name.split(".").pop()?.toLowerCase() || "";

    if (file.size > 20 * 1024 * 1024) {
      setError("File exceeds the 20 MB NoteX upload limit.");
      return;
    }

    if (ext === "txt" || ext === "md" || ext === "csv") {
      const content = await file.text();
      setText(content.slice(0, 40_000));
      setInputTab("text");
      toast(`Loaded ${file.name} into NoteX.`, "success");
      return;
    }

    if (ext === "pdf") {
      setFileNotice(
        "PDF uploaded. For server-side PDF-to-notes extraction, ensure poppler-utils (pdftotext) is available in tracex-be or paste extracted text directly."
      );
      return;
    }

    if (["png", "jpg", "jpeg", "webp"].includes(ext)) {
      setFileNotice(
        "Image validated. OCR requires tesseract on the backend (not yet installed in this runtime). Paste text to process locally."
      );
      return;
    }

    if (["mp3", "wav", "m4a", "ogg"].includes(ext)) {
      setFileNotice(
        "Audio file validated. Audio-to-notes transcription requires a configured speech-to-text backend service."
      );
      return;
    }

    setError("Unsupported file type. Use TXT, MD, CSV, PDF, image, or audio files.");
  }

  async function processNotes() {
    setError("");
    setOutput("");
    setFlashcards([]);
    setMcqs([]);
    setMindMap(null);
    setMcqAnswers({});
    setFlippedIdx({});
    setEngine(null);

    if (inputTab === "text" && !text.trim()) {
      setError("Enter or dictate study material before processing.");
      return;
    }
    if (inputTab === "url" && !url.trim()) {
      setError("Enter a public http/https web URL.");
      return;
    }

    setBusy(true);
    try {
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (auth.currentUser) {
        const token = await auth.currentUser.getIdToken();
        headers.Authorization = `Bearer ${token}`;
      }

      const response = await fetch("/api/notex", {
        method: "POST",
        headers,
        body: JSON.stringify({
          text: inputTab === "text" ? text : "",
          url: inputTab === "url" ? url : "",
          mode,
          targetLanguage,
        }),
      });
      const data = (await response.json()) as {
        success?: boolean;
        error?: string;
        notice?: string;
        engine?: "groq" | "local-extractive";
        content?: string;
        structured?: unknown;
      };

      if (!response.ok || !data.success) {
        setError(data.error || "NoteX could not process this input.");
        return;
      }

      if (data.notice) {
        toast(data.notice, "info");
      }

      setEngine(data.engine || "local-extractive");
      setOutput(data.content || "");
      if (mode === "flashcards" && Array.isArray(data.structured)) {
        setFlashcards(data.structured as Flashcard[]);
      }
      if (mode === "mcq" && Array.isArray(data.structured)) {
        setMcqs(data.structured as McqItem[]);
      }
      if (mode === "mindmap" && data.structured) {
        setMindMap(data.structured as MindMapData);
      }

      if (auth.currentUser) {
        void logUserActivity(auth.currentUser.uid, {
          category: "notex",
          action: `Generated ${mode}`,
          detail: data.engine === "groq" ? "Groq AI" : "Local extractive",
        });
      }
    } catch {
      setError("Network error while contacting NoteX.");
    } finally {
      setBusy(false);
    }
  }

  async function copyOutput() {
    if (!output) return;
    try {
      await navigator.clipboard.writeText(output);
      toast("Copied output to clipboard.", "success");
    } catch {
      toast("Clipboard unavailable.", "error");
    }
  }

  function downloadOutput() {
    if (!output) return;
    const blob = new Blob([output], { type: "text/markdown;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `notex-${mode}.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(link.href);
  }

  return (
    <AppShell>
      <PageHeader
        title="NoteX Bot"
        subtitle="Turn study material into summaries, mind maps, flashcards, MCQs, Q&A, and revision sheets."
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <SectionCard title="Source material" description="Paste text, dictate with voice, load a file, or extract a public web page.">
          <div className="mb-4 flex flex-wrap gap-2">
            {[
              { id: "text", label: "Text / Voice", icon: FileText },
              { id: "url", label: "Web URL", icon: Globe },
              { id: "file", label: "File / OCR / Audio", icon: ImageIcon },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setInputTab(id as "text" | "url" | "file")}
                className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium"
                style={{
                  borderColor: inputTab === id ? "var(--primary)" : "var(--border)",
                  color: inputTab === id ? "var(--primary)" : "var(--muted)",
                  background: inputTab === id
                    ? "color-mix(in srgb, var(--primary), transparent 90%)"
                    : "transparent",
                }}
              >
                <Icon size={13} /> {label}
              </button>
            ))}
          </div>

          {inputTab === "text" && (
            <>
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={9}
                placeholder="Paste lecture notes, textbook excerpts, or use voice typing..."
                className="w-full rounded-xl border p-3.5 text-xs leading-relaxed"
                style={{ background: "var(--surface-solid)", borderColor: "var(--border)", color: "var(--text)" }}
              />
              <div className="mt-2.5 flex items-center justify-between text-[11px]" style={{ color: "var(--muted)" }}>
                <span>{text.length.toLocaleString()} / 40,000 characters</span>
                <button
                  type="button"
                  onClick={toggleVoiceTyping}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium"
                  style={{
                    borderColor: listening ? "var(--danger)" : "var(--border)",
                    color: listening ? "var(--danger)" : "var(--text)",
                  }}
                >
                  {listening ? <MicOff size={13} /> : <Mic size={13} />}
                  {listening ? "Stop voice typing" : "Voice typing"}
                </button>
              </div>
            </>
          )}

          {inputTab === "url" && (
            <div>
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://example.com/article"
                className="h-11 w-full rounded-xl border px-3.5 text-xs"
                style={{ background: "var(--surface-solid)", borderColor: "var(--border)", color: "var(--text)" }}
              />
              <p className="mt-2 text-[11px]" style={{ color: "var(--muted)" }}>
                Public http/https web sources only. Private/internal network addresses are blocked for security.
              </p>
            </div>
          )}

          {inputTab === "file" && (
            <label
              className="flex min-h-[180px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed p-6 text-center hover:border-[var(--primary)]"
              style={{ borderColor: "var(--border)", background: "var(--background-soft)" }}
            >
              <div className="flex gap-2" style={{ color: "var(--muted)" }}>
                <FileText size={18} />
                <ImageIcon size={18} />
                <Music size={18} />
              </div>
              <p className="mt-3 text-xs font-semibold">Select TXT, MD, CSV, PDF, image, or audio</p>
              <p className="mt-1 text-[11px]" style={{ color: "var(--muted)" }}>
                Max 20 MB · TXT/MD/CSV load directly for local processing
              </p>
              <input
                type="file"
                accept=".txt,.md,.csv,.pdf,.png,.jpg,.jpeg,.webp,.mp3,.wav,.m4a,.ogg"
                className="hidden"
                onChange={(e) => void handleFileSelect(e.target.files?.[0])}
              />
            </label>
          )}

          {fileNotice && (
            <p className="mt-3 rounded-xl border px-3 py-2 text-[11px]" style={{ borderColor: "var(--border)", color: "var(--warning)", background: "var(--background-soft)" }}>
              {fileNotice}
            </p>
          )}

          <div className="mt-5">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>
              Output format
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {MODES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMode(item.id)}
                  className="rounded-xl border px-3 py-2 text-left transition-colors"
                  style={{
                    borderColor: mode === item.id ? "var(--primary)" : "var(--border)",
                    background: mode === item.id
                      ? "color-mix(in srgb, var(--primary), transparent 90%)"
                      : "var(--background-soft)",
                  }}
                >
                  <span className="block text-xs font-semibold">{item.label}</span>
                  <span className="block text-[10px]" style={{ color: "var(--muted)" }}>{item.note}</span>
                </button>
              ))}
            </div>
          </div>

          {mode === "translate" && (
            <div className="mt-4">
              <label className="mb-1 block text-xs font-medium" htmlFor="notex-lang">Target language</label>
              <input
                id="notex-lang"
                value={targetLanguage}
                onChange={(e) => setTargetLanguage(e.target.value)}
                className="h-10 w-full rounded-xl border px-3 text-xs"
                style={{ background: "var(--surface-solid)", borderColor: "var(--border)", color: "var(--text)" }}
              />
            </div>
          )}

          {error && <p role="alert" className="mt-3 text-xs" style={{ color: "var(--danger)" }}>{error}</p>}

          <Button onClick={() => void processNotes()} disabled={busy} className="mt-5 w-full">
            <Sparkles size={15} /> {busy ? "Processing..." : "Generate with NoteX"}
          </Button>
        </SectionCard>

        <SectionCard title="Output" description="Copy, export, or practice directly from generated study tools.">
          {engine && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[11px]" style={{ borderColor: "var(--border)", background: "var(--background-soft)" }}>
              <span style={{ color: "var(--muted)" }}>
                Engine:{" "}
                <strong style={{ color: engine === "groq" ? "var(--success)" : "var(--text)" }}>
                  {engine === "groq"
                    ? "Groq AI (configured backend)"
                    : "Local extractive mode (no AI key configured)"}
                </strong>
              </span>
              <div className="flex gap-2">
                <button type="button" onClick={() => void copyOutput()} className="inline-flex items-center gap-1 hover:underline">
                  <Copy size={12} /> Copy
                </button>
                <button type="button" onClick={downloadOutput} className="inline-flex items-center gap-1 hover:underline">
                  <Download size={12} /> Export .md
                </button>
              </div>
            </div>
          )}

          {!output ? (
            <div className="py-16 text-center">
              <Bot size={26} className="mx-auto" style={{ color: "var(--muted)" }} />
              <p className="mt-3 text-sm font-semibold">Ready to process your notes</p>
              <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                Choose a format and click Generate with NoteX.
              </p>
            </div>
          ) : flashcards.length > 0 ? (
            <div className="space-y-2.5">
              {flashcards.map((card, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setFlippedIdx((p) => ({ ...p, [i]: !p[i] }))}
                  className="w-full rounded-xl border p-4 text-left transition-colors hover:bg-[var(--surface-hover)]"
                  style={{ borderColor: "var(--border)", background: "var(--background-soft)" }}
                >
                  <p className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: "var(--primary)" }}>
                    {flippedIdx[i] ? "Answer" : `Flashcard ${i + 1} · Click to reveal`}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed">
                    {flippedIdx[i] ? card.a : card.q}
                  </p>
                </button>
              ))}
            </div>
          ) : mcqs.length > 0 ? (
            <div className="space-y-4">
              {mcqs.map((q, i) => {
                const picked = mcqAnswers[i];
                return (
                  <div key={i} className="rounded-xl border p-4" style={{ borderColor: "var(--border)", background: "var(--background-soft)" }}>
                    <p className="text-xs font-semibold">{i + 1}. {q.question}</p>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {q.options.map((opt) => {
                        const isPicked = picked === opt;
                        const isCorrect = opt === q.answer;
                        const borderColor = picked
                          ? isCorrect
                            ? "var(--success)"
                            : isPicked
                              ? "var(--danger)"
                              : "var(--border)"
                          : "var(--border)";
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setMcqAnswers((prev) => ({ ...prev, [i]: opt }))}
                            className="rounded-lg border px-3 py-2 text-left text-xs"
                            style={{ borderColor }}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : mindMap ? (
            <div className="space-y-3">
              <div className="rounded-xl border px-4 py-3 text-center text-sm font-semibold" style={{ borderColor: "var(--primary)", color: "var(--primary)", background: "color-mix(in srgb, var(--primary), transparent 92%)" }}>
                {mindMap.root}
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {mindMap.branches.map((branch, i) => (
                  <div key={i} className="rounded-xl border p-3" style={{ borderColor: "var(--border)", background: "var(--background-soft)" }}>
                    <p className="text-xs font-semibold">{branch.label}</p>
                    <p className="mt-1 text-[11px] leading-relaxed" style={{ color: "var(--muted)" }}>{branch.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <pre
              className="max-h-[480px] overflow-auto whitespace-pre-wrap rounded-xl border p-4 font-sans text-xs leading-relaxed"
              style={{ borderColor: "var(--border)", background: "var(--background-soft)" }}
            >
              {output}
            </pre>
          )}
        </SectionCard>
      </div>
    </AppShell>
  );
}
