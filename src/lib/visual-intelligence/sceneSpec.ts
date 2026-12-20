/**
 * TraceX Universal Visual Intelligence — declarative scene contract.
 *
 * AI models may produce this JSON, but must never produce executable JS/HTML.
 * The renderer interprets this allow-listed data structure only.
 */

export type VisualDimension = "2d" | "3d" | "plot" | "circuit";
export type ScenePrimitive = "group" | "box" | "sphere" | "cylinder" | "cone" | "torus" | "plane" | "arrow" | "line" | "text" | "label" | "resistor" | "capacitor" | "inductor" | "diode" | "voltage-source" | "ground";

export type Vec3 = [number, number, number];
export type ColorToken = string;

export interface SceneObjectSpec {
  id: string;
  primitive: ScenePrimitive;
  label?: string;
  position?: Vec3;
  rotation?: Vec3;
  scale?: Vec3;
  color?: ColorToken;
  opacity?: number;
  visible?: boolean;
  /** Optional parameter-driven scalar, e.g. "supplyVoltage". */
  parameter?: string;
  /** Renderer-owned semantic role; never interpreted as code. */
  role?: "component" | "charge" | "field-line" | "axis" | "annotation" | "environment";
  children?: SceneObjectSpec[];
}

export interface SceneKeyframe {
  at: number;
  value: number | Vec3;
}

export interface SceneTrackSpec {
  id: string;
  targetId: string;
  property: "position.x" | "position.y" | "position.z" | "rotation.x" | "rotation.y" | "rotation.z" | "scale.x" | "scale.y" | "scale.z" | "opacity";
  keyframes: SceneKeyframe[];
  easing?: "linear" | "ease-in" | "ease-out" | "ease-in-out";
  loop?: boolean;
}

export interface SceneParameterSpec {
  id: string;
  label: string;
  unit?: string;
  min: number;
  max: number;
  step: number;
  initial: number;
}

export interface ScenePlotSpec {
  id: string;
  title: string;
  xLabel: string;
  yLabel: string;
  /** Named, allow-listed formula evaluated by a local model adapter, never eval(). */
  model: "rc-charge" | "rc-lowpass" | "rlc-resonance" | "sine" | "linear" | "exponential" | "custom-samples";
  xParameter?: string;
  yParameter?: string;
  samples?: Array<[number, number]>;
}

export interface SceneSpec {
  schemaVersion: 1;
  id: string;
  title: string;
  description: string;
  subject: string;
  dimension: VisualDimension;
  durationSeconds: number;
  objects: SceneObjectSpec[];
  timeline: SceneTrackSpec[];
  parameters: SceneParameterSpec[];
  plots: ScenePlotSpec[];
  /** Teaching beats connect narration and board progression to scene time. */
  beats: Array<{ at: number; narration: string; focusObjectIds?: string[]; equation?: string }>;
  /** Explicit capability declaration lets the UI explain unsupported renderers. */
  requiredCapabilities: Array<"renderer-2d" | "renderer-3d" | "plot-engine" | "circuit-engine">;
}

export interface SceneValidationIssue {
  path: string;
  message: string;
}

export type SceneValidationResult =
  | { valid: true; value: SceneSpec; issues: [] }
  | { valid: false; issues: SceneValidationIssue[] };
