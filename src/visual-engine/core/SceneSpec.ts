/** Safe, declarative visual scene contract. AI may emit data, never executable code. */
export type ScenePoint = { x: number; y: number };
export type SceneNode = { id: string; label: string; description?: string };
export type SceneEdge = { from: string; to: string; label?: string };

export type FlowScene = {
  version: 1;
  kind: "flow";
  title: string;
  description?: string;
  nodes: SceneNode[];
  edges: SceneEdge[];
};

export type PlotSeries = {
  id: string;
  label: string;
  points: ScenePoint[];
};

export type PlotScene = {
  version: 1;
  kind: "plot";
  title: string;
  description?: string;
  xLabel: string;
  yLabel: string;
  series: PlotSeries[];
  xDomain?: [number, number];
  yDomain?: [number, number];
};

export type CircuitComponentKind =
  | "ac-source"
  | "dc-source"
  | "resistor"
  | "capacitor"
  | "inductor"
  | "diode"
  | "zener-diode"
  | "ground"
  | "switch";

export type CircuitComponent = {
  id: string;
  kind: CircuitComponentKind;
  x: number;
  y: number;
  rotation?: 0 | 90 | 180 | 270;
  label?: string;
  state?: "on" | "off";
};

export type CircuitWire = {
  id: string;
  points: ScenePoint[];
  current?: boolean;
};

export type CircuitScene = {
  version: 1;
  kind: "circuit";
  title: string;
  description?: string;
  width: number;
  height: number;
  components: CircuitComponent[];
  wires: CircuitWire[];
};

export type VisualSceneSpec = FlowScene | PlotScene | CircuitScene;
