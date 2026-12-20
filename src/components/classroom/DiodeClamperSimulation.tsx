import { useMemo, useState } from "react";

type Props = { title: string };

export default function DiodeClamperSimulation({ title }: Props) {
  const [peak, setPeak] = useState(5);
  const [frequency, setFrequency] = useState(1);
  const [time, setTime] = useState(0.25);
  const negative = /negative/i.test(title);
  const steady = /steady|introduction/i.test(title);
  const shift = negative ? -peak : peak;
  const samples = useMemo(() => Array.from({ length: 241 }, (_, i) => {
    const x = i / 240;
    const input = peak * Math.sin(2 * Math.PI * (x * 2 + time) * frequency);
    return { x, input, output: input + shift };
  }), [peak, frequency, time, shift]);
  const path = (key: "input" | "output") => samples.map((p, i) => {
    const x = 54 + p.x * 600;
    const value = p[key];
    const y = 110 - (value / (peak * 2.25)) * 82;
    return (i ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1);
  }).join(" ");
  const diodeOn = negative ? Math.sin(2 * Math.PI * time * frequency) > 0 : Math.sin(2 * Math.PI * time * frequency) < 0;
  const phase = steady ? "Steady-state charge is stored on the capacitor; the diode is normally reverse-biased during the output swing." :
    negative ? "Negative clamper: the waveform is shifted downward by approximately the input peak." :
      "Positive clamper: the waveform is shifted upward by approximately the input peak.";
  return (
    <section className="my-8 rounded-2xl border border-blue-200 bg-white p-4 shadow-sm sm:p-6" aria-label="Interactive diode clamper simulation">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-xs font-bold uppercase tracking-widest text-blue-700">Interactive circuit lab</div>
          <h3 className="mt-1 text-xl font-semibold text-slate-900">{negative ? "Negative" : "Positive"} diode clamper</h3>
          <p className="mt-1 text-sm text-slate-600">Ideal-diode teaching model · calculated locally in your browser</p>
        </div>
        <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">Live simulation</span>
      </div>
      <div className="grid gap-4 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="rounded-xl bg-slate-50 p-3">
          <div className="mb-2 text-sm font-semibold text-slate-800">Clamper circuit (conceptual)</div>
          <svg viewBox="0 0 360 220" className="w-full" role="img" aria-label="AC input connected through a capacitor to output, with diode clamp branch and load resistor">
            <g fill="none" stroke="#334155" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M28 105 H88 M118 105 H180 H310"/>
              <path d="M88 84 V126 M118 84 V126"/>
              <path d="M88 105 H88 M118 105 H118"/>
              <path d="M180 105 V154 H245 V105"/>
              <path d="M245 105 V154"/>
              <path d="M230 154 L245 169 L260 154 Z" fill="#dbeafe" stroke="#2563eb"/>
              <path d="M228 174 H262"/>
              <path d="M245 174 V190 H180 V105"/>
              <path d="M310 105 V154 M300 154 H320 M300 164 H320 M310 164 V190 H245"/>
            </g>
            <g fill="#1e3a8a" fontSize="12" fontWeight="600">
              <text x="20" y="82">Vin</text><text x="88" y="72">C</text><text x="250" y="142">D</text><text x="322" y="160">Rₗ</text><text x="286" y="88">Vo</text>
            </g>
            <circle cx="28" cy="105" r="4" fill="#2563eb"/>
            <path d="M28 105 C8 91 8 119 28 105" fill="none" stroke="#2563eb" strokeWidth="2"/>
            <text x="18" y="205" fill="#64748b" fontSize="10">Simplified topology; diode orientation represents selected clamp polarity.</text>
          </svg>
          <div className="mt-2 rounded-lg bg-white p-3 text-sm text-slate-700">
            <div className="font-semibold text-slate-900">Operating state</div>
            <div className="mt-1">{diodeOn ? "Diode: forward-conduction interval (illustrative phase indicator)." : "Diode: reverse-biased interval (illustrative phase indicator)."}</div>
            <div className="mt-2 text-xs text-slate-500">For ideal analysis, the capacitor charges near the input peak and holds that DC level between conduction intervals.</div>
          </div>
        </div>
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-semibold text-slate-800">Input and output waveforms</div>
            <div className="flex gap-3 text-xs"><span className="text-blue-700">━ Vin</span><span className="text-rose-600">━ Vo</span></div>
          </div>
          <svg viewBox="0 0 680 230" className="w-full rounded-xl border border-slate-200 bg-slate-50" role="img" aria-label="Live input sine wave and DC-shifted output waveform">
            {[28,69,110,151,192].map((y) => <line key={y} x1="54" y1={y} x2="654" y2={y} stroke="#cbd5e1" strokeDasharray="4 4"/>)}
            <line x1="54" y1="110" x2="654" y2="110" stroke="#64748b"/>
            <path d={path("input")} fill="none" stroke="#2563eb" strokeWidth="2.8"/>
            <path d={path("output")} fill="none" stroke="#e11d48" strokeWidth="2.8"/>
            <text x="8" y="32" fontSize="11" fill="#64748b">+V</text><text x="20" y="114" fontSize="11" fill="#64748b">0</text><text x="8" y="194" fontSize="11" fill="#64748b">−V</text>
            <text x="600" y="218" fontSize="11" fill="#64748b">Time →</text>
          </svg>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="text-sm text-slate-700">Input peak: <strong>{peak.toFixed(1)} V</strong><input className="mt-2 w-full accent-blue-600" type="range" min="1" max="10" step="0.5" value={peak} onChange={(e) => setPeak(Number(e.target.value))}/></label>
            <label className="text-sm text-slate-700">Frequency: <strong>{frequency.toFixed(1)} Hz</strong><input className="mt-2 w-full accent-blue-600" type="range" min="0.5" max="5" step="0.5" value={frequency} onChange={(e) => setFrequency(Number(e.target.value))}/></label>
          </div>
          <label className="mt-3 block text-sm text-slate-700">Waveform phase <strong>{Math.round(time * 100)}%</strong><input className="mt-2 w-full accent-blue-600" type="range" min="0" max="1" step="0.01" value={time} onChange={(e) => setTime(Number(e.target.value))}/></label>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-lg bg-blue-50 p-3"><div className="text-xs text-blue-700">Input peak</div><div className="text-lg font-bold text-blue-950">±{peak.toFixed(1)} V</div></div>
            <div className="rounded-lg bg-rose-50 p-3"><div className="text-xs text-rose-700">Ideal DC shift</div><div className="text-lg font-bold text-rose-950">{shift > 0 ? "+" : ""}{shift.toFixed(1)} V</div></div>
          </div>
        </div>
      </div>
      <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-slate-700">
        <strong className="text-slate-900">What to notice:</strong> {phase} The ideal output is Vin {shift > 0 ? "+" : "−"} Vm, so its peak-to-peak amplitude stays approximately the same while its DC reference level changes.
      </div>
      <p className="mt-2 text-xs text-slate-500">Teaching approximation: ideal diode, large RC time constant, negligible load droop. The displayed diode state is illustrative, not a full transient SPICE solution.</p>
    </section>
  );
}
