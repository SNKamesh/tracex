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

export type VisualSceneSpec = FlowScene | PlotScene;
