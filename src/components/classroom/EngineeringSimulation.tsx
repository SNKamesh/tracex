"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { SimulationSpec } from "@/lib/classroom";

type Props = { spec: SimulationSpec; onCommit?: (spec: SimulationSpec) => void };

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export default function EngineeringSimulation({ spec, onCommit }: Props) {
  const [resistance, setResistance] = useState(spec.resistanceOhms);
  const [capacitance, setCapacitance] = useState(spec.capacitanceMicrofarads);
  const [voltage, setVoltage] = useState(spec.inputVoltage);
  const [frequency, setFrequency] = useState(spec.frequencyHz);
  const [timeInTau, setTimeInTau] = useState(1);

  useEffect(() => {
    setResistance(spec.resistanceOhms);
    setCapacitance(spec.capacitanceMicrofarads);
    setVoltage(spec.inputVoltage);
    setFrequency(spec.frequencyHz);
  }, [spec.kind, spec.resistanceOhms, spec.capacitanceMicrofarads, spec.inputVoltage, spec.frequencyHz]);

  const capacitanceFarads = capacitance / 1_000_000;
  const tau = resistance * capacitanceFarads;
  const cutoff = 1 / (2 * Math.PI * tau);
  const ratio = frequency / cutoff;
  const magnitude = 1 / Math.sqrt(1 + ratio * ratio);
  const phase = -Math.atan(ratio) * 180 / Math.PI;
  const outputVoltage = voltage * magnitude;
  const chargingVoltage = voltage * (1 - Math.exp(-timeInTau));

  const curve = useMemo(() => {
    const left = 38;
    const top = 12;
    const graphWidth = 464;
    const graphHeight = 146;
    const points = Array.from({ length: 81 }, (_, index) => {
      const x = index / 80;
      if (spec.kind === "rc-charging") {
        const t = x * 5;
        const v = voltage * (1 - Math.exp(-t));
        return [left + x * graphWidth, top + graphHeight - (v / Math.max(voltage, 0.001)) * graphHeight];
      }
      const logRatio = -2 + x * 4;
      const fRatio = Math.pow(10, logRatio);
      const db = 20 * Math.log10(1 / Math.sqrt(1 + fRatio * fRatio));
      const y = clamp((0 - db) / 40, 0, 1);
      return [left + x * graphWidth, top + y * graphHeight];
    });
    return points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  }, [spec.kind, voltage]);

  function reset() {
    setResistance(spec.resistanceOhms);
    setCapacitance(spec.capacitanceMicrofarads);
    setVoltage(spec.inputVoltage);
    setFrequency(spec.frequencyHz);
    setTimeInTau(1);
  }

  return (
    <section className="my-7 overflow-hidden rounded-2xl border border-blue-200 bg-white text-slate-900 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-100 bg-blue-50 px-4 py-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-700">Interactive engineering simulation</p>
          <h3 className="mt-1 text-base font-bold text-blue-950">{spec.title}</h3>
        </div>
        <div className="flex items-center gap-2"><button type="button" onClick={() => onCommit?.({ ...spec, resistanceOhms: resistance, capacitanceMicrofarads: capacitance, inputVoltage: voltage, frequencyHz: frequency })} className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700">Save settings to slide</button><button type="button" onClick={reset} className="rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100">Reset</button></div>
      </div>
      <div className="grid gap-5 p-4 md:grid-cols-[minmax(0,1fr)_minmax(220px,0.8fr)]">
        <div className="space-y-4">
          <label className="block">
            <span className="mb-1 flex justify-between text-xs font-semibold"><span>Resistance (R)</span><span className="font-mono text-blue-700">{resistance >= 1000 ? (resistance / 1000).toFixed(2) + " kΩ" : resistance.toFixed(0) + " Ω"}</span></span>
            <input aria-label="Resistance in ohms" type="range" min="100" max="100000" step="100" value={resistance} onChange={(event) => setResistance(Number(event.target.value))} className="w-full accent-blue-600"/>
          </label>
          <label className="block">
            <span className="mb-1 flex justify-between text-xs font-semibold"><span>Capacitance (C)</span><span className="font-mono text-blue-700">{capacitance.toFixed(0)} µF</span></span>
            <input aria-label="Capacitance in microfarads" type="range" min="1" max="2200" step="1" value={capacitance} onChange={(event) => setCapacitance(Number(event.target.value))} className="w-full accent-blue-600"/>
          </label>
          <label className="block">
            <span className="mb-1 flex justify-between text-xs font-semibold"><span>Input voltage</span><span className="font-mono text-blue-700">{voltage.toFixed(1)} V</span></span>
            <input aria-label="Input voltage" type="range" min="0.5" max="24" step="0.5" value={voltage} onChange={(event) => setVoltage(Number(event.target.value))} className="w-full accent-blue-600"/>
          </label>
          {spec.kind === "rc-low-pass" ? <label className="block">
            <span className="mb-1 flex justify-between text-xs font-semibold"><span>Input frequency</span><span className="font-mono text-blue-700">{frequency.toFixed(2)} Hz</span></span>
            <input aria-label="Input frequency in hertz" type="range" min={Math.max(0.1, cutoff / 20)} max={Math.max(10, cutoff * 20)} step={Math.max(0.1, cutoff / 200)} value={frequency} onChange={(event) => setFrequency(Number(event.target.value))} className="w-full accent-blue-600"/>
          </label> : <label className="block">
            <span className="mb-1 flex justify-between text-xs font-semibold"><span>Observation time</span><span className="font-mono text-blue-700">{timeInTau.toFixed(1)} τ</span></span>
            <input aria-label="Observation time in time constants" type="range" min="0" max="5" step="0.1" value={timeInTau} onChange={(event) => setTimeInTau(Number(event.target.value))} className="w-full accent-blue-600"/>
          </label>}
        </div>
        <div className="grid grid-cols-2 gap-2 content-start">
          <div className="rounded-xl bg-slate-50 p-3"><p className="text-[10px] text-slate-500">Time constant</p><p className="mt-1 text-lg font-bold tabular-nums">{tau < 1 ? (tau * 1000).toFixed(2) + " ms" : tau.toFixed(3) + " s"}</p></div>
          <div className="rounded-xl bg-slate-50 p-3"><p className="text-[10px] text-slate-500">Cutoff frequency</p><p className="mt-1 text-lg font-bold tabular-nums">{cutoff.toFixed(2)} Hz</p></div>
          {spec.kind === "rc-low-pass" ? <>
            <div className="rounded-xl bg-blue-50 p-3"><p className="text-[10px] text-blue-700">Output magnitude</p><p className="mt-1 text-lg font-bold tabular-nums">{outputVoltage.toFixed(3)} V</p></div>
            <div className="rounded-xl bg-blue-50 p-3"><p className="text-[10px] text-blue-700">Phase shift</p><p className="mt-1 text-lg font-bold tabular-nums">{phase.toFixed(2)}°</p></div>
          </> : <>
            <div className="col-span-2 rounded-xl bg-blue-50 p-3"><p className="text-[10px] text-blue-700">Capacitor voltage at selected time</p><p className="mt-1 text-xl font-bold tabular-nums">{chargingVoltage.toFixed(3)} V</p><p className="text-[10px] text-blue-800">Vc(t) = Vin(1 − e^(−t/RC))</p></div>
          </>}
        </div>
      </div>
      <div className="border-t border-slate-100 px-3 pb-3 pt-2">
        <div className="mb-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-500"><span>{spec.kind === "rc-charging" ? "Capacitor charging response" : "Low-pass magnitude response"}</span><span>Live calculation</span></div>
        <svg viewBox="0 0 520 190" role="img" aria-label={spec.kind === "rc-charging" ? "Capacitor voltage rises exponentially over five time constants" : "Low-pass gain falls as frequency increases"} className="h-auto w-full">
          {[0,1,2,3,4].map((i) => <line key={i} x1="38" x2="502" y1={12 + i * 36.5} y2={12 + i * 36.5} stroke="#e2e8f0" strokeWidth="1"/>)}
          <path d="M38 12 V158 H502" stroke="#64748b" strokeWidth="1.2" fill="none"/>
          <polyline points={curve} fill="none" stroke="#2563eb" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
          <text x="38" y="178" fontSize="10" fill="#64748b">0</text>
          <text x="465" y="178" fontSize="10" fill="#64748b">{spec.kind === "rc-charging" ? "5τ →" : "100 × fc →"}</text>
        </svg>
        <p className="mt-1 text-[10px] leading-4 text-slate-500">Results are calculated locally from the displayed first-order RC model; component values are adjustable.</p>
      </div>
    </section>
  );
}
