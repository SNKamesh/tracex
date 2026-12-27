import React, { useCallback, useEffect, useRef, useState } from "react";

interface TraceXIntroProps {
  onComplete: () => void;
  readyToExit?: boolean;
}

const TOTAL_SEQUENCE_MS = 4500;
const REDUCED_MOTION_MS = 850;
const EXIT_DURATION_MS = 520;

type RailDef = {
  id: "nw" | "sw" | "ne" | "se";
  d: string;
  sub: string;
  delay: string;
  nodes: readonly { cx: number; cy: number; d: string }[];
};

const DESKTOP_TRACE_RAILS: readonly RailDef[] = [
  {
    id: "nw",
    d: "M 40 132 L 264 132 L 352 220 L 496 220 L 568 292 L 600 340",
    sub: "M 136 68 L 288 68 L 376 156 L 456 156 L 548 248",
    delay: "0.34s",
    nodes: [
      { cx: 264, cy: 132, d: "0.78s" },
      { cx: 496, cy: 220, d: "1.18s" },
    ],
  },
  {
    id: "sw",
    d: "M 40 548 L 264 548 L 352 460 L 496 460 L 568 388 L 600 340",
    sub: "M 136 612 L 288 612 L 376 524 L 456 524 L 548 432",
    delay: "0.42s",
    nodes: [
      { cx: 264, cy: 548, d: "0.86s" },
      { cx: 496, cy: 460, d: "1.26s" },
    ],
  },
  {
    id: "ne",
    d: "M 1160 132 L 936 132 L 848 220 L 704 220 L 632 292 L 600 340",
    sub: "M 1064 68 L 912 68 L 824 156 L 744 156 L 652 248",
    delay: "0.38s",
    nodes: [
      { cx: 936, cy: 132, d: "0.82s" },
      { cx: 704, cy: 220, d: "1.22s" },
    ],
  },
  {
    id: "se",
    d: "M 1160 548 L 936 548 L 848 460 L 704 460 L 632 388 L 600 340",
    sub: "M 1064 612 L 912 612 L 824 524 L 744 524 L 652 432",
    delay: "0.46s",
    nodes: [
      { cx: 936, cy: 548, d: "0.90s" },
      { cx: 704, cy: 460, d: "1.30s" },
    ],
  },
];

const MOBILE_TRACE_RAILS: readonly RailDef[] = [
  {
    id: "nw",
    d: "M 40 120 L 40 208 L 128 296 L 128 328 L 220 420",
    sub: "M 92 78 L 92 184 L 168 260 L 168 318 L 204 354",
    delay: "0.34s",
    nodes: [
      { cx: 40, cy: 208, d: "0.78s" },
      { cx: 128, cy: 328, d: "1.18s" },
    ],
  },
  {
    id: "sw",
    d: "M 40 720 L 40 632 L 128 544 L 128 512 L 220 420",
    sub: "M 92 762 L 92 656 L 168 580 L 168 522 L 204 486",
    delay: "0.42s",
    nodes: [
      { cx: 40, cy: 632, d: "0.86s" },
      { cx: 128, cy: 512, d: "1.26s" },
    ],
  },
  {
    id: "ne",
    d: "M 400 120 L 400 208 L 312 296 L 312 328 L 220 420",
    sub: "M 348 78 L 348 184 L 272 260 L 272 318 L 236 354",
    delay: "0.38s",
    nodes: [
      { cx: 400, cy: 208, d: "0.82s" },
      { cx: 312, cy: 328, d: "1.22s" },
    ],
  },
  {
    id: "se",
    d: "M 400 720 L 400 632 L 312 544 L 312 512 L 220 420",
    sub: "M 348 762 L 348 656 L 272 580 L 272 522 L 236 486",
    delay: "0.46s",
    nodes: [
      { cx: 400, cy: 632, d: "0.90s" },
      { cx: 312, cy: 512, d: "1.30s" },
    ],
  },
];

type VectorSceneConfig = {
  className: string;
  idPrefix: string;
  viewBox: string;
  preserveAspectRatio: string;
  cx: number;
  cy: number;
  rings: readonly [number, number, number];
  impactR: number;
  glintHalfX: number;
  glintHalfY: number;
  rails: readonly RailDef[];
};

const DESKTOP_SCENE: VectorSceneConfig = {
  className: "txi-svg txi-svg-desktop",
  idPrefix: "txi-d",
  viewBox: "0 0 1200 680",
  preserveAspectRatio: "xMidYMid slice",
  cx: 600,
  cy: 340,
  rings: [146, 102, 124],
  impactR: 34,
  glintHalfX: 190,
  glintHalfY: 120,
  rails: DESKTOP_TRACE_RAILS,
};

const MOBILE_SCENE: VectorSceneConfig = {
  className: "txi-svg txi-svg-portrait",
  idPrefix: "txi-m",
  viewBox: "0 0 440 840",
  preserveAspectRatio: "xMidYMid meet",
  cx: 220,
  cy: 420,
  rings: [126, 88, 107],
  impactR: 30,
  glintHalfX: 148,
  glintHalfY: 120,
  rails: MOBILE_TRACE_RAILS,
};

const VECTOR_SCENES: readonly VectorSceneConfig[] = [DESKTOP_SCENE, MOBILE_SCENE];

export default function TraceXIntro({
  onComplete,
  readyToExit = true,
}: TraceXIntroProps) {
  const [reducedMotion, setReducedMotion] = useState(false);
  const [started, setStarted] = useState(false);
  const [waitingForAuth, setWaitingForAuth] = useState(false);
  const [exiting, setExiting] = useState(false);

  const completedRef = useRef(false);
  const sequenceDoneRef = useRef(false);
  const readyRef = useRef(readyToExit);
  const onCompleteRef = useRef(onComplete);
  const sequenceTimerRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);

  readyRef.current = readyToExit;
  onCompleteRef.current = onComplete;

  const clearSequenceTimer = useCallback(() => {
    if (sequenceTimerRef.current !== null) {
      window.clearTimeout(sequenceTimerRef.current);
      sequenceTimerRef.current = null;
    }
  }, []);

  const clearExitTimer = useCallback(() => {
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
  }, []);

  const triggerExit = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    clearSequenceTimer();
    setWaitingForAuth(false);
    setExiting(true);
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = null;
      onCompleteRef.current();
    }, EXIT_DURATION_MS);
  }, [clearSequenceTimer]);

  const handleSkip = useCallback(() => {
    if (sequenceDoneRef.current || completedRef.current) return;
    sequenceDoneRef.current = true;
    clearSequenceTimer();
    if (readyRef.current) {
      triggerExit();
    } else {
      setWaitingForAuth(true);
    }
  }, [clearSequenceTimer, triggerExit]);

  useEffect(() => {
    if (readyToExit && sequenceDoneRef.current && !completedRef.current) {
      triggerExit();
    }
  }, [readyToExit, triggerExit]);

  useEffect(() => {
    completedRef.current = false;
    sequenceDoneRef.current = false;
    setWaitingForAuth(false);
    setExiting(false);

    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const prefersReduced = Boolean(mq?.matches);
    setReducedMotion(prefersReduced);
    setStarted(true);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (event.key === "Escape") {
        event.preventDefault();
        handleSkip();
        return;
      }
      if (event.key === "Enter" || event.key === " ") {
        const target = event.target as HTMLElement | null;
        if (target?.closest("button, a, input, select, textarea")) return;
        event.preventDefault();
        handleSkip();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    const waitMs = prefersReduced ? REDUCED_MOTION_MS : TOTAL_SEQUENCE_MS;
    sequenceTimerRef.current = window.setTimeout(() => {
      sequenceTimerRef.current = null;
      sequenceDoneRef.current = true;
      if (readyRef.current) {
        triggerExit();
      } else {
        setWaitingForAuth(true);
      }
    }, waitMs);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      clearSequenceTimer();
      clearExitTimer();
    };
  }, [clearExitTimer, clearSequenceTimer, handleSkip, triggerExit]);

  const modeClass = !started
    ? "txi-idle"
    : reducedMotion || waitingForAuth
      ? "txi-reduced"
      : "txi-play";

  return (
    <main
      className={`txi-root ${modeClass} ${exiting ? "txi-exit" : ""}`}
      aria-label="TraceX startup introduction"
      role="region"
    >
      {/* Calibrated AMOLED spatial grid and datum axes */}
      <div className="txi-grid-layer" aria-hidden="true">
        <div className="txi-grid-minor" />
        <div className="txi-grid-major" />
        <div className="txi-axis-h" />
        <div className="txi-axis-v" />
        <div className="txi-core-bloom" />
      </div>

      {/* Corner viewport registration brackets */}
      <div className="txi-reticle txi-reticle-tl" aria-hidden="true" />
      <div className="txi-reticle txi-reticle-tr" aria-hidden="true" />
      <div className="txi-reticle txi-reticle-bl" aria-hidden="true" />
      <div className="txi-reticle txi-reticle-br" aria-hidden="true" />

      {/* Optical vector trace engine (landscape & portrait tuned) */}
      <div className="txi-vector-stage" aria-hidden="true">
        {VECTOR_SCENES.map((scene) => {
          const { idPrefix, cx, cy, rings, rails } = scene;
          return (
            <svg
              key={idPrefix}
              className={scene.className}
              viewBox={scene.viewBox}
              preserveAspectRatio={scene.preserveAspectRatio}
              fill="none"
            >
              <defs>
                <linearGradient id={`${idPrefix}-pulse-nw`} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#22D3EE" stopOpacity="0" />
                  <stop offset="68%" stopColor="#22D3EE" stopOpacity="0.9" />
                  <stop offset="100%" stopColor="#FFFFFF" stopOpacity="1" />
                </linearGradient>
                <linearGradient id={`${idPrefix}-pulse-ne`} x1="100%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#22D3EE" stopOpacity="0" />
                  <stop offset="68%" stopColor="#22D3EE" stopOpacity="0.9" />
                  <stop offset="100%" stopColor="#FFFFFF" stopOpacity="1" />
                </linearGradient>
                <linearGradient id={`${idPrefix}-pulse-sw`} x1="0%" y1="100%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#22D3EE" stopOpacity="0" />
                  <stop offset="68%" stopColor="#22D3EE" stopOpacity="0.9" />
                  <stop offset="100%" stopColor="#FFFFFF" stopOpacity="1" />
                </linearGradient>
                <linearGradient id={`${idPrefix}-pulse-se`} x1="100%" y1="100%" x2="0%" y2="0%">
                  <stop offset="0%" stopColor="#22D3EE" stopOpacity="0" />
                  <stop offset="68%" stopColor="#22D3EE" stopOpacity="0.9" />
                  <stop offset="100%" stopColor="#FFFFFF" stopOpacity="1" />
                </linearGradient>
                <filter id={`${idPrefix}-soft-bloom`} x="-30%" y="-30%" width="160%" height="160%">
                  <feGaussianBlur stdDeviation="2.6" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
                <radialGradient id={`${idPrefix}-origin-glow`} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
                  <stop offset="28%" stopColor="#22D3EE" stopOpacity="0.48" />
                  <stop offset="100%" stopColor="#22D3EE" stopOpacity="0" />
                </radialGradient>
              </defs>

              <g transform={`translate(${cx} ${cy})`}>
                <g className="txi-rings">
                  <circle className="txi-ring txi-ring-outer" r={rings[0]} />
                  <circle className="txi-ring txi-ring-mid" r={rings[1]} />
                  <circle className="txi-ring txi-ring-ticks" r={rings[2]} />
                </g>
              </g>

              {rails.map((rail) => (
                <g key={rail.id} style={{ "--d": rail.delay } as React.CSSProperties}>
                  <path d={rail.sub} className="txi-guide-sub" pathLength={1} />
                  <path d={rail.d} className="txi-guide-main" pathLength={1} />
                  <path
                    d={rail.d}
                    className="txi-signal-glow"
                    stroke={`url(#${idPrefix}-pulse-${rail.id})`}
                    filter={`url(#${idPrefix}-soft-bloom)`}
                    pathLength={1}
                  />
                  <path
                    d={rail.d}
                    className="txi-signal-core"
                    stroke={`url(#${idPrefix}-pulse-${rail.id})`}
                    pathLength={1}
                  />
                  {rail.nodes.map((node, idx) => (
                    <circle
                      key={`${rail.id}-${idx}`}
                      cx={node.cx}
                      cy={node.cy}
                      r={2.5}
                      className="txi-node"
                      style={{ "--nd": node.d } as React.CSSProperties}
                    />
                  ))}
                </g>
              ))}

              <circle
                className="txi-impact-core"
                cx={cx}
                cy={cy}
                r={scene.impactR}
                fill={`url(#${idPrefix}-origin-glow)`}
              />
              <line
                className="txi-glint-h"
                x1={cx - scene.glintHalfX}
                y1={cy}
                x2={cx + scene.glintHalfX}
                y2={cy}
              />
              <line
                className="txi-glint-v"
                x1={cx}
                y1={cy - scene.glintHalfY}
                x2={cx}
                y2={cy + scene.glintHalfY}
              />
            </svg>
          );
        })}
      </div>

      {/* Centered Identity Lockup: Trace + Cap-Height Precision X */}
      <div className="txi-lockup-layer">
        <div className="txi-lockup">
          <h1 className="txi-wordmark-row" aria-label="TraceX">
            <span className="txi-trace-mask" aria-hidden="true">
              <span className="txi-trace-text">Trace</span>
            </span>

            <span className="txi-x-slot" aria-hidden="true">
              <svg className="txi-x-mark" viewBox="14 14 72 72" fill="none">
                <defs>
                  <linearGradient id="txi-x-rail-a" x1="12%" y1="10%" x2="88%" y2="90%">
                    <stop offset="0%" stopColor="#FFFFFF" />
                    <stop offset="55%" stopColor="#E0F7FC" />
                    <stop offset="100%" stopColor="#22D3EE" />
                  </linearGradient>
                  <linearGradient id="txi-x-rail-b" x1="88%" y1="10%" x2="12%" y2="90%">
                    <stop offset="0%" stopColor="#22D3EE" />
                    <stop offset="50%" stopColor="#FFFFFF" />
                    <stop offset="100%" stopColor="#67E8F9" />
                  </linearGradient>
                </defs>
                <path
                  className="txi-x-arm-a"
                  d="M 14 14 L 31 14 L 86 86 L 69 86 Z"
                  fill="url(#txi-x-rail-a)"
                />
                <path
                  className="txi-x-arm-b"
                  d="M 86 14 L 69 14 L 14 86 L 31 86 Z"
                  fill="url(#txi-x-rail-b)"
                />
                <path
                  className="txi-x-facet"
                  d="M 50 38 L 62 50 L 50 62 L 38 50 Z"
                  fill="#000000"
                  fillOpacity="0.38"
                />
              </svg>
            </span>
          </h1>

          <div className="txi-baseline" aria-hidden="true" />
          <p className="txi-tagline">
            <span>SIGNAL</span>
            <span className="txi-dot" aria-hidden="true" />
            <span>TRACE</span>
            <span className="txi-dot" aria-hidden="true" />
            <span>CLARITY</span>
          </p>
        </div>
      </div>

      {/* Discreet accessible skip affordance cleared well inside corner reticles */}
      <button
        type="button"
        onClick={handleSkip}
        disabled={exiting || waitingForAuth}
        aria-busy={waitingForAuth && !exiting}
        className="txi-skip"
        aria-label={waitingForAuth ? "Waiting for account status" : "Skip intro animation"}
      >
        {waitingForAuth && !exiting ? (
          "Entering"
        ) : (
          <>
            Skip
            <span className="txi-skip-key" aria-hidden="true">
              Esc
            </span>
          </>
        )}
      </button>
      <span className="txi-sr-only" role="status" aria-live="polite">
        {waitingForAuth && !exiting ? "Signing you in, please wait." : ""}
      </span>

      <style jsx>{`
        .txi-root {
          position: fixed;
          inset: 0;
          width: 100vw;
          height: 100dvh;
          z-index: 9999;
          overflow: hidden;
          background: #000000;
          color: #f8fafc;
          font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont,
            "Segoe UI", sans-serif;
          user-select: none;
          isolation: isolate;
          transition:
            opacity ${EXIT_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1),
            transform ${EXIT_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1),
            filter ${EXIT_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1);
          will-change: opacity, transform;
        }

        .txi-exit {
          opacity: 0;
          transform: scale(1.018);
          filter: blur(4px);
          pointer-events: none;
        }

        .txi-grid-layer {
          position: absolute;
          inset: 0;
          pointer-events: none;
          mask-image: radial-gradient(
            ellipse 68% 64% at 50% 50%,
            rgba(0, 0, 0, 1) 0%,
            rgba(0, 0, 0, 0.55) 52%,
            transparent 100%
          );
          -webkit-mask-image: radial-gradient(
            ellipse 68% 64% at 50% 50%,
            rgba(0, 0, 0, 1) 0%,
            rgba(0, 0, 0, 0.55) 52%,
            transparent 100%
          );
        }

        .txi-grid-minor {
          position: absolute;
          inset: 0;
          opacity: 0;
          background-image:
            linear-gradient(rgba(255, 255, 255, 0.032) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255, 255, 255, 0.032) 1px, transparent 1px);
          background-size: 48px 48px;
          background-position: center center;
        }

        .txi-grid-major {
          position: absolute;
          inset: 0;
          opacity: 0;
          background-image:
            linear-gradient(rgba(255, 255, 255, 0.062) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255, 255, 255, 0.062) 1px, transparent 1px);
          background-size: 192px 192px;
          background-position: center center;
        }

        .txi-axis-h,
        .txi-axis-v {
          position: absolute;
          opacity: 0;
        }

        .txi-axis-h {
          left: 0;
          right: 0;
          top: 50%;
          height: 1px;
          background: linear-gradient(
            90deg,
            transparent,
            rgba(255, 255, 255, 0.14) 50%,
            transparent
          );
          transform: scaleX(0);
        }

        .txi-axis-v {
          top: 0;
          bottom: 0;
          left: 50%;
          width: 1px;
          background: linear-gradient(
            180deg,
            transparent,
            rgba(255, 255, 255, 0.14) 50%,
            transparent
          );
          transform: scaleY(0);
        }

        .txi-core-bloom {
          position: absolute;
          left: 50%;
          top: 50%;
          width: min(620px, 90vw);
          height: min(420px, 60vh);
          transform: translate(-50%, -50%);
          border-radius: 999px;
          opacity: 0;
          background: radial-gradient(
            ellipse at center,
            rgba(34, 211, 238, 0.13) 0%,
            rgba(34, 211, 238, 0.04) 42%,
            transparent 72%
          );
        }

        .txi-reticle {
          position: absolute;
          width: 14px;
          height: 14px;
          border-color: rgba(255, 255, 255, 0.22);
          border-style: solid;
          border-width: 0;
          opacity: 0;
          pointer-events: none;
        }
        .txi-reticle-tl { top: 20px; left: 20px; border-top-width: 1px; border-left-width: 1px; }
        .txi-reticle-tr { top: 20px; right: 20px; border-top-width: 1px; border-right-width: 1px; }
        .txi-reticle-bl { bottom: 20px; left: 20px; border-bottom-width: 1px; border-left-width: 1px; }
        .txi-reticle-br { bottom: 20px; right: 20px; border-bottom-width: 1px; border-right-width: 1px; }

        .txi-vector-stage {
          position: absolute;
          inset: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          pointer-events: none;
        }

        .txi-svg {
          width: 100%;
          height: 100%;
        }

        .txi-svg-portrait {
          display: none;
        }

        .txi-rings {
          transform-box: fill-box;
          transform-origin: center;
          opacity: 0;
        }

        .txi-ring { fill: none; stroke: rgba(255, 255, 255, 0.08); stroke-width: 0.75; }
        .txi-ring-outer { stroke-dasharray: 6 10; }
        .txi-ring-mid { stroke: rgba(34, 211, 238, 0.16); }
        .txi-ring-ticks { stroke-dasharray: 1 18; stroke-width: 3; stroke: rgba(255, 255, 255, 0.12); }

        .txi-guide-main {
          stroke: rgba(255, 255, 255, 0.085);
          stroke-width: 1;
          stroke-dasharray: 1;
          stroke-dashoffset: 1;
        }

        .txi-guide-sub {
          stroke: rgba(255, 255, 255, 0.045);
          stroke-width: 0.75;
          stroke-dasharray: 1;
          stroke-dashoffset: 1;
        }

        .txi-signal-glow {
          stroke-width: 3.2;
          stroke-linecap: round;
          stroke-dasharray: 0.18 1.2;
          stroke-dashoffset: 1.05;
          opacity: 0;
        }

        .txi-signal-core {
          stroke-width: 1.5;
          stroke-linecap: round;
          stroke-dasharray: 0.14 1.2;
          stroke-dashoffset: 1.05;
          opacity: 0;
        }

        .txi-node {
          fill: #ffffff;
          opacity: 0;
          transform-box: fill-box;
          transform-origin: center;
        }

        .txi-impact-core {
          opacity: 0;
          transform-box: fill-box;
          transform-origin: center;
        }

        .txi-glint-h,
        .txi-glint-v {
          stroke: #a5f3fc;
          stroke-width: 1;
          opacity: 0;
          transform-box: fill-box;
          transform-origin: center;
        }

        .txi-lockup-layer {
          position: absolute;
          inset: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 0 24px;
          pointer-events: none;
        }

        .txi-lockup {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
        }

        .txi-wordmark-row {
          margin: 0;
          font-size: inherit;
          font-weight: inherit;
          line-height: inherit;
          display: flex;
          align-items: baseline;
          justify-content: center;
          gap: clamp(3px, 0.45vw, 7px);
        }

        .txi-trace-mask {
          display: inline-block;
          overflow: hidden;
          padding-right: 0.03em;
          clip-path: inset(0 0 0 100%);
        }

        .txi-trace-text {
          display: inline-block;
          font-size: clamp(46px, 7.6vw, 96px);
          font-weight: 600;
          line-height: 0.92;
          letter-spacing: -0.055em;
          color: #f8fafc;
          transform: translateX(18%);
          opacity: 0;
        }

        .txi-x-slot {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: clamp(33px, 5.45vw, 69px);
          height: clamp(33px, 5.45vw, 69px);
          flex-shrink: 0;
          transform: translateX(calc(-50% - clamp(26px, 4.4vw, 56px)));
          opacity: 0;
        }

        .txi-x-mark {
          width: 100%;
          height: 100%;
          display: block;
        }

        .txi-x-arm-a,
        .txi-x-arm-b {
          transform-box: view-box;
          transform-origin: 50px 50px;
          opacity: 0;
        }

        .txi-x-facet { opacity: 0; }

        .txi-baseline {
          margin-top: clamp(18px, 2.2vw, 26px);
          width: clamp(160px, 28vw, 310px);
          height: 1px;
          background: linear-gradient(
            90deg,
            transparent,
            rgba(34, 211, 238, 0.55) 28%,
            rgba(255, 255, 255, 0.48) 50%,
            rgba(34, 211, 238, 0.55) 72%,
            transparent
          );
          transform: scaleX(0);
          opacity: 0;
        }

        .txi-tagline {
          margin: 14px 0 0;
          display: flex;
          align-items: center;
          gap: 12px;
          font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
          font-size: clamp(9px, 1vw, 11px);
          font-weight: 500;
          letter-spacing: 0.28em;
          color: rgba(248, 250, 252, 0.48);
          opacity: 0;
          transform: translateY(6px);
        }

        .txi-dot {
          width: 3px;
          height: 3px;
          border-radius: 999px;
          background: rgba(34, 211, 238, 0.72);
        }

        .txi-skip {
          position: fixed;
          right: 40px;
          bottom: 36px;
          z-index: 20;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          border-radius: 999px;
          background: rgba(0, 0, 0, 0.65);
          padding: 6px 12px;
          font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
          font-size: 10px;
          letter-spacing: 0.12em;
          text-transform: uppercase;
          color: rgba(248, 250, 252, 0.58);
          cursor: pointer;
          transition: color 160ms ease, border-color 160ms ease;
        }

        .txi-skip:hover,
        .txi-skip:focus-visible {
          color: #f8fafc;
          border-color: rgba(34, 211, 238, 0.52);
          outline: none;
        }

        .txi-skip:disabled {
          cursor: wait;
          opacity: 0.65;
        }

        .txi-skip-key {
          border: 1px solid rgba(255, 255, 255, 0.14);
          border-radius: 4px;
          padding: 1px 4px;
          font-size: 9px;
          color: rgba(248, 250, 252, 0.42);
        }

        .txi-sr-only {
          position: absolute;
          width: 1px;
          height: 1px;
          padding: 0;
          margin: -1px;
          overflow: hidden;
          clip-path: inset(50%);
          white-space: nowrap;
          border: 0;
        }

        /* ── Play sequence ── */
        .txi-play .txi-grid-minor {
          animation: txi-fade-grid 0.9s cubic-bezier(0.22, 1, 0.36, 1) 0.08s forwards,
            txi-dim-grid 1.1s ease 2.9s forwards;
        }
        .txi-play .txi-grid-major {
          animation: txi-fade-grid 1.0s cubic-bezier(0.22, 1, 0.36, 1) 0.12s forwards,
            txi-dim-grid 1.1s ease 2.9s forwards;
        }
        .txi-play .txi-axis-h {
          animation: txi-axis-x 0.85s cubic-bezier(0.16, 1, 0.3, 1) 0.1s forwards,
            txi-fade-out 0.9s ease 2.55s forwards;
        }
        .txi-play .txi-axis-v {
          animation: txi-axis-y 0.85s cubic-bezier(0.16, 1, 0.3, 1) 0.1s forwards,
            txi-fade-out 0.9s ease 2.55s forwards;
        }
        .txi-play .txi-reticle { animation: txi-fade-in 0.6s ease 0.2s forwards; }
        .txi-play .txi-core-bloom { animation: txi-bloom 2.6s cubic-bezier(0.16, 1, 0.3, 1) 1.65s forwards; }
        .txi-play .txi-rings {
          animation: txi-rings-lock 2.6s cubic-bezier(0.16, 1, 0.3, 1) 0.35s forwards,
            txi-rings-recede 1.1s ease 2.75s forwards;
        }
        .txi-play .txi-guide-main {
          animation:
            txi-draw 0.92s cubic-bezier(0.22, 1, 0.36, 1) var(--d, 0.35s) forwards,
            txi-fade-out 0.85s ease 2.72s forwards;
        }
        .txi-play .txi-guide-sub {
          animation:
            txi-draw 0.88s cubic-bezier(0.22, 1, 0.36, 1) var(--d, 0.35s) forwards,
            txi-fade-out 0.8s ease 2.52s forwards;
        }
        .txi-play .txi-signal-glow,
        .txi-play .txi-signal-core {
          animation: txi-signal-run 1.48s cubic-bezier(0.65, 0, 0.35, 1) var(--d, 0.35s) forwards;
        }
        .txi-play .txi-node { animation: txi-node-ping 0.6s ease var(--nd, 0.85s) forwards; }
        .txi-play .txi-impact-core { animation: txi-impact 0.78s cubic-bezier(0.16, 1, 0.3, 1) 1.82s forwards; }
        .txi-play .txi-glint-h { animation: txi-glint-x 0.56s cubic-bezier(0.16, 1, 0.3, 1) 1.86s forwards; }
        .txi-play .txi-glint-v { animation: txi-glint-y 0.56s cubic-bezier(0.16, 1, 0.3, 1) 1.86s forwards; }
        .txi-play .txi-x-slot {
          animation:
            txi-x-appear 0.48s cubic-bezier(0.16, 1, 0.3, 1) 1.82s forwards,
            txi-x-dock 0.82s cubic-bezier(0.16, 1, 0.3, 1) 2.48s forwards;
        }
        .txi-play .txi-x-arm-a { animation: txi-arm-a 0.56s cubic-bezier(0.16, 1, 0.3, 1) 1.82s forwards; }
        .txi-play .txi-x-arm-b { animation: txi-arm-b 0.56s cubic-bezier(0.16, 1, 0.3, 1) 1.88s forwards; }
        .txi-play .txi-x-facet { animation: txi-fade-in 0.35s ease 2.2s forwards; }
        .txi-play .txi-x-mark { animation: txi-x-settle 1.1s cubic-bezier(0.22, 1, 0.36, 1) 2.95s forwards; }
        .txi-play .txi-trace-mask { animation: txi-mask-open 0.78s cubic-bezier(0.16, 1, 0.3, 1) 2.52s forwards; }
        .txi-play .txi-trace-text { animation: txi-trace-slide 0.78s cubic-bezier(0.16, 1, 0.3, 1) 2.52s forwards; }
        .txi-play .txi-baseline { animation: txi-baseline-draw 0.7s cubic-bezier(0.16, 1, 0.3, 1) 2.95s forwards; }
        .txi-play .txi-tagline { animation: txi-tag-in 0.65s cubic-bezier(0.22, 1, 0.36, 1) 3.12s forwards; }

        /* ── Reduced motion ── */
        .txi-reduced .txi-grid-minor,
        .txi-reduced .txi-grid-major { opacity: 0.45; }
        .txi-reduced .txi-reticle,
        .txi-reduced .txi-x-slot,
        .txi-reduced .txi-x-arm-a,
        .txi-reduced .txi-x-arm-b,
        .txi-reduced .txi-x-facet,
        .txi-reduced .txi-trace-text,
        .txi-reduced .txi-tagline,
        .txi-reduced .txi-baseline {
          opacity: 1;
          transform: none;
        }
        .txi-reduced .txi-trace-mask { clip-path: inset(0 0 0 0); }
        .txi-reduced .txi-core-bloom { opacity: 0.6; transform: translate(-50%, -50%); }
        .txi-reduced .txi-signal-glow,
        .txi-reduced .txi-signal-core,
        .txi-reduced .txi-impact-core,
        .txi-reduced .txi-glint-h,
        .txi-reduced .txi-glint-v,
        .txi-reduced .txi-rings { display: none; }

        /* ── Keyframes ── */
        @keyframes txi-fade-grid { from { opacity: 0; } to { opacity: 1; } }
        @keyframes txi-dim-grid { to { opacity: 0.38; } }
        @keyframes txi-fade-in { from { opacity: 0; } to { opacity: 1; } }
        @keyframes txi-fade-out { to { opacity: 0; } }
        @keyframes txi-axis-x {
          from { opacity: 0; transform: scaleX(0); }
          to { opacity: 1; transform: scaleX(1); }
        }
        @keyframes txi-axis-y {
          from { opacity: 0; transform: scaleY(0); }
          to { opacity: 1; transform: scaleY(1); }
        }
        @keyframes txi-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
        @keyframes txi-signal-run {
          0% { opacity: 0; stroke-dashoffset: 1.05; }
          10% { opacity: 1; }
          88% { opacity: 1; }
          100% { opacity: 0; stroke-dashoffset: -0.22; }
        }
        @keyframes txi-node-ping {
          0% { opacity: 0; transform: scale(0.4); }
          35% { opacity: 1; transform: scale(1.65); }
          100% { opacity: 0; transform: scale(0.9); }
        }
        @keyframes txi-rings-lock {
          0% { opacity: 0; transform: scale(0.86) rotate(-18deg); }
          55% { opacity: 1; transform: scale(1) rotate(0deg); }
          100% { opacity: 0.9; transform: scale(1.02) rotate(4deg); }
        }
        @keyframes txi-rings-recede {
          to { opacity: 0; transform: scale(1.16) rotate(8deg); }
        }
        @keyframes txi-impact {
          0% { opacity: 0; transform: scale(0.25); }
          26% { opacity: 1; transform: scale(1.45); }
          100% { opacity: 0; transform: scale(2.8); }
        }
        @keyframes txi-glint-x {
          0% { opacity: 0; transform: scaleX(0.05); }
          30% { opacity: 0.95; transform: scaleX(1); }
          100% { opacity: 0; transform: scaleX(1.35); }
        }
        @keyframes txi-glint-y {
          0% { opacity: 0; transform: scaleY(0.05); }
          30% { opacity: 0.8; transform: scaleY(1); }
          100% { opacity: 0; transform: scaleY(1.25); }
        }
        @keyframes txi-bloom {
          0% { opacity: 0; transform: translate(-50%, -50%) scale(0.7); }
          32% { opacity: 1; transform: translate(-50%, -50%) scale(1.05); }
          100% { opacity: 0.72; transform: translate(-50%, -50%) scale(1); }
        }
        @keyframes txi-x-appear { from { opacity: 0; } to { opacity: 1; } }
        @keyframes txi-x-dock {
          from { transform: translateX(calc(-50% - clamp(26px, 4.4vw, 56px))); }
          to { transform: translateX(0); }
        }
        @keyframes txi-arm-a {
          from { opacity: 0; transform: scale(1.35) rotate(-14deg); }
          to { opacity: 1; transform: scale(1) rotate(0deg); }
        }
        @keyframes txi-arm-b {
          from { opacity: 0; transform: scale(1.35) rotate(14deg); }
          to { opacity: 1; transform: scale(1) rotate(0deg); }
        }
        @keyframes txi-x-settle {
          0% { filter: drop-shadow(0 0 0 rgba(34, 211, 238, 0)); }
          40% { filter: drop-shadow(0 0 12px rgba(34, 211, 238, 0.36)); }
          100% { filter: drop-shadow(0 0 6px rgba(34, 211, 238, 0.16)); }
        }
        @keyframes txi-mask-open {
          from { clip-path: inset(0 0 0 100%); }
          to { clip-path: inset(0 0 0 0%); }
        }
        @keyframes txi-trace-slide {
          from { opacity: 0; transform: translateX(14%); }
          to { opacity: 1; transform: translateX(0%); }
        }
        @keyframes txi-baseline-draw {
          from { opacity: 0; transform: scaleX(0); }
          to { opacity: 1; transform: scaleX(1); }
        }
        @keyframes txi-tag-in {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }

        @media (max-aspect-ratio: 4/5) {
          .txi-svg-desktop { display: none; }
          .txi-svg-portrait { display: block; }
        }

        @media (max-width: 640px) {
          .txi-reticle-tl { top: 14px; left: 14px; }
          .txi-reticle-tr { top: 14px; right: 14px; }
          .txi-reticle-bl { bottom: 14px; left: 14px; }
          .txi-reticle-br { bottom: 14px; right: 14px; }
          .txi-skip { right: 28px; bottom: 28px; }
          .txi-tagline { gap: 8px; letter-spacing: 0.22em; }
          .txi-x-slot { transform: translateX(-125%); }
          @keyframes txi-x-dock {
            from { transform: translateX(-125%); }
            to { transform: translateX(0); }
          }
        }
      `}</style>
    </main>
  );
}
