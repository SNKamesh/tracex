import type { SceneObjectSpec, SceneSpec, SceneValidationIssue, SceneValidationResult } from "./sceneSpec";

const MAX_OBJECTS = 160;
const MAX_TRACKS = 120;
const MAX_KEYFRAMES = 1200;
const MAX_BEATS = 80;
const MAX_PLOTS = 12;
const MAX_DURATION = 600;
const ID = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/;
const COLOR = /^(#[0-9a-fA-F]{3,8}|[a-zA-Z]{1,24})$/;
const PRIMITIVES = new Set(["group","box","sphere","cylinder","cone","torus","plane","arrow","line","text","label","resistor","capacitor","inductor","diode","voltage-source","ground"]);
const PROPERTIES = new Set(["position.x","position.y","position.z","rotation.x","rotation.y","rotation.z","scale.x","scale.y","scale.z","opacity"]);
const PLOT_MODELS = new Set(["rc-charge","rc-lowpass","rlc-resonance","sine","linear","exponential","custom-samples"]);
const CAPABILITIES = new Set(["renderer-2d","renderer-3d","plot-engine","circuit-engine"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}
function vec3(value: unknown): value is [number, number, number] {
  return Array.isArray(value) && value.length === 3 && value.every(finite);
}

export function validateSceneSpec(input: unknown): SceneValidationResult {
  const issues: SceneValidationIssue[] = [];
  const issue = (path: string, message: string) => issues.push({ path, message });
  if (!isRecord(input)) return { valid: false, issues: [{ path: "$", message: "Scene must be a JSON object." }] };

  if (input.schemaVersion !== 1) issue("schemaVersion", "Only scene schema version 1 is supported.");
  if (typeof input.id !== "string" || !ID.test(input.id)) issue("id", "Use a 1–64 character safe scene identifier.");
  for (const key of ["title", "description", "subject"] as const) {
    if (typeof input[key] !== "string" || !input[key].trim()) issue(key, "This field is required.");
    else if ((input[key] as string).length > (key === "description" ? 1200 : 160)) issue(key, "Text exceeds the allowed length.");
  }
  if (!["2d","3d","plot","circuit"].includes(String(input.dimension))) issue("dimension", "Unsupported scene dimension.");
  if (!finite(input.durationSeconds) || input.durationSeconds <= 0 || input.durationSeconds > MAX_DURATION) issue("durationSeconds", "Duration must be between 0 and 600 seconds.");

  const objects = Array.isArray(input.objects) ? input.objects : [];
  if (!Array.isArray(input.objects) || objects.length > MAX_OBJECTS) issue("objects", "Objects must be an array with at most 160 entries.");
  const ids = new Set<string>();
  let objectCount = 0;
  const visit = (obj: unknown, path: string, depth: number) => {
    objectCount++;
    if (depth > 5) { issue(path, "Object nesting cannot exceed five levels."); return; }
    if (!isRecord(obj)) { issue(path, "Object must be a JSON object."); return; }
    if (typeof obj.id !== "string" || !ID.test(obj.id)) issue(path + ".id", "Invalid object identifier.");
    else if (ids.has(obj.id)) issue(path + ".id", "Object identifiers must be unique.");
    else ids.add(obj.id);
    if (typeof obj.primitive !== "string" || !PRIMITIVES.has(obj.primitive)) issue(path + ".primitive", "Primitive is not in the renderer allow-list.");
    for (const field of ["position","rotation","scale"] as const) if (obj[field] !== undefined && !vec3(obj[field])) issue(path + "." + field, "Expected three finite numbers.");
    if (obj.opacity !== undefined && (!finite(obj.opacity) || obj.opacity < 0 || obj.opacity > 1)) issue(path + ".opacity", "Opacity must be between 0 and 1.");
    if (obj.color !== undefined && (typeof obj.color !== "string" || !COLOR.test(obj.color))) issue(path + ".color", "Use a simple named color or hex color.");
    if (obj.children !== undefined) {
      if (!Array.isArray(obj.children) || obj.children.length > MAX_OBJECTS) issue(path + ".children", "Children must be an array.");
      else obj.children.forEach((child, index) => visit(child, path + ".children[" + index + "]", depth + 1));
    }
  };
  objects.forEach((obj, index) => visit(obj, "objects[" + index + "]", 1));
  if (objectCount > MAX_OBJECTS) issue("objects", "Nested scene exceeds the total object limit.");

  const parameters = Array.isArray(input.parameters) ? input.parameters : [];
  if (!Array.isArray(input.parameters)) issue("parameters", "Parameters must be an array.");
  const parameterIds = new Set<string>();
  parameters.forEach((raw, index) => {
    const path = "parameters[" + index + "]";
    if (!isRecord(raw)) { issue(path, "Parameter must be an object."); return; }
    if (typeof raw.id !== "string" || !ID.test(raw.id) || parameterIds.has(raw.id)) issue(path + ".id", "Parameter ID must be valid and unique.");
    else parameterIds.add(raw.id);
    if (typeof raw.label !== "string" || !raw.label.trim() || raw.label.length > 80) issue(path + ".label", "Provide a short parameter label.");
    if (![raw.min,raw.max,raw.step,raw.initial].every(finite) || (raw.min as number) >= (raw.max as number) || (raw.step as number) <= 0 || (raw.initial as number) < (raw.min as number) || (raw.initial as number) > (raw.max as number)) issue(path, "Parameter range, step and initial value are invalid.");
  });

  const tracks = Array.isArray(input.timeline) ? input.timeline : [];
  if (!Array.isArray(input.timeline) || tracks.length > MAX_TRACKS) issue("timeline", "Timeline must contain at most 120 tracks.");
  let keyframeCount = 0;
  tracks.forEach((raw, index) => {
    const path = "timeline[" + index + "]";
    if (!isRecord(raw)) { issue(path, "Track must be an object."); return; }
    if (typeof raw.id !== "string" || !ID.test(raw.id)) issue(path + ".id", "Invalid track ID.");
    if (typeof raw.targetId !== "string" || !ids.has(raw.targetId)) issue(path + ".targetId", "Track target must reference a declared object.");
    if (typeof raw.property !== "string" || !PROPERTIES.has(raw.property)) issue(path + ".property", "Property is not animatable.");
    if (!Array.isArray(raw.keyframes) || raw.keyframes.length < 2) { issue(path + ".keyframes", "A track needs at least two keyframes."); return; }
    keyframeCount += raw.keyframes.length;
    let previous = -1;
    raw.keyframes.forEach((frame, frameIndex) => {
      if (!isRecord(frame) || !finite(frame.at) || frame.at < 0 || frame.at > (finite(input.durationSeconds) ? input.durationSeconds : MAX_DURATION) || frame.at <= previous) issue(path + ".keyframes[" + frameIndex + "]", "Keyframe times must be finite, increasing and within the scene duration.");
      else previous = frame.at;
      if (isRecord(frame) && !finite(frame.value) && !vec3(frame.value)) issue(path + ".keyframes[" + frameIndex + "].value", "Keyframe value must be a number or Vec3.");
    });
  });
  if (keyframeCount > MAX_KEYFRAMES) issue("timeline", "Scene exceeds the keyframe limit.");

  const plots = Array.isArray(input.plots) ? input.plots : [];
  if (!Array.isArray(input.plots) || plots.length > MAX_PLOTS) issue("plots", "At most 12 plots are allowed.");
  plots.forEach((raw, index) => {
    const path = "plots[" + index + "]";
    if (!isRecord(raw)) { issue(path, "Plot must be an object."); return; }
    if (typeof raw.id !== "string" || !ID.test(raw.id)) issue(path + ".id", "Invalid plot ID.");
    if (typeof raw.model !== "string" || !PLOT_MODELS.has(raw.model)) issue(path + ".model", "Plot model is not supported.");
    if (raw.samples !== undefined && (!Array.isArray(raw.samples) || raw.samples.length > 2000 || !raw.samples.every((p) => Array.isArray(p) && p.length === 2 && p.every(finite)))) issue(path + ".samples", "Samples must be up to 2,000 finite [x,y] pairs.");
  });

  const beats = Array.isArray(input.beats) ? input.beats : [];
  if (!Array.isArray(input.beats) || beats.length > MAX_BEATS) issue("beats", "At most 80 teaching beats are allowed.");
  beats.forEach((raw, index) => {
    const path = "beats[" + index + "]";
    if (!isRecord(raw) || !finite(raw.at) || raw.at < 0 || raw.at > (finite(input.durationSeconds) ? input.durationSeconds : MAX_DURATION) || typeof raw.narration !== "string" || raw.narration.length > 1200) issue(path, "Beat needs a valid time and narration.");
    else if (raw.focusObjectIds !== undefined && (!Array.isArray(raw.focusObjectIds) || raw.focusObjectIds.some((id) => typeof id !== "string" || !ids.has(id)))) issue(path + ".focusObjectIds", "Focus IDs must reference declared objects.");
  });

  if (!Array.isArray(input.requiredCapabilities) || input.requiredCapabilities.some((cap) => typeof cap !== "string" || !CAPABILITIES.has(cap))) issue("requiredCapabilities", "Capabilities must use the supported capability names.");
  return issues.length ? { valid: false, issues } : { valid: true, value: input as unknown as SceneSpec, issues: [] };
}

export function flattenSceneObjects(objects: SceneObjectSpec[]): SceneObjectSpec[] {
  return objects.flatMap((object) => [object, ...flattenSceneObjects(object.children || [])]);
}
