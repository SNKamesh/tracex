import { useEffect, useMemo, useState } from "react";
import type { SimulationSpec } from "@/lib/classroom";

type Props = { spec: SimulationSpec; onCommit?: (spec: SimulationSpec) => void };

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/** Deterministic series-RLC resonance model. All calculations run in the browser. */
export default function RLCResonanceSimulation({ spec, onCommit }: Props) {
  const [resistance, setResistance] = useState(spec.resistanceOhms || 100);
  const [inductance, setInductance] = useState(spec.inductanceMilliHenries || 10);
  const [capacitance, setCapacitance] = useState(spec.capacitanceMicrofarads || 100);
  const [voltage, setVoltage] = useState(spec.inputVoltage || 5);
  const [frequency, setFrequency] = useState(spec.frequencyHz || 159.15);

  useEffect(() => {
    setResistance(spec.resistanceOhms || 100);
    setInductance(spec.inductanceMilliHenries || 10);
    setCapacitance(spec.capacitanceMicrofarads || 100);
    setVoltage(spec.inputVoltage || 5);
    setFrequency(spec.frequencyHz || 159.15);
  }, [spec.resistanceOhms, spec.inductanceMilliHenries, spec.capacitanceMicrofarads, spec.inputVoltage, spec.frequencyHz]);

  const L = inductance / 1000;
  const C = capacitance / 1_000_000;
  const resonanceHz = 1 / (2 * Math.PI * Math.sqrt(L * C));
  const omega0 = 2 * Math.PI * resonanceHz;
  const qualityFactor = (omega0 * L) / resistance;
  const bandwidthHz = resistance / (2 * Math.PI * L);
  const safeFrequency = clamp(frequency, Math.max(0.1, resonanceHz * 0.1), Math.max(1, resonanceHz * 3));
  const omega = 2 * Math.PI * safeFrequency;
  const reactance = omega * L - 1 / (omega * C);
  const impedance = Math.sqrt(resistance * resistance + reactance * reactance);
  const currentAmps = voltage / impedance;
  const peakCurrent = voltage / resistance;

  const curve = useMemo(() => {
    const left = 42, top = 12, width = 456, height = 150;
    const points = Array.from({ length: 121 }, (_, index) => {
      const ratio = 0.1 + (index / 120) * 2.9;
      const q = Math.max(qualityFactor, 0.0001);
      const normalizedCurrent = 1 / Math.sqrt(1 + q * q * (ratio - 1 / ratio) ** 2);
      return [left + (index / 120) * width, top + height - normalizedCurrent * height];
    });
    return points.map(([x,y]) => x.toFixed(1) + "," + y.toFixed(1)).join(" ");
  }, [qualityFactor]);

  function commit() {
    onCommit?.({
      ...spec,
      kind: "rlc-series-resonance",
      resistanceOhms: resistance,
      inductanceMilliHenries: inductance,
      capacitanceMicrofarads: capacitance,
      inputVoltage: voltage,
      frequencyHz: safeFrequency,
    });
  }

  function reset() {
    setResistance(spec.resistanceOhms || 100);
    setInductance(spec.inductanceMilliHenries || 10);
    setCapacitance(spec.capacitanceMicrofarads || 100);
    setVoltage(spec.inputVoltage || 5);
    setFrequency(spec.frequencyHz || 159.15);
  }

  return (
    <section className="my-7 overflow-hidden rounded-2xl border border-violet-200 bg-white text-slate-900 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-violet-100 bg-violet-50 px-4 py-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-violet-700">Interactive engineering simulation</p>
          <h3 className="mt-1 text-base font-bold text-violet-950">{spec.title || "Series RLC resonance"}</h3>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={commit} className="rounded-lg bg-violet-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-800">Save settings to slide</button>
          <button type="button" onClick={reset} className="rounded-lg border border-violet-200 bg-white px-3 py-1.5 text-xs font-semibold text-violet-800 hover:bg-violet-100">Reset</button>
        </div>
      </div>
      <div className="grid gap-5 p-4 md:grid-cols-[minmax(0,1fr)_minmax(220px,0.8fr)]">
        <div className="space-y-4">
          <label className="block">
            <span className="mb-1 flex justify-between text-xs font-semibold"><span>Resistance (R)</span><span className="font-mono text-violet-700">{resistance.toFixed(1)} Ω</span></span>
            <input aria-label="Resistance in ohms" type="range" min="1" max="1000" step="1" value={resistance} onChange={(event) => setResistance(Number(event.target.value))} className="w-full accent-violet-700"/>
          </label>
          <label className="block">
            <span className="mb-1 flex justify-between text-xs font-semibold"><span>Inductance (L)</span><span className="font-mono text-violet-700">{inductance.toFixed(1)} mH</span></span>
            <input aria-label="Inductance in millihenries" type="range" min="1" max="500" step="1" value={inductance} onChange={(event) => setInductance(Number(event.target.value))} className="w-full accent-violet-700"/>
          </label>
          <label className="block">
            <span className="mb-1 flex justify-between text-xs font-semibold"><span>Capacitance (C)</span><span className="font-mono text-violet-700">{capacitance.toFixed(1)} µF</span></span>
            <input aria-label="Capacitance in microfarads" type="range" min="1" max="1000" step="1" value={capacitance} onChange={(event) => setCapacitance(Number(event.target.value))} className="w-full accent-violet-700"/>
          </label>
          <label className="block">
            <span className="mb-1 flex justify-between text-xs font-semibold"><span>Supply voltage</span><span className="font-mono text-violet-700">{voltage.toFixed(1)} V</span></span>
            <input aria-label="Supply voltage" type="range" min="0.5" max="24" step="0.5" value={voltage} onChange={(event) => setVoltage(Number(event.target.value))} className="w-full accent-violet-700"/>
          </label>
          <label className="block">
            <span className="mb-1 flex justify-between text-xs font-semibold"><span>Excitation frequency</span><span className="font-mono text-violet-700">{safeFrequency.toFixed(2)} Hz</span></span>
            <input aria-label="Excitation frequency in hertz" type="range" min={Math.max(0.1, resonanceHz * 0.1)} max={Math.max(1, resonanceHz * 3)} step={Math.max(0.1, resonanceHz / 500)} value={clamp(frequency, Math.max(0.1, resonanceHz * 0.1), Math.max(1, resonanceHz * 3))} onChange={(event) => setFrequency(Number(event.target.value))} className="w-full accent-violet-700"/>
          </label>
        </div>
        <div className="grid grid-cols-2 gap-2 content-start">
          <div className="rounded-xl bg-violet-50 p-3"><p className="text-[10px] text-violet-700">Resonant frequency</p><p className="mt-1 text-lg font-bold tabular-nums">{resonanceHz.toFixed(2)} Hz</p></div>
          <div className="rounded-xl bg-slate-50 p-3"><p className="text-[10px] text-slate-500">Quality factor (Q)</p><p className="mt-1 text-lg font-bold tabular-nums">{qualityFactor.toFixed(3)}</p></div>
          <div className="rounded-xl bg-slate-50 p-3"><p className="text-[10px] text-slate-500">Bandwidth</p><p className="mt-1 text-lg font-bold tabular-nums">{bandwidthHz.toFixed(2)} Hz</p></div>
          <div className="rounded-xl bg-slate-50 p-3"><p className="text-[10px] text-slate-500">Impedance now</p><p className="mt-1 text-lg font-bold tabular-nums">{impedance.toFixed(2)} Ω</p></div>
          <div className="col-span-2 rounded-xl bg-violet-50 p-3"><p className="text-[10px] text-violet-700">Circuit current at selected frequency</p><p className="mt-1 text-xl font-bold tabular-nums">{(currentAmps * 1000).toFixed(2)} mA</p><p className="text-[10px] text-violet-800">Peak current at resonance: {(peakCurrent * 1000).toFixed(2)} mA</p></div>
        </div>
      </div>
      <div className="border-t border-slate-100 px-3 pb-3 pt-2">
        <div className="mb-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-500"><span>Normalized resonance curve</span><span>Live calculation</span></div>
        <svg viewBox="0 0 520 190" role="img" aria-label="Series RLC current response peaks at resonant frequency" className="h-auto w-full">
          {[0,1,2,3,4].map((i) => <line key={i} x1="42" x2="498" y1={12 + i * 37.5} y2={12 + i * 37.5} stroke="#e2e8f0" strokeWidth="1"/> )}
          <path d="M42 12 V162 H498" stroke="#64748b" strokeWidth="1.2" fill="none"/>
          <polyline points={curve} fill="none" stroke="#7c3aed" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
          <line x1="183" y1="12" x2="183" y2="162" stroke="#7c3aed" strokeDasharray="4 4" opacity=".5"/>
          <text x="42" y="180" fontSize="10" fill="#64748b">0.1 × f₀</text>
          <text x="220" y="180" fontSize="10" fill="#64748b">Frequency / f₀ →</text>
          <text x="470" y="180" fontSize="10" fill="#64748b">3 × f₀</text>
        </svg>
        <p className="mt-1 text-[10px] leading-4 text-slate-500">For a series RLC circuit: f₀ = 1/(2π√LC), Q = ω₀L/R, bandwidth = R/(2πL), and I = V/|Z|. This is an ideal lumped-element model.</p>
      </div>
    </section>
  );
}
