"use client";

import { useEffect, useRef, useState } from "react";
import {
  CloudRain,
  Coffee,
  Headphones,
  Music,
  Radio,
  Sparkles,
  Volume2,
  VolumeX,
  Waves,
} from "lucide-react";

type ChannelId = "white" | "rain" | "cafe" | "lofi" | "piano" | "brainwave" | "eightd";

const CHANNELS: Array<{
  id: ChannelId;
  name: string;
  desc: string;
  icon: typeof Music;
  defaultVol: number;
  tier?: "supreme";
}> = [
  { id: "white", name: "White Noise", desc: "Balanced static mask", icon: Radio, defaultVol: 0 },
  { id: "rain", name: "Rain", desc: "Soft filtered rainfall", icon: CloudRain, defaultVol: 35 },
  { id: "cafe", name: "Cafe", desc: "Warm low-mid ambience", icon: Coffee, defaultVol: 0 },
  { id: "lofi", name: "Lofi Pad", desc: "Gentle warm drone", icon: Headphones, defaultVol: 0 },
  { id: "piano", name: "Soft Piano", desc: "Subtle harmonic tone", icon: Music, defaultVol: 0 },
  { id: "brainwave", name: "Brainwave (40 Hz)", desc: "Gamma focus binaural beat", icon: Waves, defaultVol: 0, tier: "supreme" },
  { id: "eightd", name: "8D Panner", desc: "Auto-panning stereo motion", icon: Sparkles, defaultVol: 0 },
];

function createNoiseBuffer(ctx: AudioContext, seconds = 2): AudioBuffer {
  const length = ctx.sampleRate * seconds;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

export default function AmbientEngine({ allowSupreme = false }: { allowSupreme?: boolean }) {
  const [playing, setPlaying] = useState(false);
  const [volumes, setVolumes] = useState<Record<ChannelId, number>>(() =>
    CHANNELS.reduce((acc, ch) => {
      acc[ch.id] = ch.defaultVol;
      return acc;
    }, {} as Record<ChannelId, number>)
  );

  const ctxRef = useRef<AudioContext | null>(null);
  const gainsRef = useRef<Partial<Record<ChannelId, GainNode>>>({});
  const pannerRef = useRef<StereoPannerNode | null>(null);
  const panRafRef = useRef<number | null>(null);

  function ensureGraph() {
    if (ctxRef.current) return ctxRef.current;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    ctxRef.current = ctx;

    const panner = ctx.createStereoPanner();
    panner.connect(ctx.destination);
    pannerRef.current = panner;

    const noiseBuffer = createNoiseBuffer(ctx, 3);

    // White noise
    const whiteSrc = ctx.createBufferSource();
    whiteSrc.buffer = noiseBuffer;
    whiteSrc.loop = true;
    const whiteGain = ctx.createGain();
    whiteGain.gain.value = 0;
    whiteSrc.connect(whiteGain).connect(panner);
    whiteSrc.start();
    gainsRef.current.white = whiteGain;

    // Rain (bandpass noise)
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = noiseBuffer;
    rainSrc.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = "bandpass";
    rainFilter.frequency.value = 900;
    rainFilter.Q.value = 0.6;
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    rainSrc.connect(rainFilter).connect(rainGain).connect(panner);
    rainSrc.start();
    gainsRef.current.rain = rainGain;

    // Cafe (lowpass warm noise)
    const cafeSrc = ctx.createBufferSource();
    cafeSrc.buffer = noiseBuffer;
    cafeSrc.loop = true;
    const cafeFilter = ctx.createBiquadFilter();
    cafeFilter.type = "lowpass";
    cafeFilter.frequency.value = 340;
    const cafeGain = ctx.createGain();
    cafeGain.gain.value = 0;
    cafeSrc.connect(cafeFilter).connect(cafeGain).connect(panner);
    cafeSrc.start();
    gainsRef.current.cafe = cafeGain;

    // Lofi warm pad chord
    const lofiGain = ctx.createGain();
    lofiGain.gain.value = 0;
    [130.81, 164.81, 196.0].forEach((freq) => {
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.value = freq;
      const filt = ctx.createBiquadFilter();
      filt.type = "lowpass";
      filt.frequency.value = 420;
      osc.connect(filt).connect(lofiGain);
      osc.start();
    });
    lofiGain.connect(panner);
    gainsRef.current.lofi = lofiGain;

    // Soft piano harmonic sine
    const pianoGain = ctx.createGain();
    pianoGain.gain.value = 0;
    [261.63, 329.63].forEach((freq) => {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq;
      osc.connect(pianoGain);
      osc.start();
    });
    pianoGain.connect(panner);
    gainsRef.current.piano = pianoGain;

    // Brainwave binaural 40Hz (200Hz L / 240Hz R)
    const bwGain = ctx.createGain();
    bwGain.gain.value = 0;
    const oscL = ctx.createOscillator();
    const oscR = ctx.createOscillator();
    oscL.frequency.value = 200;
    oscR.frequency.value = 240;
    const panL = ctx.createStereoPanner();
    const panR = ctx.createStereoPanner();
    panL.pan.value = -1;
    panR.pan.value = 1;
    oscL.connect(panL).connect(bwGain);
    oscR.connect(panR).connect(bwGain);
    bwGain.connect(ctx.destination);
    oscL.start();
    oscR.start();
    gainsRef.current.brainwave = bwGain;

    return ctx;
  }

  useEffect(() => {
    if (!playing) {
      if (panRafRef.current) cancelAnimationFrame(panRafRef.current);
      if (ctxRef.current?.state === "running") {
        void ctxRef.current.suspend();
      }
      return;
    }

    const ctx = ensureGraph();
    if (!ctx) return;
    void ctx.resume();

    const now = ctx.currentTime;
    CHANNELS.forEach((ch) => {
      if (ch.id === "eightd") return;
      const gain = gainsRef.current[ch.id];
      if (!gain) return;
      const locked = ch.tier === "supreme" && !allowSupreme;
      const scale = ch.id === "white" || ch.id === "rain" || ch.id === "cafe" ? 0.18 : 0.04;
      const target = locked ? 0 : (volumes[ch.id] / 100) * scale;
      gain.gain.setTargetAtTime(target, now, 0.12);
    });

    if (volumes.eightd <= 0) {
      if (pannerRef.current) pannerRef.current.pan.value = 0;
      return;
    }

    const tickPan = () => {
      if (pannerRef.current && ctxRef.current) {
        const depth = volumes.eightd / 100;
        pannerRef.current.pan.value = Math.sin(ctxRef.current.currentTime * 0.6) * depth;
      }
      panRafRef.current = requestAnimationFrame(tickPan);
    };
    panRafRef.current = requestAnimationFrame(tickPan);

    return () => {
      if (panRafRef.current) cancelAnimationFrame(panRafRef.current);
    };
  }, [playing, volumes, allowSupreme]);

  function togglePlayback() {
    if (!playing) {
      const ctx = ensureGraph();
      if (ctx) void ctx.resume();
    }
    setPlaying((p) => !p);
  }

  useEffect(() => {
    return () => {
      if (panRafRef.current) cancelAnimationFrame(panRafRef.current);
      if (ctxRef.current) {
        void ctxRef.current.close().catch(() => {});
        ctxRef.current = null;
      }
    };
  }, []);

  return (
    <section
      className="tx-card p-5"
      aria-label="Focus audio library"
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold">Focus audio</h3>
          <p className="mt-0.5 text-[11px]" style={{ color: "var(--muted)" }}>
            Synthesized locally via Web Audio API. No external audio URLs.
          </p>
        </div>
        <button
          type="button"
          onClick={togglePlayback}
          aria-pressed={playing}
          aria-label={playing ? "Mute focus audio" : "Play focus audio"}
          className="flex h-10 w-10 items-center justify-center rounded-xl border transition-colors hover:bg-[var(--surface-hover)]"
          style={{
            borderColor: playing ? "var(--primary)" : "var(--border)",
            color: playing ? "var(--primary)" : "var(--text)",
          }}
        >
          {playing ? <Volume2 size={17} /> : <VolumeX size={17} />}
        </button>
      </div>

      <div className="mt-4 space-y-3.5">
        {CHANNELS.map((ch) => {
          const Icon = ch.icon;
          const locked = ch.tier === "supreme" && !allowSupreme;
          return (
            <div key={ch.id} className={locked ? "opacity-55" : ""}>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 font-medium">
                  <Icon size={14} style={{ color: "var(--primary)" }} />
                  {ch.name}
                  {ch.tier === "supreme" && (
                    <span
                      className="rounded border px-1.5 py-0.5 text-[9px] uppercase"
                      style={{ borderColor: "var(--border)", color: "var(--muted)" }}
                    >
                      Supreme
                    </span>
                  )}
                </span>
                <span className="tabular-nums text-[11px]" style={{ color: "var(--muted)" }}>
                  {locked ? "Locked" : `${volumes[ch.id]}%`}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                disabled={locked}
                value={volumes[ch.id]}
                onChange={(e) =>
                  setVolumes((prev) => ({ ...prev, [ch.id]: Number(e.target.value) }))
                }
                aria-label={`${ch.name} volume`}
                className="w-full cursor-pointer accent-[var(--primary)]"
              />
            </div>
          );
        })}
      </div>
    </section>
  );
}