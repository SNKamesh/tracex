import { useMemo, useState } from "react";

type Props = { title: string };

type WaveformKind = "sine" | "square" | "pulse";

export default function DiodeClamperSimulation({ title }: Props) {
  const [peak, setPeak] = useState(5);
  const [frequency, setFrequency] = useState(1);
  const [phase, setPhase] = useState(0.25);

  const negative = /negative/i.test(title);
  const square = /square/i.test(title);
  const pulse = /pulse/i.test(title);
  const waveform: WaveformKind = square ? "square" : pulse ? "pulse" : "sine";
  const isZenerTitle = /zener/i.test(title);
  const polarity = negative ? -1 : 1;
  const clampShift = negative ? -peak : waveform === "pulse" ? 0.15 * peak : peak;

  // The chart uses a fixed voltage scale. Increasing Vm therefore visibly
  // increases the plotted amplitude instead of silently zooming the axis.
  const chartLimit = 22;
  const samples = useMemo(() => Array.from({ length: 481 }, (_, index) => {
    const x = index / 480;
    const angle = 2 * Math.PI * (x * 2 * frequency + phase);
    let unit: number;
    if (waveform === "square") unit = Math.sin(angle) >= 0 ? 1 : -1;
    else if (waveform === "pulse") unit = ((x * 2 * frequency + phase) % 1 + 1) % 1 < 0.25 ? 1 : -0.15;
    else unit = Math.sin(angle);

    const input = peak * unit;
    // Ideal large-RC clamper approximation:
    // positive clamper shifts the negative input peak to 0 V;
    // negative clamper shifts the positive input peak to 0 V.
    const output = input + clampShift;
    return { x, input, output };
  }), [peak, frequency, phase, waveform, polarity]);

  const y = (voltage: number) => 110 - (voltage / chartLimit) * 82;
  const path = (key: "input" | "output") => samples.map((point, index) => {
    const x = 54 + point.x * 600;
    return (index ? "L" : "M") + x.toFixed(1) + " " + y(point[key]).toFixed(1);
  }).join(" ");

  const phaseAngle = 2 * Math.PI * phase;
  const phaseInput = waveform === "square" ? (Math.sin(phaseAngle) >= 0 ? peak : -peak)
    : waveform === "pulse" ? (phase % 1 < 0.25 ? peak : -0.15 * peak)
      : peak * Math.sin(phaseAngle);
  const diodeConducting = negative ? phaseInput > peak * 0.8 : phaseInput < -peak * 0.8;
  const shift = clampShift;
  const waveformLabel = waveform === "square" ? "Square-wave input" : waveform === "pulse" ? "Pulse input" : "Sinusoidal input";

  return (
    <section className="my-8 rounded-2xl border border-blue-200 bg-white p-4 shadow-sm sm:p-6" aria-label="Interactive ideal diode clamper simulation">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-xs font-bold uppercase tracking-widest text-blue-700">Interactive circuit lab</div>
          <h3 className="mt-1 text-xl font-semibold text-slate-900">{negative ? "Negative" : "Positive"} diode clamper</h3>
          <p className="mt-1 text-sm text-slate-600">Ideal-diode, large-RC approximation · computed locally</p>
        </div>
        <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">Live calculation</span>
      </div>

      {isZenerTitle && <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
        This slide mentions Zener breakdown. A normal diode-clamper model cannot represent Zener breakdown voltage or its reverse-bias characteristic. This panel is only the ideal clamper reference model; a dedicated Zener circuit solver is still needed for that topic.
      </div>}

      <div className="grid gap-4 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="rounded-xl bg-slate-50 p-3">
          <div className="mb-2 text-sm font-semibold text-slate-800">Clamper circuit (conceptual)</div>
          <svg viewBox="0 0 360 220" className="w-full" role="img" aria-label={(negative ? "Negative" : "Positive") + " clamper conceptual circuit with diode branch highlighted by the selected phase"}>
            <g fill="none" stroke="#334155" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M28 105 H88 M118 105 H180 H310"/>
              <path d="M88 84 V126 M118 84 V126"/>
              <path d="M180 105 V154 H245 V105"/>
              <path d="M245 105 V154"/>
              {negative
                ? <><path d="M230 154 L245 139 L260 154 Z" fill={diodeConducting ? "#86efac" : "#dbeafe"} stroke={diodeConducting ? "#15803d" : "#2563eb"}/><path d="M228 134 H262"/></>
                : <><path d="M230 154 L245 169 L260 154 Z" fill={diodeConducting ? "#86efac" : "#dbeafe"} stroke={diodeConducting ? "#15803d" : "#2563eb"}/><path d="M228 174 H262"/></>}
              <path d="M245 174 V190 H180 V105"/>
              <path d="M310 105 V154 M300 154 H320 M300 164 H320 M310 164 V190 H245"/>
            </g>
            <g fill="#1e3a8a" fontSize="12" fontWeight="600">
              <text x="20" y="82">Vin</text><text x="88" y="72">C</text><text x="250" y="142">D</text><text x="322" y="160">Rₗ</text><text x="286" y="88">Vo</text>
            </g>
            <circle cx="28" cy="105" r="4" fill="#2563eb"/>
            <path d="M28 105 C8 91 8 119 28 105" fill="none" stroke="#2563eb" strokeWidth="2"/>
            <text x="18" y="205" fill="#64748b" fontSize="10">Conceptual topology; diode orientation changes with clamp polarity.</text>
          </svg>
          <div className="mt-2 rounded-lg bg-white p-3 text-sm text-slate-700">
            <div className="font-semibold text-slate-900">Operating state at selected phase</div>
            <div className="mt-1 flex items-center gap-2">
              <span className={"inline-block h-2.5 w-2.5 rounded-full " + (diodeConducting ? "bg-emerald-500" : "bg-slate-400")}/>
              {diodeConducting ? "Forward-conduction region (idealized)" : "Reverse-biased region (idealized)"}
            </div>
            <div className="mt-2 text-xs text-slate-500">The state indicator follows the selected waveform phase. It is a teaching approximation, not a transient circuit solution.</div>
          </div>
        </div>

        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-semibold text-slate-800">Input and output · {waveformLabel}</div>
            <div className="flex gap-3 text-xs"><span className="text-blue-700">━ Vin</span><span className="text-rose-600">━ Vo</span></div>
          </div>
          <svg viewBox="0 0 680 230" className="w-full rounded-xl border border-slate-200 bg-slate-50" role="img" aria-label={waveformLabel + " and corresponding ideal DC-shifted clamper output"}>
            {[28,69,110,151,192].map((lineY) => <line key={lineY} x1="54" y1={lineY} x2="654" y2={lineY} stroke="#cbd5e1" strokeDasharray="4 4"/>)}
            <line x1="54" y1="110" x2="654" y2="110" stroke="#64748b"/>
            <path d={path("input")} fill="none" stroke="#2563eb" strokeWidth="2.8"/>
            <path d={path("output")} fill="none" stroke="#e11d48" strokeWidth="2.8"/>
            <text x="8" y="32" fontSize="11" fill="#64748b">+22 V</text><text x="20" y="114" fontSize="11" fill="#64748b">0</text><text x="8" y="194" fontSize="11" fill="#64748b">−22 V</text>
            <text x="600" y="218" fontSize="11" fill="#64748b">Time →</text>
          </svg>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="text-sm text-slate-700">Input peak: <strong>{peak.toFixed(1)} V</strong><input className="mt-2 w-full accent-blue-600" type="range" min="1" max="10" step="0.5" value={peak} onChange={(event) => setPeak(Number(event.target.value))}/></label>
            <label className="text-sm text-slate-700">Frequency: <strong>{frequency.toFixed(1)} Hz</strong><input className="mt-2 w-full accent-blue-600" type="range" min="0.5" max="5" step="0.5" value={frequency} onChange={(event) => setFrequency(Number(event.target.value))}/></label>
          </div>
          <label className="mt-3 block text-sm text-slate-700">Waveform phase <strong>{Math.round(phase * 100)}%</strong><input className="mt-2 w-full accent-blue-600" type="range" min="0" max="1" step="0.01" value={phase} onChange={(event) => setPhase(Number(event.target.value))}/></label>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-lg bg-blue-50 p-3"><div className="text-xs text-blue-700">Input peak</div><div className="text-lg font-bold text-blue-950">{waveform === "pulse" ? peak.toFixed(1) + " V" : "±" + peak.toFixed(1) + " V"}</div></div>
            <div className="rounded-lg bg-rose-50 p-3"><div className="text-xs text-rose-700">Ideal DC shift</div><div className="text-lg font-bold text-rose-950">{shift > 0 ? "+" : ""}{shift.toFixed(1)} V</div></div>
          </div>
        </div>
      </div>
      <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-slate-700">
        <strong className="text-slate-900">What to notice:</strong> {negative
          ? "Negative clamper: the positive input peak is clamped near 0 V, shifting the waveform downward by approximately Vm."
          : "Positive clamper: the negative input peak is clamped near 0 V, shifting the waveform upward by approximately Vm."}
        {" "}For a symmetric input, the ideal output peak-to-peak amplitude remains approximately the same; its DC reference level changes.
      </div>
      <p className="mt-2 text-xs text-slate-500">Fixed chart scale: amplitude changes are visible. This is an ideal steady-state approximation; real diode drop, RC time constant, load and transient charging are not solved here.</p>
    </section>
  );
}
