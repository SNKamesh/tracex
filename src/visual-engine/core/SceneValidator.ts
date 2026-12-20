import type { CircuitScene, FlowScene, PlotScene, SceneEdge, SceneNode, VisualSceneSpec } from "./SceneSpec";

const MAX_NODES = 24;
const MAX_SERIES = 8;
const MAX_POINTS = 1200;
const MAX_LABEL = 180;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function boundedText(value: unknown, max = MAX_LABEL): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= max;
}
function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}
function validDomain(value: unknown): value is [number, number] {
  return Array.isArray(value) && value.length === 2 && finite(value[0]) && finite(value[1]) && value[0] < value[1];
}

export type SceneValidation = { ok: true; scene: VisualSceneSpec } | { ok: false; errors: string[] };

export function validateScene(input: unknown): SceneValidation {
  const errors: string[] = [];
  if (!isRecord(input)) return { ok: false, errors: ["Scene must be a JSON object."] };
  if (input.version !== 1) errors.push("Unsupported scene version; expected version 1.");
  if (!boundedText(input.title, 120)) errors.push("Scene title must be 1–120 characters.");

  if (input.kind === "flow") {
    if (!Array.isArray(input.nodes) || input.nodes.length < 2 || input.nodes.length > MAX_NODES) {
      errors.push(`Flow scenes require 2–${MAX_NODES} nodes.`);
    }
    if (!Array.isArray(input.edges) || input.edges.length > MAX_NODES * 2) errors.push("Flow scene has too many or invalid edges.");
    const nodes = (Array.isArray(input.nodes) ? input.nodes : []) as unknown[];
    const ids = new Set<string>();
    for (const raw of nodes) {
      if (!isRecord(raw) || !boundedText(raw.id, 64) || !boundedText(raw.label)) {
        errors.push("Each flow node needs a short id and a non-empty label.");
        continue;
      }
      if (ids.has(raw.id)) errors.push(`Duplicate node id: ${raw.id}.`);
      ids.add(raw.id);
    }
    const edges = (Array.isArray(input.edges) ? input.edges : []) as unknown[];
    for (const raw of edges) {
      if (!isRecord(raw) || !boundedText(raw.from, 64) || !boundedText(raw.to, 64)) {
        errors.push("Each edge needs valid from and to node ids.");
        continue;
      }
      if (!ids.has(raw.from) || !ids.has(raw.to)) errors.push("An edge references a node that does not exist.");
      if (raw.label !== undefined && !boundedText(raw.label, 80)) errors.push("Edge labels must be 1–80 characters.");
    }
    if (input.description !== undefined && !boundedText(input.description, 500)) errors.push("Description is too long.");
    if (errors.length) return { ok: false, errors };
    return { ok: true, scene: input as unknown as FlowScene };
  }

  if (input.kind === "plot") {
    if (!boundedText(input.xLabel, 60) || !boundedText(input.yLabel, 60)) errors.push("Plot axes need labels.");
    if (!Array.isArray(input.series) || input.series.length < 1 || input.series.length > MAX_SERIES) errors.push(`Plots require 1–${MAX_SERIES} series.`);
    const series = (Array.isArray(input.series) ? input.series : []) as unknown[];
    let totalPoints = 0;
    const ids = new Set<string>();
    for (const raw of series) {
      if (!isRecord(raw) || !boundedText(raw.id, 64) || !boundedText(raw.label, 80) || !Array.isArray(raw.points)) {
        errors.push("Each plot series needs an id, label and points array.");
        continue;
      }
      if (ids.has(raw.id)) errors.push(`Duplicate series id: ${raw.id}.`);
      ids.add(raw.id);
      totalPoints += raw.points.length;
      if (raw.points.length < 2) errors.push("Each plot series needs at least two points.");
      for (const point of raw.points) {
        if (!isRecord(point) || !finite(point.x) || !finite(point.y)) {
          errors.push("Plot points must contain finite numeric x and y values.");
          break;
        }
      }
    }
    if (totalPoints > MAX_POINTS) errors.push(`Plots are limited to ${MAX_POINTS} total points.`);
    if (input.xDomain !== undefined && !validDomain(input.xDomain)) errors.push("xDomain must be an increasing pair of finite numbers.");
    if (input.yDomain !== undefined && !validDomain(input.yDomain)) errors.push("yDomain must be an increasing pair of finite numbers.");
    if (input.description !== undefined && !boundedText(input.description, 500)) errors.push("Description is too long.");
    if (errors.length) return { ok: false, errors };
    return { ok: true, scene: input as unknown as PlotScene };
  }

  if (input.kind === "circuit") {
    const width = input.width;
    const height = input.height;
    if (!finite(width) || width < 240 || width > 1600 || !finite(height) || height < 180 || height > 1200) {
      errors.push("Circuit scene dimensions must be between 240×180 and 1600×1200.");
    }
    if (!Array.isArray(input.components) || input.components.length < 1 || input.components.length > 48) {
      errors.push("Circuit scenes require 1–48 components.");
    }
    if (!Array.isArray(input.wires) || input.wires.length > 96) {
      errors.push("Circuit scenes allow up to 96 wire paths.");
    }
    const maxX = finite(width) ? width : 1600;
    const maxY = finite(height) ? height : 1200;
    const componentIds = new Set<string>();
    const supportedKinds = new Set(["ac-source", "dc-source", "resistor", "capacitor", "inductor", "diode", "zener-diode", "ground", "switch"]);
    for (const raw of (Array.isArray(input.components) ? input.components : []) as unknown[]) {
      if (!isRecord(raw) || !boundedText(raw.id, 64) || !boundedText(raw.kind, 32) || !supportedKinds.has(raw.kind)) {
        errors.push("Each circuit component needs a unique id and an allowed electrical symbol.");
        continue;
      }
      if (componentIds.has(raw.id)) errors.push("Duplicate circuit component id: " + raw.id + ".");
      componentIds.add(raw.id);
      if (!finite(raw.x) || !finite(raw.y) || raw.x < 0 || raw.y < 0 || raw.x > maxX || raw.y > maxY) {
        errors.push("Circuit component coordinates must be inside the scene.");
      }
      if (raw.rotation !== undefined && ![0, 90, 180, 270].includes(raw.rotation as number)) {
        errors.push("Circuit component rotation must be 0, 90, 180 or 270 degrees.");
      }
      if (raw.label !== undefined && !boundedText(raw.label, 80)) errors.push("Circuit component labels must be 1–80 characters.");
      if (raw.state !== undefined && raw.state !== "on" && raw.state !== "off") errors.push("Diode state must be on or off.");
    }
    const wireIds = new Set<string>();
    for (const raw of (Array.isArray(input.wires) ? input.wires : []) as unknown[]) {
      if (!isRecord(raw) || !boundedText(raw.id, 64) || !Array.isArray(raw.points) || raw.points.length < 2 || raw.points.length > 24) {
        errors.push("Each circuit wire needs an id and 2–24 points.");
        continue;
      }
      if (wireIds.has(raw.id)) errors.push("Duplicate circuit wire id: " + raw.id + ".");
      wireIds.add(raw.id);
      for (const point of raw.points) {
        if (!isRecord(point) || !finite(point.x) || !finite(point.y) || point.x < 0 || point.y < 0 || point.x > maxX || point.y > maxY) {
          errors.push("Circuit wire points must be finite and inside the scene.");
          break;
        }
      }
      if (raw.current !== undefined && typeof raw.current !== "boolean") errors.push("Circuit wire current flag must be boolean.");
    }
    if (input.description !== undefined && !boundedText(input.description, 500)) errors.push("Description is too long.");
    if (errors.length) return { ok: false, errors };
    return { ok: true, scene: input as unknown as CircuitScene };
  }

  errors.push("Unknown scene kind. Supported kinds: flow, plot and circuit.");
  return { ok: false, errors };
}
