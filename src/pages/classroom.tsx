import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, CSSProperties, DragEvent } from "react";
import AppShell from "@/components/AppShell";
import EngineeringSimulation from "@/components/classroom/EngineeringSimulation";
import RLCResonanceSimulation from "@/components/classroom/RLCResonanceSimulation";
import DiodeClamperSimulation from "@/components/classroom/DiodeClamperSimulation";
import VisualSceneRenderer from "@/visual-engine/renderers/VisualSceneRenderer";
import {
  ArrowLeft, ArrowRight, BookOpen, BrainCircuit, CheckCircle2, CircleHelp,
  FileText, GraduationCap, Loader2, Maximize2, Minimize2, Mic, Monitor,
  Pause, Play, RefreshCw, Send, Settings2, Sparkles, Upload, Volume2,
  VolumeX, Wifi, WifiOff, X, Share2
} from "lucide-react";
import {
  checkChromeAIAvailability, createLessonPlan, createWaveformDoubtSteps, evaluateLocalAnswer, extractMaterial, CLASSROOM_LIMITS,
  listLocalModels, runClassroomAgent
} from "@/lib/classroom";
import type { ExtractedMaterial, LessonPlan, LessonStep, SimulationSpec } from "@/lib/classroom";
import { createLessonPdf } from "@/lib/classroomPdf";

type VoiceRecognition = {
  lang: string;
  interimResults: boolean;
  onresult: ((event: any) => void) | null;
  onerror: ((event: any) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type SpeechRecognitionWindow = Window & {
  SpeechRecognition?: new () => VoiceRecognition;
  webkitSpeechRecognition?: new () => VoiceRecognition;
};

const WRITING_STYLES = [
  { id: "natural", name: "Natural handwriting", family: '"Segoe Print", "Bradley Hand", cursive' },
  { id: "neat", name: "Neat classroom notes", family: '"Comic Sans MS", "Segoe Print", cursive' },
  { id: "teacher", name: "Teacher board", family: '"Bradley Hand", "Segoe Print", cursive' },
  { id: "digital", name: "Clean digital", family: 'Inter, ui-sans-serif, system-ui, sans-serif' }
];

function Diagram({ nodes }: { nodes: string[] }) {
  const labels = nodes.slice(0, 5);
  if (labels.length < 2) return null;
  const boxHeight = 42;
  const gap = 28;
  const height = labels.length * boxHeight + (labels.length - 1) * gap + 10;
  return (
    <svg viewBox={"0 0 620 " + height} role="img" aria-label="Concept flow diagram" className="mx-auto w-full max-w-2xl">
      {labels.map((label, index) => {
        const y = index * (boxHeight + gap) + 5;
        return <g key={index}>
          {index > 0 && <path d={"M310 " + (y - gap) + " V" + (y - 7) + " M304 " + (y - 13) + " L310 " + (y - 6) + " L316 " + (y - 13)} fill="none" stroke="#64748b" strokeWidth="2" strokeLinecap="round"/>}
          <rect x="80" y={y} width="460" height={boxHeight} rx="12" fill="#eff6ff" stroke="#93c5fd" strokeWidth="1.5"/>
          <text x="310" y={y + 26} fill="#1e3a8a" fontSize="16" textAnchor="middle">{label.length > 52 ? label.slice(0, 49) + "…" : label}</text>
        </g>;
      })}
    </svg>
  );
}


function WaveformDiagram({ waveform }: { waveform: NonNullable<LessonStep["waveform"]> }) {
  const { sequence, levels, samplesPerBit, label, convention } = waveform;
  const left = 42, right = 18, bitWidth = 48;
  const halfWidth = bitWidth / samplesPerBit;
  const width = left + right + sequence.length * bitWidth;
  const height = 188;
  const y = (level: number) => level === 1 ? 45 : level === 0 ? 92 : 139;
  const path = levels.reduce((d, level, index) => {
    const x0 = left + index * halfWidth;
    const x1 = x0 + halfWidth;
    return index === 0 ? "M " + x0 + " " + y(level) + " H " + x1 : d + " V " + y(level) + " H " + x1;
  }, "");
  const pathLength = levels.length * halfWidth * 1.5;
  return (
    <div className="my-6 rounded-xl border border-blue-200 bg-white p-3 sm:p-5">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <strong className="text-sm text-slate-800">{label} waveform</strong>
        <span className="text-xs text-slate-500">Input: {sequence.join(" ")}</span>
      </div>
      <svg viewBox={"0 0 " + width + " " + height} role="img" aria-label={label + " waveform for bits " + sequence.join("")} className="w-full overflow-visible">
        {[45,92,139].map((yy,index)=><g key={yy}>
          <line x1={left} y1={yy} x2={width-right} y2={yy} stroke="#cbd5e1" strokeDasharray="4 4"/>
          <text x={left-8} y={yy+4} fontSize="11" fill="#475569" textAnchor="end">{["+V","0","−V"][index]}</text>
        </g>)}
        {sequence.map((bit,index)=><g key={index}>
          <rect x={left+index*bitWidth} y="15" width={bitWidth} height="143" fill={index%2===0?"#eff6ff":"#f8fafc"}/>
          <line x1={left+index*bitWidth} y1="15" x2={left+index*bitWidth} y2="158" stroke="#cbd5e1" strokeDasharray="3 4"/>
          <text x={left+index*bitWidth+bitWidth/2} y="11" fontSize="10" fill="#1e3a8a" textAnchor="middle">{bit}</text>
        </g>)}
        <line x1={width-right} y1="15" x2={width-right} y2="158" stroke="#cbd5e1" strokeDasharray="3 4"/>
        <path d={path} fill="none" stroke="#2563eb" strokeWidth="3.2" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={pathLength} strokeDashoffset={pathLength}>
          <animate attributeName="stroke-dashoffset" from={pathLength} to="0" dur="2.4s" fill="freeze"/>
        </path>
        <text x={left} y="178" fontSize="10" fill="#64748b">Time →</text>
      </svg>
      <p className="mt-2 text-xs leading-5 text-slate-600">{convention}</p>
    </div>
  );
}

function StepBoard({ step, styleId, pageImages = [], onSimulationCommit }: { step: LessonStep; styleId: string; pageImages?: NonNullable<ExtractedMaterial["pageImages"]>; onSimulationCommit?: (spec: SimulationSpec) => void }) {
  const style = WRITING_STYLES.find((item) => item.id === styleId) || WRITING_STYLES[0];
  const sourcePages = (step.sourcePages || []).map((page) => pageImages.find((image) => image.page === page)).filter((image): image is NonNullable<typeof image> => Boolean(image)).slice(0, 4);
  return (
    <div className="classroom-board min-h-[520px] rounded-2xl border border-slate-200 bg-[#fffefa] p-6 text-slate-900 shadow-xl sm:p-10">
      <div className="mb-7 flex items-center justify-between gap-3 border-b border-blue-100 pb-4">
        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-blue-700">TraceX lesson board</span>
        <span className="text-xs font-medium text-slate-400">TEACHING NOTES</span>
      </div>
      <div style={{ fontFamily: style.family } as CSSProperties}>
        <h2 className="classroom-write mb-6 text-3xl font-bold leading-tight text-blue-950 sm:text-4xl">{step.title}</h2>
        <p className="classroom-write whitespace-pre-wrap text-lg leading-9 text-slate-800">{step.explanation}</p>
        {sourcePages.length > 0 && <div className="my-6 rounded-xl border border-slate-200 bg-white p-4">
          <div className="mb-3 text-xs font-bold uppercase tracking-widest text-slate-500">Original lecture reference</div>
          <div className="grid gap-3 sm:grid-cols-2">
            {sourcePages.map((image) => <figure key={image.page} className="min-w-0">
              <img src={image.dataUrl} alt={"Original lecture PDF page " + image.page} loading="lazy" className="h-auto max-h-[520px] w-full rounded-lg border border-slate-200 object-contain"/>
              <figcaption className="mt-1 text-center text-xs text-slate-500">Source PDF · page {image.page}</figcaption>
            </figure>)}
          </div>
        </div>}
        {step.boardPoints.length > 0 && <div className="my-7 space-y-3">
          {step.boardPoints.map((point, index) => <div className="classroom-write flex gap-3 text-lg leading-8" key={index}><span className="font-bold text-blue-700">✦</span><span>{point}</span></div>)}
        </div>}
        {step.waveform && <WaveformDiagram waveform={step.waveform}/>}
      {/clamper/i.test(step.title) && !/roadmap|biased|zener|limiter|peak detector|voltage doubler|voltage multiplier/i.test(step.title) && <DiodeClamperSimulation key={step.title} title={step.title}/>}
        {step.equation && <div className="my-7 rounded-xl border border-blue-200 bg-blue-50/70 px-5 py-6 text-center">
          <div className="mb-2 text-xs font-bold uppercase tracking-widest text-blue-700">Key equation</div>
          <div className="break-words font-mono text-xl font-semibold text-blue-950 sm:text-2xl">{step.equation}</div>
        </div>}
      </div>
      {step.simulation && (step.simulation.kind === "rlc-series-resonance"
        ? <RLCResonanceSimulation spec={step.simulation} onCommit={onSimulationCommit}/>
        : <EngineeringSimulation spec={step.simulation} onCommit={onSimulationCommit}/>)}
      {step.diagramNodes && step.diagramNodes.length > 1 && <div className="my-7 rounded-xl border border-slate-200 bg-white p-4">
        <div className="mb-4 text-center text-xs font-bold uppercase tracking-widest text-slate-500">Concept diagram</div>
        <Diagram nodes={step.diagramNodes}/>
      </div>}
      {step.visualScene && <VisualSceneRenderer scene={step.visualScene}/>}
      {step.example && <div className="my-7 rounded-xl border-l-4 border-amber-400 bg-amber-50 p-5">
        <div className="mb-2 text-xs font-bold uppercase tracking-widest text-amber-800">Example</div>
        <p className="whitespace-pre-wrap leading-7 text-slate-800">{step.example}</p>
      </div>}
    </div>
  );
}

export default function ClassroomPage() {
  const [material, setMaterial] = useState<ExtractedMaterial | null>(null);
  const [plan, setPlan] = useState<LessonPlan | null>(null);
  const [draftRestored, setDraftRestored] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [model, setModel] = useState("qwen2.5:3b");
  const [provider, setProvider] = useState<"ollama" | "chrome-ai">("ollama");
  const [chromeAIStatus, setChromeAIStatus] = useState("unknown");
  const [deviceProfile, setDeviceProfile] = useState<{ ram?: number; cores?: number; gpu: string; browser: string }>({
    gpu: "Checking…",
    browser: "Checking…",
  });
  const [recommendation, setRecommendation] = useState<"ollama" | "chrome-ai" | "none" | "checking">("checking");
  const [advisorDetails, setAdvisorDetails] = useState("Checking local AI options on this device…");
  const [models, setModels] = useState<string[]>([]);
  const [connection, setConnection] = useState<"unknown" | "connected" | "offline">("unknown");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [writingStyle, setWritingStyle] = useState("natural");
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [voiceRate, setVoiceRate] = useState(0.95);
  const [voiceName, setVoiceName] = useState("");
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [boardOpen, setBoardOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [pendingSimulation, setPendingSimulation] = useState<SimulationSpec | null>(null);
  const [answer, setAnswer] = useState("");
  const [studentAnswer, setStudentAnswer] = useState("");
  const [feedback, setFeedback] = useState("");
  const [recognizing, setRecognizing] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [sharingPdf, setSharingPdf] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<VoiceRecognition | null>(null);
  const currentStep = plan?.steps[stepIndex] || null;
  const progress = plan ? Math.round(((stepIndex + 1) / plan.steps.length) * 100) : 0;

  // Persist the active lesson locally only. Uploaded material and generated notes never leave this browser for draft storage.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("tracex-classroom-draft-v2");
      if (raw) {
        const saved = JSON.parse(raw) as { material?: ExtractedMaterial; plan?: LessonPlan; stepIndex?: number };
        if (saved.material && saved.plan && Array.isArray(saved.plan.steps) && saved.plan.steps.length > 0) {
          setMaterial(saved.material);
          setPlan(saved.plan);
          setStepIndex(Math.max(0, Math.min(Number(saved.stepIndex) || 0, saved.plan.steps.length - 1)));
          setStatus("Restored your previous lesson from this browser.");
        }
      }
    } catch {
      window.localStorage.removeItem("tracex-classroom-draft-v2");
    } finally {
      setDraftRestored(true);
    }
  }, []);

  useEffect(() => {
    if (!draftRestored) return;
    try {
      if (material && plan) {
        window.localStorage.setItem("tracex-classroom-draft-v2", JSON.stringify({ material: material ? { ...material, pageImages: undefined } : null, plan, stepIndex, savedAt: Date.now() }));
      } else {
        window.localStorage.removeItem("tracex-classroom-draft-v2");
      }
    } catch {
      setStatus("This browser could not save the lesson locally. Export or keep this tab open to avoid losing changes.");
    }
  }, [draftRestored, material, plan, stepIndex]);

  function placePendingSimulation(spec: SimulationSpec, placement: "current" | "next") {
    if (!plan) return;
    if (placement === "current") {
      setPlan((existing) => existing ? {
        ...existing,
        steps: existing.steps.map((step, index) => index === stepIndex ? { ...step, simulation: spec } : step),
      } : existing);
    } else {
      const insertAt = Math.min(stepIndex + 1, plan.steps.length);
      const simulationStep: LessonStep = {
        title: spec.title,
        explanation: spec.kind === "rc-charging"
          ? "Change resistance, capacitance and input voltage to observe the capacitor charging response. The calculations are performed deterministically in the browser."
          : spec.kind === "rlc-series-resonance"
            ? "Change resistance, inductance, capacitance and input voltage to observe series RLC resonance. The calculations are performed deterministically in the browser."
            : "Change resistance, capacitance, input voltage and frequency to observe the RC low-pass filter response. The calculations are performed deterministically in the browser.",
        boardPoints: ["Adjust the controls to change the circuit parameters.", "The time constant and cutoff frequency update automatically."],
        simulation: spec,
      };
      setPlan((existing) => {
        if (!existing) return existing;
        const steps = [...existing.steps];
        steps.splice(insertAt, 0, simulationStep);
        return { ...existing, steps };
      });
      setStepIndex(insertAt);
    }
    setPendingSimulation(null);
  }

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const updateVoices = () => setVoices(window.speechSynthesis.getVoices());
    updateVoices();
    window.speechSynthesis.onvoiceschanged = updateVoices;
    return () => {
      window.speechSynthesis.cancel();
      window.speechSynthesis.onvoiceschanged = null;
      recognitionRef.current?.stop();
    };
  }, []);

  // Smart AI Advisor: estimates device capabilities locally and checks both supported providers.
  // Hardware details stay in this browser; no fingerprint is uploaded to TraceX.
  useEffect(() => {
    let cancelled = false;

    function inspectBrowser() {
      const nav = navigator as Navigator & { deviceMemory?: number; userAgentData?: { brands?: { brand: string; version: string }[] } };
      const ua = navigator.userAgent;
      const brands = nav.userAgentData?.brands?.map((item) => item.brand) || [];
      const browser = brands.some((brand) => /Microsoft Edge/i.test(brand)) || /Edg\//.test(ua)
        ? "Microsoft Edge"
        : brands.some((brand) => /Google Chrome|Chromium/i.test(brand)) || /Chrome\//.test(ua)
          ? "Google Chrome"
          : /Firefox\//.test(ua)
            ? "Firefox"
            : /Safari\//.test(ua) && !/Chrome\//.test(ua)
              ? "Safari"
              : "Unknown browser";

      let gpu = "Not exposed by browser";
      try {
        const canvas = document.createElement("canvas");
        const gl = (canvas.getContext("webgl") || canvas.getContext("experimental-webgl")) as WebGLRenderingContext | null;
        const debug = gl?.getExtension("WEBGL_debug_renderer_info");
        if (gl && debug) {
          gpu = String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)).slice(0, 100);
        }
      } catch {
        // GPU details are optional and may be restricted by browser privacy settings.
      }

      setDeviceProfile({
        ram: typeof nav.deviceMemory === "number" ? nav.deviceMemory : undefined,
        cores: typeof navigator.hardwareConcurrency === "number" ? navigator.hardwareConcurrency : undefined,
        gpu,
        browser,
      });
    }

    async function inspectProviders() {
      inspectBrowser();
      const [ollamaResult, chromeResult] = await Promise.allSettled([
        listLocalModels(),
        checkChromeAIAvailability(),
      ]);
      if (cancelled) return;

      const ollamaModels = ollamaResult.status === "fulfilled" ? ollamaResult.value : [];
      const ollamaReachable = ollamaResult.status === "fulfilled";
      const chromeAvailability = chromeResult.status === "fulfilled" ? chromeResult.value : "unsupported";
      const chromeReady = chromeAvailability === "available" || chromeAvailability === "downloadable";

      setModels(ollamaModels);
      setConnection(ollamaReachable ? "connected" : "offline");
      setChromeAIStatus(chromeAvailability);

      if (ollamaModels.length > 0) {
        if (!ollamaModels.includes(model)) {
          setModel(ollamaModels.includes("qwen2.5:3b") ? "qwen2.5:3b" : ollamaModels[0]);
        }
        setRecommendation("ollama");
        setAdvisorDetails("Ollama is running and has installed models. TraceX recommends using an installed local model; choose your preferred model below.");
        setStatus("Connected to Ollama. " + ollamaModels.length + " local model(s) found.");
      } else if (chromeReady) {
        setRecommendation("chrome-ai");
        setAdvisorDetails(chromeAvailability === "available"
          ? "Ollama has no installed model available, but Chrome on-device AI is ready on this browser."
          : "Ollama has no installed model available. Chrome on-device AI can be downloaded here; its first use may require a model download.");
        setStatus(ollamaReachable
          ? "Ollama is running, but no models are installed. Chrome on-device AI is available as an alternative."
          : "Ollama was not detected. Chrome on-device AI is available as an alternative.");
      } else {
        setRecommendation("none");
        setAdvisorDetails("No local provider is ready. Start Ollama with an installed model, or use a supported Chrome version with on-device AI enabled. TraceX will not send your uploaded material to a paid cloud API.");
        setStatus(ollamaReachable
          ? "Ollama is running, but no models are installed. Run: ollama pull qwen2.5:3b"
          : "Ollama is not reachable from this browser. Check that it is running and that OLLAMA_ORIGINS allows the TraceX website.");
      }
    }

    void inspectProviders();
    return () => { cancelled = true; };
  }, []);

  const selectedVoice = useMemo(
    () => voices.find((voice) => voice.name === voiceName) || voices.find((voice) => voice.lang.toLowerCase().startsWith("en")) || voices[0],
    [voices, voiceName]
  );

  async function testChromeAI() {
    setBusy(true);
    const result = await checkChromeAIAvailability().catch(() => "unsupported");
    setChromeAIStatus(result);
    setStatus(result === "available" ? "Chrome on-device AI is ready." : result === "downloadable" ? "Chrome on-device AI can be downloaded on this device. Choose it and create a lesson to start the download." : result === "downloading" ? "Chrome on-device AI is currently downloading." : "Chrome on-device AI is not supported or is unavailable on this device.");
    setBusy(false);
  }

  async function connectLocalAI() {
    setBusy(true);
    setStatus("Checking the local Ollama service…");
    try {
      const found = await listLocalModels();
      setModels(found);
      setConnection("connected");
      if (found.length && !found.includes(model)) setModel(found[0]);
      setStatus(found.length ? "Connected to Ollama. " + found.length + " local model(s) found." : "Ollama is running, but no models are installed. Run: ollama pull qwen2.5:3b");
    } catch (error) {
      setConnection("offline");
      setStatus("Cannot reach Ollama on this device. Start Ollama and allow this TraceX origin in OLLAMA_ORIGINS. " + (error instanceof Error ? error.message : ""));
    } finally { setBusy(false); }
  }

  async function loadSelectedFiles(fileList?: FileList | File[]) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setBusy(true);
    setUploadProgress(2);
    setStatus("Checking " + files.length + " selected file(s)…");
    setPlan(null);
    setAnswer("");
    setFeedback("");
    try {
      if (files.length > CLASSROOM_LIMITS.totalFiles) throw new Error("Select up to " + CLASSROOM_LIMITS.totalFiles + " files at once.");
      const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
      if (totalBytes > CLASSROOM_LIMITS.totalBytes) throw new Error("Combined files exceed the 1 GB total selection limit.");
      const extracted: ExtractedMaterial[] = [];
      for (const file of files) {
        const fileIndex = extracted.length;
        const start = Math.round((fileIndex / files.length) * 90);
        const span = 90 / files.length;
        setUploadProgress(Math.max(5, start + 5));
        setStatus("Processing " + file.name + " (" + (fileIndex + 1) + "/" + files.length + ")…");
        extracted.push(await extractMaterial(file, (percent) => setUploadProgress(Math.min(98, Math.round(start + (percent / 100) * span)))));
        setUploadProgress(Math.min(98, Math.round(start + span)));
      }
      const combined = extracted.map((item) => "SOURCE: " + item.name + " [" + item.kind + "]\\n\\n" + item.text).join("\\n\\n--- NEXT SOURCE ---\\n\\n").slice(0, CLASSROOM_LIMITS.extractedCharacters);
      if (!combined.trim()) throw new Error("No readable content was extracted.");
      setMaterial({ name: files.length === 1 ? files[0].name : files.length + " source files", kind: files.length === 1 ? extracted[0].kind : "Combined material", text: combined, pagesOrSlides: extracted.reduce((sum, item) => sum + item.pagesOrSlides, 0), pageImages: files.length === 1 ? extracted[0].pageImages : undefined });
      setUploadProgress(100);
      setStatus("Processed " + files.length + " file(s). Combined source: " + combined.length.toLocaleString() + " characters. Original files stay on this device.");
    } catch (error) {
      setMaterial(null);
      setStatus(error instanceof Error ? error.message : "Could not read the selected files.");
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = "";
      window.setTimeout(() => setUploadProgress(null), 1800);
    }
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    void loadSelectedFiles(event.dataTransfer.files);
  }

  async function generateLesson() {
    if (!material) return;
    setBusy(true);
    setStatus(provider === "ollama" ? "Asking local Ollama to prepare the lesson…" : "Asking Chrome on-device AI to prepare the lesson…");
    setFeedback("");
    try {
      const newPlan = await createLessonPlan(model, material, provider);
      setPlan(newPlan);
      setStepIndex(0);
      setBoardOpen(true);
      setStatus(newPlan.source === "local-template" ? "Prepared an 11-step diode-circuits lesson from the source-matched curriculum and linked original PDF pages." : provider === "ollama" ? "Lesson prepared by local Ollama using the extracted upload." : "Lesson prepared by Chrome on-device AI.");
      if (provider === "ollama") setConnection("connected");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Lesson generation failed. Check the selected on-device AI provider.");
    } finally { setBusy(false); }
  }

  function speakStep(index: number) {
    if (!plan || !voiceEnabled || !("speechSynthesis" in window)) return;
    const step = plan.steps[index];
    if (!step) return;
    window.speechSynthesis.cancel();
    const text = [step.title, step.explanation, step.boardPoints.join(". "), step.equation ? "The key equation is " + step.equation : "", step.example ? "For example. " + step.example : ""].filter(Boolean).join(". ");
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = voiceRate;
    if (selectedVoice) utterance.voice = selectedVoice;
    utterance.onend = () => {
      if (autoAdvance && index < plan.steps.length - 1) {
        const next = index + 1;
        setStepIndex(next);
        window.setTimeout(() => speakStep(next), 450);
      }
    };
    window.speechSynthesis.speak(utterance);
  }

  function stopVoice() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
  }

  async function askTeacher() {
    if (!material || !currentStep || !question.trim() || !plan) return;
    setBusy(true);
    setAnswer("");
    setPendingSimulation(null);
    const asked = question.trim();
    try {
      // Keep the existing deterministic line-coding renderer; do not ask the model to guess waveforms.
      const doubtNumber = plan.steps.filter((step) => step.title.startsWith("Doubt ")).length + 1;
      const waveformSteps = createWaveformDoubtSteps(material, asked, doubtNumber);
      const explicitlyEditingSlide = /\b(current|existing|this) slide\b|\b(edit|update|modify|replace)\b/i.test(asked);
      if (waveformSteps && !explicitlyEditingSlide) {
        const insertAt = stepIndex + 1;
        setPlan((existing) => {
          if (!existing) return existing;
          const steps = [...existing.steps];
          steps.splice(insertAt, 0, ...waveformSteps);
          return { ...existing, steps };
        });
        setStepIndex(insertAt);
        setAnswer("Added the waveform explanation and deterministic diagrams as new lesson slides.");
        setQuestion("");
        return;
      }

      const action = await runClassroomAgent(model, material, plan, stepIndex, asked, provider);
      setAnswer(action.reply);

      if (action.intent === "append_slide") {
        const step = action.step as Partial<LessonStep>;
        const nextStep: LessonStep = {
          title: step.title || "New explanation",
          explanation: step.explanation || action.reply,
          boardPoints: step.boardPoints || [],
          equation: step.equation,
          diagramNodes: step.diagramNodes,
          example: step.example,
          checkQuestion: step.checkQuestion,
          simulation: step.simulation,
          visualScene: step.visualScene,
        };
        const insertAt = Math.min(stepIndex + 1, plan.steps.length);
        setPlan((existing) => {
          if (!existing) return existing;
          const steps = [...existing.steps];
          steps.splice(insertAt, 0, nextStep);
          return { ...existing, steps };
        });
        setStepIndex(insertAt);
        setAnswer(action.reply || "Created a new lesson slide.");
      } else if (action.intent === "edit_slide") {
        const target = action.targetSlideTitle?.toLowerCase();
        const targetIndex = !target || target === "current" || target === "this slide"
          ? stepIndex
          : plan.steps.findIndex((step) => step.title.toLowerCase() === target || step.title.toLowerCase().includes(target));
        if (targetIndex < 0) {
          setAnswer("I couldn't find the slide named \"" + action.targetSlideTitle + "\". No slide was changed. Please use its exact title or select it first.");
        } else {
          const patch = action.step as Partial<LessonStep>;
          setPlan((existing) => {
            if (!existing) return existing;
            return {
              ...existing,
              steps: existing.steps.map((step, index) => index === targetIndex
                ? { ...step, ...patch, simulation: patch.simulation || step.simulation, waveform: patch.waveform || step.waveform }
                : step),
            };
          });
          setStepIndex(targetIndex);
          setAnswer("Updated \"" + plan.steps[targetIndex].title + "\". Other slides were left unchanged.");
        }
      } else if (action.intent === "delete_slide") {
        const target = action.targetSlideTitle?.toLowerCase();
        const targetIndex = !target || target === "current" || target === "this slide"
          ? stepIndex
          : plan.steps.findIndex((step) => step.title.toLowerCase() === target || step.title.toLowerCase().includes(target));
        if (targetIndex < 0) {
          setAnswer("I couldn't identify the slide to delete. Nothing was removed.");
        } else if (plan.steps.length <= 1) {
          setAnswer("The lesson must keep at least one slide. Nothing was removed.");
        } else {
          setPlan((existing) => existing ? { ...existing, steps: existing.steps.filter((_, index) => index !== targetIndex) } : existing);
          setStepIndex(Math.max(0, Math.min(targetIndex, plan.steps.length - 2)));
          setAnswer("Removed the requested slide. All other slides were preserved.");
        }
      } else if (action.intent === "add_simulation") {
        const spec = action.simulation;
        if (action.placement === "ask") {
          setPendingSimulation(spec);
          setAnswer(action.reply || "Where should I place this simulation?");
        } else {
          const placement = action.placement === "current" ? "current" : "next";
          placePendingSimulation(spec, placement);
          if (placement === "current") setAnswer("Added the interactive simulation to the current slide.");
          else setAnswer("Created a new slide with the interactive simulation.");
        }
      } else if (action.intent === "modify_simulation") {
        const target = action.targetSlideTitle?.toLowerCase();
        const targetIndex = !target || target === "current" || target === "this slide"
          ? stepIndex
          : plan.steps.findIndex((step) => step.title.toLowerCase() === target || step.title.toLowerCase().includes(target));
        if (targetIndex < 0 || !plan.steps[targetIndex]?.simulation) {
          setAnswer("I couldn't find an interactive simulation on that slide, so nothing was changed. Ask me to create one first.");
        } else {
          setPlan((existing) => existing ? {
            ...existing,
            steps: existing.steps.map((step, index) => index === targetIndex ? { ...step, simulation: action.simulation } : step),
          } : existing);
          setStepIndex(targetIndex);
          setAnswer("Updated the simulation parameters. The outputs will recalculate in the browser.");
        }
      }
      setQuestion("");
    } catch (error) {
      setAnswer("Local AI is unavailable or returned an invalid action: " + (error instanceof Error ? error.message : "connection failed"));
    } finally {
      setBusy(false);
    }
  }
  async function checkStudentAnswer() {
    if (!material || !currentStep || !studentAnswer.trim()) return;
    const prompt = currentStep.checkQuestion || "Explain the main idea in this lesson step.";
    setBusy(true);
    setFeedback("");
    try { setFeedback(await evaluateLocalAnswer(model, material, currentStep, prompt, studentAnswer.trim(), provider)); }
    catch (error) { setFeedback("Could not evaluate the answer locally: " + (error instanceof Error ? error.message : "connection failed")); }
    finally { setBusy(false); }
  }

  function startVoiceInput() {
    const speechWindow = window as SpeechRecognitionWindow;
    const Recognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!Recognition) { setStatus("Speech recognition is not supported in this browser. Type your doubt instead."); return; }
    const recognition = new Recognition();
    recognition.lang = selectedVoice?.lang || "en-IN";
    recognition.interimResults = false;
    recognition.onresult = (event) => setQuestion(event.results?.[0]?.[0]?.transcript || "");
    recognition.onerror = () => setStatus("Speech input stopped. Type your doubt or try again.");
    recognition.onend = () => setRecognizing(false);
    recognitionRef.current = recognition;
    setRecognizing(true);
    recognition.start();
  }

  async function shareLessonPdf() {
    if (!plan || sharingPdf) return;
    setSharingPdf(true);
    setStatus("Preparing your complete lesson PDF…");
    try {
      const blob = await createLessonPdf(plan, material);
      const safeTitle = Array.from(plan.title).map((character) => { const code = character.charCodeAt(0); return ["<", ">", ":", String.fromCharCode(34), "/", "|", "?", "*"].includes(character) || code === 92 || code < 32 ? "-" : character; }).join("").split(" ").filter(Boolean).join(" ").slice(0, 80) || "TraceX lesson";
      const fileName = safeTitle + ".pdf";
      const file = new File([blob], fileName, { type: "application/pdf" });
      const shareNav = navigator as Navigator & {
        canShare?: (data: { files: File[] }) => boolean;
        share?: (data: { files: File[]; title: string; text: string }) => Promise<void>;
      };

      if (shareNav.share && shareNav.canShare?.({ files: [file] })) {
        try {
          await shareNav.share({
            files: [file],
            title: plan.title,
            text: "TraceX Classroom lesson PDF - " + plan.subject,
          });
          setStatus("Lesson PDF shared successfully.");
        } catch (shareError) {
          if (shareError instanceof DOMException && shareError.name === "AbortError") {
            setStatus("Sharing was cancelled. Your lesson is unchanged.");
            return;
          }
          // Some browsers expose the share method but reject file sharing at runtime.
          const url = URL.createObjectURL(blob);
          const anchor = document.createElement("a");
          anchor.href = url;
          anchor.download = fileName;
          document.body.appendChild(anchor);
          anchor.click();
          anchor.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
          setStatus("This browser could not share the PDF directly, so it was downloaded. Attach that PDF in this chat.");
        }
      } else {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = fileName;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
        setStatus("Lesson PDF downloaded. Attach the downloaded file in this chat to share it with me.");
      }
    } catch (error) {
      setStatus("Could not create the lesson PDF. " + (error instanceof Error ? error.message : "Please try again."));
    } finally {
      setSharingPdf(false);
    }
  }

  function nextStep() {
    if (!plan) return;
    stopVoice();
    setStepIndex((index) => Math.min(plan.steps.length - 1, index + 1));
  }

  function previousStep() {
    stopVoice();
    setStepIndex((index) => Math.max(0, index - 1));
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-7 pb-12">
        <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-blue-600"><GraduationCap size={18}/> TRACE X LEARNING STUDIO</div>
            <h1 className="text-3xl font-black tracking-tight sm:text-4xl">Classroom</h1>
            <p className="mt-2 max-w-2xl text-sm opacity-70">A local-first AI teacher that turns your study material into narrated lessons and an interactive board.</p>
          </div>
          <div className={"flex items-center gap-2 self-start rounded-full border px-3 py-2 text-xs font-semibold " + (connection === "connected" ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600" : "border-amber-500/30 bg-amber-500/10 text-amber-600")}>
            {connection === "connected" ? <Wifi size={14}/> : <WifiOff size={14}/>}
            {provider === "ollama" ? (connection === "connected" ? "Ollama connected" : "Ollama not connected") : (chromeAIStatus === "available" || chromeAIStatus === "downloadable" ? "Chrome AI available" : "Chrome AI not checked") }
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-[1.1fr_.9fr]">
          <section className="space-y-5 rounded-3xl border p-5 sm:p-7" style={{ background: "var(--surface)", borderColor: "var(--border)" }}>
            <div className="flex items-center gap-3">
              <div className="rounded-2xl bg-blue-500/10 p-3 text-blue-600"><BookOpen size={23}/></div>
              <div><h2 className="text-lg font-bold">1. Upload learning material</h2><p className="text-xs opacity-60">PDF 30 MB · Office 25 MB · Text/transcripts 10 MB · Video/audio 500 MB</p></div>
            </div>
            <div onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={onDrop} onClick={() => fileInput.current?.click()} className={"cursor-pointer rounded-2xl border-2 border-dashed p-8 text-center transition " + (dragging ? "border-blue-500 bg-blue-500/10" : "border-slate-400/40 hover:border-blue-500/70 hover:bg-blue-500/5")}>
              <Upload className="mx-auto mb-3 text-blue-500" size={30}/>
              <p className="font-semibold">{material ? "Replace uploaded material" : "Drop your material here"}</p>
              <p className="mt-1 text-xs opacity-60">or browse files from your device</p>
              <input ref={fileInput} type="file" accept=".pdf,.pptx,.docx,.txt,.md,.csv,.srt,.vtt,.mp4,.mov,.m4v,.webm,.mp3,.wav,.m4a" multiple className="hidden" onClick={(event) => event.stopPropagation()} onChange={(event: ChangeEvent<HTMLInputElement>) => void loadSelectedFiles(event.target.files || undefined)}/>
            </div>
            {uploadProgress !== null && <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-3" role="status" aria-live="polite">
              <div className="mb-2 flex items-center justify-between text-xs font-medium"><span>{busy ? "Reading your material…" : "Upload complete"}</span><span className="tabular-nums">{uploadProgress}%</span></div>
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-500/15"><div className="h-full rounded-full bg-blue-500 transition-[width] duration-300" style={{ width: uploadProgress + "%" }}/></div>
            </div>}
            {status && <p role="status" aria-live="polite" className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-3 text-xs leading-5">{status}</p>}
            {material && <div className="rounded-2xl border p-4" style={{ borderColor: "var(--border)" }}>
              <div className="flex items-start gap-3">
                <FileText className="mt-1 shrink-0 text-blue-500" size={20}/>
                <div className="min-w-0 flex-1"><p className="break-all text-sm font-bold">{material.name}</p><p className="mt-1 text-xs opacity-60">{material.kind} · {material.pagesOrSlides} page(s)/slide(s) · {material.text.length.toLocaleString()} characters</p></div>
                <button onClick={() => { setMaterial(null); setPlan(null); stopVoice(); }} className="rounded-lg p-2 opacity-60 hover:bg-red-500/10 hover:text-red-500" aria-label="Remove material"><X size={16}/></button>
              </div>
              <details className="mt-3"><summary className="cursor-pointer text-xs font-semibold text-blue-600">Preview extracted text</summary><pre className="mt-3 max-h-48 overflow-auto whitespace-pre-wrap text-xs opacity-75">{material.text.slice(0, 5000)}</pre></details>
            </div>}
            <div className="rounded-2xl bg-blue-500/5 p-4 text-xs leading-6 opacity-80">
              <div className="mb-1 flex items-center gap-2 font-bold"><Monitor size={15}/> Private, on-device document reading</div>
              Files are read locally. Extracted text is sent only to Ollama on this computer when you generate a lesson. Up to 20 files / 1 GB combined; extracted text capped at 300,000 characters. Scanned PDFs and audio/video use the optional local OCR/transcription service.
            </div>
          </section>

          <section className="space-y-5 rounded-3xl border p-5 sm:p-7" style={{ background: "var(--surface)", borderColor: "var(--border)" }}>
            <div className="flex items-center gap-3">
              <div className="rounded-2xl bg-emerald-500/10 p-3 text-emerald-600"><BrainCircuit size={23}/></div>
              <div><h2 className="text-lg font-bold">2. Connect your local AI</h2><p className="text-xs opacity-60">Classroom does not call Groq or OpenAI.</p></div>
            </div>
            <div className="space-y-3 rounded-2xl border p-4" style={{ borderColor: "var(--border)", background: "var(--background-soft)" }}>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-semibold"><Sparkles size={17} style={{ color: "var(--primary)" }} /> Smart AI Advisor</div>
                <span className="rounded-full px-2.5 py-1 text-[10px] font-semibold" style={{ color: "var(--muted)", background: "var(--surface)" }}>
                  {recommendation === "checking" ? "Checking device" : "Local check complete"}
                </span>
              </div>
              <p className="text-xs leading-5" style={{ color: "var(--muted)" }}>{advisorDetails}</p>
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl p-3" style={{ background: "var(--surface)" }}>
                  <span className="text-[10px]" style={{ color: "var(--muted)" }}>Memory estimate</span>
                  <p className="mt-1 text-xs font-semibold">{deviceProfile.ram ? deviceProfile.ram + " GB (approx.)" : "Not exposed"}</p>
                </div>
                <div className="rounded-xl p-3" style={{ background: "var(--surface)" }}>
                  <span className="text-[10px]" style={{ color: "var(--muted)" }}>Logical CPU cores</span>
                  <p className="mt-1 text-xs font-semibold">{deviceProfile.cores ?? "Not exposed"}</p>
                </div>
                <div className="rounded-xl p-3" style={{ background: "var(--surface)" }}>
                  <span className="text-[10px]" style={{ color: "var(--muted)" }}>Browser</span>
                  <p className="mt-1 text-xs font-semibold">{deviceProfile.browser}</p>
                </div>
                <div className="min-w-0 rounded-xl p-3" style={{ background: "var(--surface)" }}>
                  <span className="text-[10px]" style={{ color: "var(--muted)" }}>Graphics (if exposed)</span>
                  <p className="mt-1 truncate text-xs font-semibold" title={deviceProfile.gpu}>{deviceProfile.gpu}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold">Recommended provider</span>
                <span className="rounded-full px-3 py-1 text-xs font-semibold" style={{
                  color: recommendation === "none" ? "var(--muted)" : "var(--success)",
                  background: "var(--surface)",
                }}>
                  {recommendation === "checking" ? "Checking…" : recommendation === "ollama" ? "Local Ollama" : recommendation === "chrome-ai" ? "Chrome on-device AI" : "No local provider ready"}
                </span>
                {recommendation === "ollama" && (
                  <button type="button" onClick={() => setProvider("ollama")} className="text-xs font-semibold underline" style={{ color: "var(--primary)" }}>Use recommendation</button>
                )}
                {recommendation === "chrome-ai" && (
                  <button type="button" onClick={() => setProvider("chrome-ai")} className="text-xs font-semibold underline" style={{ color: "var(--primary)" }}>Use recommendation</button>
                )}
              </div>
              <p className="text-[10px] leading-4" style={{ color: "var(--muted)" }}>
                These are browser-reported estimates, not a full hardware scan. RAM may be rounded, GPU details may be hidden, and VRAM/model speed cannot be reliably measured by a website. Nothing in this device check is uploaded.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-500/5 p-1">
              <button onClick={() => setProvider("ollama")} className={"rounded-lg px-3 py-2 text-xs font-bold " + (provider === "ollama" ? "bg-blue-600 text-white" : "opacity-70")}>Local Ollama</button>
              <button onClick={() => setProvider("chrome-ai")} className={"rounded-lg px-3 py-2 text-xs font-bold " + (provider === "chrome-ai" ? "bg-blue-600 text-white" : "opacity-70")}>Chrome on-device AI</button>
            </div>
            {provider === "ollama" && <>
              <label className="block text-xs font-semibold opacity-70">Ollama model</label>
              <div className="flex gap-2">
                {models.length ? <select className="min-w-0 flex-1 rounded-xl px-3 py-3 text-sm" value={model} onChange={(event) => setModel(event.target.value)}>{models.map((name) => <option key={name} value={name}>{name}</option>)}</select> : <input className="min-w-0 flex-1 rounded-xl px-3 py-3 text-sm" value={model} onChange={(event) => setModel(event.target.value)} placeholder="qwen2.5:3b"/>}
                <button onClick={() => void connectLocalAI()} disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white disabled:opacity-50 dark:bg-white dark:text-slate-900">
                  {busy ? <Loader2 className="animate-spin" size={16}/> : <RefreshCw size={16}/>} Test Ollama
                </button>
              </div>
            </>}
            {provider === "ollama" ? <div className="rounded-xl border p-4 text-xs leading-6" style={{ borderColor: "var(--border)" }}>
              <p className="mb-2 font-bold">First-time setup on Windows</p>
              <ol className="list-decimal space-y-1 pl-4 opacity-75">
                <li>Install Ollama from ollama.com and open it.</li>
                <li>In PowerShell, run <code>ollama pull qwen2.5:3b</code>.</li>
                <li>Allow your TraceX origin in Ollama's OLLAMA_ORIGINS setting, then restart Ollama.</li>
                <li>Return here and press Test.</li>
              </ol>
              <p className="mt-2 opacity-60">For local development allow http://localhost:3000. For the deployed app allow https://tracex-gdbl.vercel.app. Do not use wildcard origins on a public computer.</p>
            </div> : <div className="rounded-xl border p-4 text-xs leading-6" style={{ borderColor: "var(--border)" }}>
              <p className="mb-2 font-bold">Chrome built-in AI requirements</p>
              <p className="opacity-75">Available only on supported desktop Chrome versions and eligible devices. Chrome documents 16 GB RAM or more with 4+ CPU cores, or a GPU with more than 4 GB VRAM, plus about 22 GB free profile-drive space for its model download. First use may download the model.</p>
              <button onClick={() => void testChromeAI()} disabled={busy} className="mt-3 rounded-lg border border-blue-500/30 px-3 py-2 font-bold text-blue-600 disabled:opacity-50">Check Chrome AI · {chromeAIStatus}</button>
            </div>}
            <button onClick={() => void generateLesson()} disabled={!material || busy || (provider === "ollama" && !model.trim())} className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-4 text-sm font-bold text-white shadow-lg shadow-blue-600/20 transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50">
              {busy ? <Loader2 className="animate-spin" size={17}/> : <Sparkles size={17}/>} Create lesson with local AI
            </button>
            {status && <p role="status" className="rounded-xl bg-slate-500/5 p-3 text-xs leading-5 opacity-75">{status}</p>}
            <div className="flex items-start gap-2 text-xs opacity-60"><CircleHelp size={15} className="mt-0.5 shrink-0"/> The 3B model is a starting point for your RTX 4050 6 GB laptop. Larger models may need more RAM/VRAM and run slower.</div>
          </section>
        </div>

        {plan && <section className="rounded-3xl border p-5 sm:p-7" style={{ background: "var(--surface)", borderColor: "var(--border)" }}>
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div><div className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-emerald-600"><CheckCircle2 size={15}/> Lesson ready · {plan.source === "ollama" ? "Generated by local Ollama" : plan.source === "chrome-ai" ? "Generated by Chrome on-device AI" : "Built from source-matched lesson template"}</div><h2 className="text-xl font-black">{plan.title}</h2><p className="mt-1 text-sm opacity-60">{plan.subject} · {plan.steps.length} teaching steps</p>
              <p className="mt-1 text-[11px] text-emerald-600">Lesson and edits auto-save in this browser only.</p></div>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => void shareLessonPdf()} disabled={sharingPdf} className="inline-flex items-center justify-center gap-2 rounded-xl border border-blue-500/30 px-4 py-3 text-sm font-bold text-blue-600 disabled:opacity-50">
                {sharingPdf ? <Loader2 className="animate-spin" size={16}/> : <Share2 size={16}/>} {sharingPdf ? "Preparing PDF…" : "Share PDF"}
              </button>
              <button onClick={() => setBoardOpen(true)} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white"><Maximize2 size={16}/> Open full-screen board</button>
            </div>
          </div>
          <div className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {plan.steps.map((step, index) => <button key={index} onClick={() => { setStepIndex(index); setBoardOpen(true); }} className={"rounded-xl border p-3 text-left transition hover:border-blue-500 " + (index === stepIndex ? "border-blue-500 bg-blue-500/5" : "")} style={{ borderColor: index === stepIndex ? undefined : "var(--border)" }}><span className="text-xs font-bold text-blue-600">STEP {index + 1}</span><p className="mt-1 text-sm font-semibold">{step.title}</p></button>)}
          </div>
        </section>}
      </div>

      {boardOpen && plan && currentStep && <div className="fixed inset-0 z-[100] flex flex-col bg-[#0b1220] text-white">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3"><div className="rounded-xl bg-blue-500/20 p-2 text-blue-300"><GraduationCap size={21}/></div><div><p className="text-sm font-bold">{plan.title}</p><p className="text-xs text-slate-400">TraceX Classroom · {stepIndex + 1} of {plan.steps.length}</p></div></div>
          <div className="flex items-center gap-2">
            <button onClick={() => void shareLessonPdf()} disabled={sharingPdf} className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-sm text-slate-200 hover:bg-white/10 disabled:opacity-50" aria-label="Share lesson PDF">
              {sharingPdf ? <Loader2 className="animate-spin" size={16}/> : <Share2 size={16}/>} <span className="hidden sm:inline">Share PDF</span>
            </button>
            <button onClick={() => setShowSettings((value) => !value)} className="rounded-lg border border-white/15 p-2 text-slate-200 hover:bg-white/10" aria-label="Board settings"><Settings2 size={18}/></button>
            <button onClick={() => { stopVoice(); setBoardOpen(false); }} className="rounded-lg border border-white/15 p-2 text-slate-200 hover:bg-white/10" aria-label="Close classroom"><Minimize2 size={18}/></button>
          </div>
        </header>
        {showSettings && <div className="flex flex-wrap items-center gap-4 border-b border-white/10 bg-white/5 px-4 py-3 text-xs">
          <label className="flex items-center gap-2">Writing style <select className="rounded-lg border-0 bg-slate-800 px-2 py-2 text-white" value={writingStyle} onChange={(event) => setWritingStyle(event.target.value)}>{WRITING_STYLES.map((style) => <option key={style.id} value={style.id}>{style.name}</option>)}</select></label>
          <label className="flex items-center gap-2">Voice <select className="max-w-56 rounded-lg border-0 bg-slate-800 px-2 py-2 text-white" value={voiceName} onChange={(event) => setVoiceName(event.target.value)}><option value="">System default</option>{voices.map((voice) => <option key={voice.name} value={voice.name}>{voice.name} ({voice.lang})</option>)}</select></label>
          <label className="flex items-center gap-2">Speed <input type="range" min="0.7" max="1.25" step="0.05" value={voiceRate} onChange={(event) => setVoiceRate(Number(event.target.value))}/>{voiceRate.toFixed(2)}×</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={autoAdvance} onChange={(event) => setAutoAdvance(event.target.checked)}/> Auto-advance</label>
        </div>}
        <main className="grid min-h-0 flex-1 gap-0 lg:grid-cols-[minmax(0,1fr)_320px]">
          <section className="min-h-0 overflow-y-auto bg-[#e9edf3] p-3 sm:p-7"><div className="mx-auto max-w-5xl"><StepBoard step={currentStep} styleId={writingStyle} pageImages={material?.pageImages || []} onSimulationCommit={(spec) => setPlan((existing) => existing ? { ...existing, steps: existing.steps.map((step, index) => index === stepIndex ? { ...step, simulation: spec } : step) } : existing)}/></div></section>
          <aside className="flex min-h-0 flex-col border-l border-white/10 bg-[#101a2b]">
            <div className="border-b border-white/10 p-4">
              <p className="mb-3 text-xs font-bold uppercase tracking-widest text-slate-400">Lesson progress</p>
              <div className="h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-blue-400 transition-all" style={{ width: progress + "%" }}/></div>
              <p className="mt-2 text-xs text-slate-400">{progress}% complete</p>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto p-3">
              {plan.steps.map((step, index) => <button key={index} onClick={() => { stopVoice(); setStepIndex(index); }} className={"w-full rounded-xl p-3 text-left " + (index === stepIndex ? "bg-blue-500/20 ring-1 ring-blue-400/50" : "hover:bg-white/5")}><p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Step {index + 1}</p><p className="mt-1 text-sm font-semibold text-slate-100">{step.title}</p></button>)}
            </div>
            <div className="space-y-3 border-t border-white/10 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <button onClick={() => setVoiceEnabled((value) => { if (value) stopVoice(); return !value; })} className="rounded-lg border border-white/15 p-2 text-slate-200" title={voiceEnabled ? "Mute voice" : "Enable voice"}>{voiceEnabled ? <Volume2 size={17}/> : <VolumeX size={17}/>}</button>
                <button onClick={() => speakStep(stepIndex)} disabled={!voiceEnabled} className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-600 px-3 py-2.5 text-sm font-bold disabled:opacity-50"><Play size={15}/> Teach this step</button>
                <button onClick={stopVoice} className="rounded-lg border border-white/15 p-2 text-slate-200" title="Stop voice"><Pause size={17}/></button>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={previousStep} disabled={stepIndex === 0} className="flex-1 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold disabled:opacity-40"><ArrowLeft className="mr-1 inline" size={14}/> Previous</button>
                <button onClick={nextStep} disabled={stepIndex === plan.steps.length - 1} className="flex-1 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold disabled:opacity-40">Next <ArrowRight className="ml-1 inline" size={14}/></button>
              </div>
            </div>
            <div className="max-h-[38%] overflow-y-auto border-t border-white/10 p-4">
              <p className="mb-2 text-xs font-bold uppercase tracking-widest text-slate-400">Ask your teacher</p>
              <div className="flex gap-2">
                <input className="min-w-0 flex-1 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs text-white placeholder:text-slate-500" placeholder="Ask a doubt…" value={question} onChange={(event) => setQuestion(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void askTeacher(); }}/>
                <button onClick={startVoiceInput} className="rounded-lg border border-white/15 p-2 text-slate-200" title="Speak your doubt"><Mic size={15}/></button>
                <button onClick={() => void askTeacher()} disabled={busy || !question.trim()} className="rounded-lg bg-blue-600 p-2 text-white disabled:opacity-40"><Send size={15}/></button>
              </div>
              {answer && <div role="status" className="mt-3 whitespace-pre-wrap rounded-lg bg-emerald-400/10 p-3 text-xs leading-5 text-emerald-100">{answer}</div>}
              {pendingSimulation && <div className="mt-3 rounded-xl border border-blue-400/30 bg-blue-400/5 p-3">
                <p className="mb-2 text-xs font-semibold text-slate-100">Where should I place this simulation?</p>
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={() => placePendingSimulation(pendingSimulation, "current")} className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white">Current slide</button>
                  <button onClick={() => placePendingSimulation(pendingSimulation, "next")} className="rounded-lg border border-white/15 px-3 py-2 text-xs font-bold text-slate-100">New slide</button>
                </div>
                <button onClick={() => setPendingSimulation(null)} className="mt-2 w-full rounded-lg px-3 py-1.5 text-[11px] text-slate-400 hover:bg-white/5">Cancel</button>
              </div>}
              <div className="mt-5 border-t border-white/10 pt-4">
                <p className="mb-2 text-xs font-bold uppercase tracking-widest text-slate-400">Check understanding</p>
                <p className="mb-2 text-xs leading-5 text-slate-300">{currentStep.checkQuestion || "Explain the key idea in your own words."}</p>
                <textarea value={studentAnswer} onChange={(event) => setStudentAnswer(event.target.value)} rows={3} placeholder="Write your answer…" className="w-full rounded-lg border border-white/10 bg-white/5 p-3 text-xs text-white placeholder:text-slate-500"/>
                <button onClick={() => void checkStudentAnswer()} disabled={busy || !studentAnswer.trim()} className="mt-2 w-full rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 py-2 text-xs font-bold text-emerald-200 disabled:opacity-40"><CheckCircle2 className="mr-1 inline" size={14}/> Evaluate my answer</button>
                {feedback && <div className="mt-3 whitespace-pre-wrap rounded-lg bg-emerald-400/10 p-3 text-xs leading-5 text-emerald-100">{feedback}</div>}
              </div>
              {recognizing && <p className="mt-2 animate-pulse text-xs text-blue-300">Listening for your question…</p>}
            </div>
          </aside>
        </main>
      </div>}
    </AppShell>
  );
}
