import { useEffect, useMemo, useState } from "react";

type Props = { title: string };
type InputKind = "sine" | "square" | "pulse";

type Sample = {
  x: number;
  input: number;
  output: number;
  diodeOn: boolean;
};

const DISPLAY_SECONDS = 2;
const SAMPLES_PER_CYCLE = 160;
const WARMUP_CYCLES = 8;
const CHART_LIMIT = 34;

function positiveModulo(value: number, divisor: number) {
  return ((value % divisor) + divisor) % divisor;
}

/**
 * Ideal-diode clamper time-domain model.
 *
 * With the diode OFF:
 *   dVo/dt = dVin/dt - Vo/(R*C)
 *
 * When the ideal diode would be forward biased:
 *   Vo is clamped to 0 V (ideal short circuit).
 *
 * Positive clamper clamps the negative output excursion.
 * Negative clamper clamps the positive output excursion.
 */
function solveClamper(
  peak: number,
  frequency: number,
  resistanceOhms: number,
  capacitanceFarads: number,
  phase: number,
  inputKind: InputKind,
  negative: boolean,
  inputInverted: boolean
): Sample[] {
  const dt = 1 / (frequency * SAMPLES_PER_CYCLE);
  const tau = resistanceOhms * capacitanceFarads;
  const warmupSeconds = WARMUP_CYCLES / frequency;
  const warmupSteps = WARMUP_CYCLES * SAMPLES_PER_CYCLE;
  const displaySteps = Math.ceil(DISPLAY_SECONDS / dt);

  const inputAt = (seconds: number) => {
    const cyclePhase = positiveModulo(frequency * seconds + phase, 1);
    let unit = 0;
    if (inputKind === "square") unit = cyclePhase < 0.5 ? 1 : -1;
    else if (inputKind === "pulse") unit = cyclePhase < 0.25 ? 1 : 0;
    else unit = Math.sin(2 * Math.PI * cyclePhase);
    return peak * unit * (inputInverted ? -1 : 1);
  };

  let output = 0;
  let previousInput = inputAt(-warmupSeconds);
  const samples: Sample[] = [];

  for (let index = 0; index < warmupSteps + displaySteps; index += 1) {
    const seconds = -warmupSeconds + (index + 1) * dt;
    const input = inputAt(seconds);
    const unclamped = output + (input - previousInput) - (output / tau) * dt;

    const diodeOn = negative ? unclamped > 0 : unclamped < 0;
    output = diodeOn ? 0 : unclamped;

    if (seconds >= -1e-12) {
      samples.push({
        x: Math.min(1, seconds / DISPLAY_SECONDS),
        input,
        output,
        diodeOn,
      });
    }
    previousInput = input;
  }

  return samples;
}

export default function DiodeClamperSimulation({ title }: Props) {
  const [negative, setNegative] = useState(/negative\s+(?:diode\s+)?clamper/i.test(title));
  const inputInverted = /negative\s+input/i.test(title);
  const inputKind: InputKind = /square/i.test(title)
    ? "square"
    : /pulse/i.test(title)
      ? "pulse"
      : "sine";

  const [peak, setPeak] = useState(inputKind === "square" ? 12 : 5);
  const [frequency, setFrequency] = useState(1);
  const [resistanceKOhms, setResistanceKOhms] = useState(500);
  const [capacitanceMicrofarads, setCapacitanceMicrofarads] = useState(100);
  const [phase, setPhase] = useState(inputKind === "pulse" ? 0.25 : 0.75);
  const [cursor, setCursor] = useState(0.25);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => setCursor((value) => value >= 0.995 ? 0 : Math.min(1, value + 0.012)), 45);
    return () => window.clearInterval(timer);
  }, [playing]);

  const resistanceOhms = resistanceKOhms * 1000;
  const capacitanceFarads = capacitanceMicrofarads * 1e-6;
  const tauSeconds = resistanceOhms * capacitanceFarads;
  const periodSeconds = 1 / frequency;
  const rcToPeriod = tauSeconds / periodSeconds;
  const samples = useMemo(
    () => solveClamper(
      peak,
      frequency,
      resistanceOhms,
      capacitanceFarads,
      phase,
      inputKind,
      negative,
      inputInverted
    ),
    [peak, frequency, resistanceOhms, capacitanceFarads, phase, inputKind, negative, inputInverted]
  );

  const selectedIndex = Math.min(samples.length - 1, Math.max(0, Math.round(cursor * (samples.length - 1))));
  const selectedSample = samples[selectedIndex] || { x: 0, input: 0, output: 0, diodeOn: false };
  const selectedState = selectedSample.diodeOn;
  const capacitorVoltageAtCursor = selectedSample.input - selectedSample.output;
  const path = (field: "input" | "output") => samples.map((sample, index) => {
    const x = 54 + sample.x * 600;
    const y = 110 - (sample[field] / CHART_LIMIT) * 82;
    return (index === 0 ? "M" : "L") + x.toFixed(2) + " " + y.toFixed(2);
  }).join(" ");

  const waveformName = inputKind === "square"
    ? "Square-wave input"
    : inputKind === "pulse"
      ? "25% duty-cycle pulse train"
      : "Sinusoidal input";
  const dcShift = negative ? -peak : peak;
  const markerX = 54 + selectedSample.x * 600;
  const markerInputY = 110 - (selectedSample.input / CHART_LIMIT) * 82;
  const markerOutputY = 110 - (selectedSample.output / CHART_LIMIT) * 82;
  const expectedRange = negative
    ? "−2Vm to 0 V"
    : "0 to +2Vm";

  return (
    <section className="my-8 rounded-2xl border border-blue-200 bg-white p-4 shadow-sm sm:p-6" aria-label="Ideal diode clamper circuit simulation">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-xs font-bold uppercase tracking-widest text-blue-700">Interactive circuit lab</div>
          <h3 className="mt-1 text-xl font-semibold text-slate-900">{negative ? "Negative" : "Positive"} diode clamper</h3>
          <p className="mt-1 text-sm text-slate-600">Ideal diode · RC transient calculation · local browser execution</p>
        </div>
        <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">Live calculation</span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="rounded-xl bg-slate-50 p-3">
          <div className="mb-2 text-sm font-semibold text-slate-800">Clamper circuit · ideal diode equivalent</div>
          <svg viewBox="0 0 400 250" className="w-full" role="img" aria-label={(negative ? "Negative" : "Positive") + " clamper with series capacitor and parallel diode and load resistor; selected diode state is " + (selectedState ? "short circuit" : "open circuit")}>
            <g fill="none" stroke="#334155" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M54 82 H142 M164 82 H336" />
              <path d="M142 61 V103 M164 61 V103" />
              <path d="M54 82 V112 M54 158 V194 H336" />
              <circle cx="54" cy="135" r="23" fill="#fff" />
              <path d={inputKind === "square" ? "M39 135 H44 V124 H54 V146 H64 V135 H69" : inputKind === "pulse" ? "M39 143 H45 V121 H55 V143 H69" : "M37 135 C42 120 48 120 54 135 S66 150 71 135"} stroke="#2563eb" strokeWidth="2.2"/>
              <path d="M336 82 V104 L326 112 L346 120 L326 128 L346 136 L326 144 L346 152 L336 160 V194" />
              <path d="M218 82 V102 M218 160 V194" />
            </g>

            {selectedState ? (
              <path d="M218 102 V160" stroke="#16a34a" strokeWidth="5" strokeLinecap="round"/>
            ) : (
              <g fill="none" stroke="#334155" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                {negative ? (
                  <><path d="M199 131 L237 131 L218 155 Z" fill="#dbeafe" stroke="#2563eb"/><path d="M198 160 H238"/></>
                ) : (
                  <><path d="M199 155 L237 155 L218 131 Z" fill="#dbeafe" stroke="#2563eb"/><path d="M198 126 H238"/></>
                )}
              </g>
            )}

            <g fill="#1e3a8a" fontSize="12" fontWeight="600">
              <text x="26" y="91">Vin</text>
              <text x="142" y="52">C = {capacitanceMicrofarads} µF</text>
              <text x="244" y="119">D</text>
              <text x="349" y="139">Rₗ</text>
              <text x="314" y="70">Vo</text>
            </g>
            <g fill="#64748b" fontSize="10">
              <text x="13" y="224">Source</text>
              <text x="182" y="224">Ground / reference return</text>
            </g>
            <g stroke="#64748b" strokeWidth="1.4">
              <path d="M336 194 V202 M328 202 H344 M331 207 H341 M334 212 H338"/>
            </g>
          </svg>

          <div className="mt-2 rounded-lg bg-white p-3 text-sm text-slate-700">
            <div className="font-semibold text-slate-900">Diode operating state at selected phase</div>
            <div className="mt-1 flex items-center gap-2">
              <span className={"inline-block h-2.5 w-2.5 rounded-full " + (selectedState ? "bg-emerald-500" : "bg-rose-500")}/>
              {selectedState ? "ON · ideal short-circuit equivalent" : "OFF · ideal open-circuit equivalent"}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 text-xs"><div>Vin = <strong>{selectedSample.input.toFixed(2)} V</strong></div><div>Vo = <strong>{selectedSample.output.toFixed(2)} V</strong></div><div>Vc = <strong>{capacitorVoltageAtCursor.toFixed(2)} V</strong></div><div>Time = <strong>{(cursor * DISPLAY_SECONDS).toFixed(2)} s</strong></div></div>
            <p className="mt-2 text-xs text-slate-500">
              The diode state is calculated by the same piecewise model used for the plotted output, not chosen from the slide title.
            </p>
          </div>
          <div className="mt-3 rounded-lg border border-slate-200 bg-white p-3 text-xs leading-5 text-slate-600">
            τ = RC = <strong>{tauSeconds.toFixed(3)} s</strong><br/>
            Input period T = <strong>{periodSeconds.toFixed(3)} s</strong><br/>
            RC / T = <strong>{rcToPeriod.toFixed(1)}</strong> {rcToPeriod >= 10 ? "(good clamper condition: RC ≫ T)" : "(finite-RC droop is visible; PDF notes RC ≫ T)"}
          </div>
        </div>

        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-semibold text-slate-800">{waveformName} and output</div>
            <div className="flex gap-3 text-xs"><span className="text-blue-700">━ Vin</span><span className="text-rose-600">━ Vo</span></div>
          </div>
          <svg viewBox="0 0 680 230" className="w-full rounded-xl border border-slate-200 bg-slate-50" role="img" aria-label={waveformName + " and computed clamper output with fixed voltage scale"}>
            {[28,69,110,151,192].map((lineY) => <line key={lineY} x1="54" y1={lineY} x2="654" y2={lineY} stroke="#cbd5e1" strokeDasharray="4 4"/>)}
            <line x1="54" y1="110" x2="654" y2="110" stroke="#64748b"/>
            <path d={path("input")} fill="none" stroke="#2563eb" strokeWidth="2.8" strokeLinejoin="round"/>
            <path d={path("output")} fill="none" stroke="#e11d48" strokeWidth="2.8" strokeLinejoin="round"/>
            <text x="4" y="32" fontSize="11" fill="#64748b">+34 V</text>
            <text x="20" y="114" fontSize="11" fill="#64748b">0</text>
            <text x="4" y="194" fontSize="11" fill="#64748b">−34 V</text>
            <text x="580" y="218" fontSize="11" fill="#64748b">Time → (2 s)</text>
          </svg>

          <div className="mt-3 flex items-center gap-3">
            <button type="button" onClick={() => setPlaying((value) => !value)} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">{playing ? "Pause animation" : "Play animation"}</button>
            <button type="button" onClick={() => { setPlaying(false); setCursor(0); }} className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700">Reset</button>
            <span className="text-xs text-slate-500">2-second timeline</span>
          </div>
          <label className="mt-3 block text-sm text-slate-700">Selected time <strong>{(cursor * DISPLAY_SECONDS).toFixed(2)} s</strong><input className="mt-2 w-full accent-blue-600" type="range" min="0" max="1" step="0.002" value={cursor} onChange={(event) => { setPlaying(false); setCursor(Number(event.target.value)); }}/></label>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="text-sm text-slate-700">Clamper polarity<select className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-2 py-2" value={negative ? "negative" : "positive"} onChange={(event) => setNegative(event.target.value === "negative")}><option value="positive">Positive clamper</option><option value="negative">Negative clamper</option></select></label>
            <label className="flex items-center gap-2 self-end rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700"><input type="checkbox" checked={inputInverted} readOnly/> Negative input (from slide title)</label>
            <label className="text-sm text-slate-700">Input peak: <strong>{peak.toFixed(1)} V</strong>
              <input className="mt-2 w-full accent-blue-600" type="range" min="1" max="15" step="0.5" value={peak} onChange={(event) => setPeak(Number(event.target.value))}/>
            </label>
            <label className="text-sm text-slate-700">Frequency: <strong>{frequency.toFixed(1)} Hz</strong>
              <input className="mt-2 w-full accent-blue-600" type="range" min="0.5" max="5" step="0.5" value={frequency} onChange={(event) => setFrequency(Number(event.target.value))}/>
            </label>
            <label className="text-sm text-slate-700">Load resistance: <strong>{resistanceKOhms} kΩ</strong>
              <input className="mt-2 w-full accent-blue-600" type="range" min="10" max="500" step="10" value={resistanceKOhms} onChange={(event) => setResistanceKOhms(Number(event.target.value))}/>
            </label>
            <label className="text-sm text-slate-700">Capacitance: <strong>{capacitanceMicrofarads} µF</strong>
              <input className="mt-2 w-full accent-blue-600" type="range" min="1" max="100" step="1" value={capacitanceMicrofarads} onChange={(event) => setCapacitanceMicrofarads(Number(event.target.value))}/>
            </label>
          </div>

          <label className="mt-3 block text-sm text-slate-700">Input phase at left edge: <strong>{Math.round(phase * 100)}%</strong>
            <input className="mt-2 w-full accent-blue-600" type="range" min="0" max="0.99" step="0.01" value={phase} onChange={(event) => setPhase(Number(event.target.value))}/>
          </label>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-lg bg-blue-50 p-3"><div className="text-xs text-blue-700">Input peak</div><div className="text-lg font-bold text-blue-950">±{peak.toFixed(1)} V</div></div>
            <div className="rounded-lg bg-rose-50 p-3"><div className="text-xs text-rose-700">Ideal DC shift</div><div className="text-lg font-bold text-rose-950">{dcShift > 0 ? "+" : ""}{dcShift.toFixed(1)} V</div></div>
            <div className="col-span-2 rounded-lg bg-slate-50 p-3"><div className="text-xs text-slate-600">Expected steady-state output range (large RC)</div><div className="text-lg font-bold text-slate-900">{expectedRange}</div></div>
          </div>
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-slate-700">
        <strong className="text-slate-900">What to notice:</strong>{" "}
        {negative
          ? "Negative clamper: the positive input peak is clamped near 0 V. The remaining waveform is shifted downward."
          : "Positive clamper: the negative input peak is clamped near 0 V. The remaining waveform is shifted upward."}
        {" "}Changing Vm changes the plotted amplitude; changing frequency changes the number of cycles in the fixed 2-second window; changing R or C changes the capacitor discharge between diode-conduction intervals.
      </div>
      <p className="mt-2 text-xs text-slate-500">
        Model scope: ideal diode with piecewise ON = short / OFF = open and an RC load. It excludes finite diode forward drop, reverse leakage, junction capacitance and Zener breakdown; it is an educational ideal-diode transient approximation, not SPICE.
      </p>
    </section>
  );
}
