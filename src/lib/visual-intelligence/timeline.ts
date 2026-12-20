import type { SceneSpec, SceneTrackSpec, Vec3 } from "./sceneSpec";

export type SceneRuntimeState = Record<string, number | Vec3>;

function ease(t: number, easing: SceneTrackSpec["easing"] = "linear"): number {
  const x = Math.max(0, Math.min(1, t));
  switch (easing) {
    case "ease-in": return x * x;
    case "ease-out": return 1 - (1 - x) * (1 - x);
    case "ease-in-out": return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
    default: return x;
  }
}

function interpolate(a: number | Vec3, b: number | Vec3, t: number): number | Vec3 {
  if (typeof a === "number" && typeof b === "number") return a + (b - a) * t;
  if (Array.isArray(a) && Array.isArray(b)) return [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t) as Vec3;
  return t < 1 ? a : b;
}

export function evaluateTrack(track: SceneTrackSpec, timeSeconds: number): number | Vec3 {
  const frames = track.keyframes;
  if (!frames.length) return 0;
  const duration = frames[frames.length - 1].at;
  const time = track.loop && duration > 0 ? timeSeconds % duration : Math.max(0, Math.min(duration, timeSeconds));
  if (time <= frames[0].at) return frames[0].value;
  for (let i = 1; i < frames.length; i++) {
    const next = frames[i];
    if (time <= next.at) {
      const previous = frames[i - 1];
      const span = next.at - previous.at;
      const progress = span > 0 ? ease((time - previous.at) / span, track.easing) : 1;
      return interpolate(previous.value, next.value, progress);
    }
  }
  return frames[frames.length - 1].value;
}

/** Pure deterministic timeline evaluation; safe to call on every animation frame. */
export function evaluateSceneAt(spec: SceneSpec, timeSeconds: number): SceneRuntimeState {
  const state: SceneRuntimeState = {};
  for (const track of spec.timeline) state[track.id] = evaluateTrack(track, timeSeconds);
  return state;
}

export function clampSceneTime(spec: SceneSpec, timeSeconds: number): number {
  if (!Number.isFinite(timeSeconds)) return 0;
  return Math.max(0, Math.min(spec.durationSeconds, timeSeconds));
}
