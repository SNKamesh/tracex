import React from "react";
import type { CircuitComponent, CircuitScene, FlowScene, PlotScene, VisualSceneSpec } from "../core/SceneSpec";

type Props = { scene: VisualSceneSpec; className?: string };

function FlowRenderer({ scene }: { scene: FlowScene }) {
  const width = 760;
  const nodeWidth = 560;
  const nodeHeight = 64;
  const gap = 38;
  const height = Math.max(180, 42 + scene.nodes.length * (nodeHeight + gap));
  const positions = new Map(scene.nodes.map((node, index) => [node.id, {
    x: (width - nodeWidth) / 2,
    y: 24 + index * (nodeHeight + gap),
  }]));
  return <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={scene.title} className="h-auto w-full">
    <defs><marker id="tracex-flow-arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6" fill="none" stroke="#64748b" strokeWidth="1.2"/></marker></defs>
    {scene.edges.map((edge, index) => {
      const from = positions.get(edge.from), to = positions.get(edge.to);
      if (!from || !to) return null;
      const x1 = from.x + nodeWidth / 2, y1 = from.y + nodeHeight;
      const x2 = to.x + nodeWidth / 2, y2 = to.y;
      return <g key={index}><path d={`M ${x1} ${y1} V ${(y1 + y2) / 2} H ${x2} V ${y2 - 7}`} fill="none" stroke="#64748b" strokeWidth="2" markerEnd="url(#tracex-flow-arrow)"/>
        {edge.label && <text x={x1 + 12} y={(y1 + y2) / 2 - 7} fontSize="12" fill="#475569">{edge.label}</text>}</g>;
    })}
    {scene.nodes.map((node) => {
      const p = positions.get(node.id)!;
      return <g key={node.id}><rect x={p.x} y={p.y} width={nodeWidth} height={nodeHeight} rx="16" fill="#eff6ff" stroke="#93c5fd" strokeWidth="2"/>
        <text x={width / 2} y={p.y + 38} textAnchor="middle" fontSize="18" fontWeight="600" fill="#1e3a8a">{node.label.length > 64 ? node.label.slice(0, 61) + "…" : node.label}</text></g>;
    })}
  </svg>;
}

function CircuitSymbol({ component }: { component: CircuitComponent }) {
  const stateColor = component.state === "on" ? "#15803d" : component.state === "off" ? "#be123c" : "#334155";
  const strokeWidth = 2.8;
  const base = { fill: "none", stroke: stateColor, strokeWidth, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

  let symbol: React.ReactNode;
  switch (component.kind) {
    case "resistor":
      symbol = <g {...base}><path d="M-38 0 H-27 L-20 -12 L-10 12 L0 -12 L10 12 L20 -12 L27 0 H38"/></g>;
      break;
    case "capacitor":
      symbol = <g {...base}><path d="M-38 0 H-8 M-8 -19 V19 M8 -19 V19 M8 0 H38"/></g>;
      break;
    case "inductor":
      symbol = <g {...base}><path d="M-38 0 H-27 M27 0 H38"/><path d="M-27 0 C-27 -23 -9 -23 -9 0 C-9 -23 9 -23 9 0 C9 -23 27 -23 27 0"/></g>;
      break;
    case "ac-source":
      symbol = <g {...base}><circle r="19" fill="#fff"/><path d="M-13 0 C-9 -12 -4 -12 0 0 S9 12 13 0"/></g>;
      break;
    case "dc-source":
      symbol = <g {...base}><circle r="19" fill="#fff"/><path d="M-9 -6 H-1 M-5 -10 V-2 M5 6 H13"/></g>;
      break;
    case "diode":
      symbol = <g {...base}><path d="M-38 0 H-14 M-14 -15 L12 0 L-14 15 Z" fill={component.state === "on" ? "#dcfce7" : "#dbeafe"}/><path d="M12 -18 V18 M12 0 H38"/></g>;
      break;
    case "zener-diode":
      symbol = <g {...base}><path d="M-38 0 H-14 M-14 -15 L12 0 L-14 15 Z" fill={component.state === "on" ? "#dcfce7" : "#dbeafe"}/><path d="M12 -18 L18 -13 M12 18 L18 13 M12 -18 V18 M18 0 H38"/></g>;
      break;
    case "ground":
      symbol = <g {...base}><path d="M0 -23 V0 M-20 0 H20 M-13 7 H13 M-6 14 H6"/></g>;
      break;
    case "switch":
      symbol = <g {...base}><path d="M-38 0 H-18 M18 0 H38"/><circle cx="-18" cy="0" r="3" fill={stateColor}/><circle cx="18" cy="0" r="3" fill={stateColor}/><path d={component.state === "on" ? "M-18 0 H18" : "M-18 0 L12 -17"}/></g>;
      break;
    default:
      symbol = null;
  }

  return <g transform={`translate(${component.x} ${component.y}) rotate(${component.rotation || 0})`}>
    {symbol}
    {component.label && <text x="0" y="39" textAnchor="middle" fontSize="13" fontWeight="600" fill="#0f172a">{component.label}</text>}
    {component.state && component.kind !== "switch" && <text x="0" y="-28" textAnchor="middle" fontSize="10" fontWeight="700" fill={stateColor}>{component.state.toUpperCase()}</text>}
  </g>;
}

function CircuitRenderer({ scene }: { scene: CircuitScene }) {
  return <svg viewBox={`0 0 ${scene.width} ${scene.height}`} role="img" aria-label={scene.title} className="h-auto w-full">
    <rect x="1" y="1" width={scene.width - 2} height={scene.height - 2} rx="12" fill="#fff" stroke="#e2e8f0"/>
    {scene.wires.map((wire) => <polyline
      key={wire.id}
      points={wire.points.map((point) => `${point.x},${point.y}`).join(" ")}
      fill="none"
      stroke={wire.current ? "#16a34a" : "#334155"}
      strokeWidth={wire.current ? 3.5 : 2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeDasharray={wire.current ? "8 6" : undefined}
      className={wire.current ? "animate-pulse" : undefined}
    />)}
    {scene.components.map((component) => <CircuitSymbol key={component.id} component={component}/>)}
  </svg>;
}

function PlotRenderer({ scene }: { scene: PlotScene }) {
  const W = 760, H = 390, left = 76, right = 28, top = 28, bottom = 62;
  const all = scene.series.flatMap((s) => s.points);
  const xMin = scene.xDomain?.[0] ?? Math.min(...all.map((p) => p.x));
  const xMax = scene.xDomain?.[1] ?? Math.max(...all.map((p) => p.x));
  const yMin = scene.yDomain?.[0] ?? Math.min(...all.map((p) => p.y));
  const yMax = scene.yDomain?.[1] ?? Math.max(...all.map((p) => p.y));
  const x = (v: number) => left + (v - xMin) / (xMax - xMin || 1) * (W - left - right);
  const y = (v: number) => top + (yMax - v) / (yMax - yMin || 1) * (H - top - bottom);
  const palette = ["#2563eb", "#dc6b24", "#0f9d79", "#8b5cf6", "#d9468f", "#64748b"];
  return <div className="w-full">
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={scene.title} className="h-auto w-full">
      {Array.from({ length: 5 }, (_, i) => {
        const gy = top + i * (H - top - bottom) / 4;
        const gx = left + i * (W - left - right) / 4;
        return <g key={i}><line x1={left} x2={W - right} y1={gy} y2={gy} stroke="#e2e8f0"/><line x1={gx} x2={gx} y1={top} y2={H - bottom} stroke="#f1f5f9"/></g>;
      })}
      <path d={`M${left} ${top} V${H-bottom} H${W-right}`} fill="none" stroke="#64748b" strokeWidth="1.5"/>
      {scene.series.map((series, index) => <g key={series.id}>
        <polyline points={series.points.map((p) => `${x(p.x)},${y(p.y)}`).join(" ")} fill="none" stroke={palette[index % palette.length]} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
        {series.points.length <= 80 && series.points.map((p, i) => <circle key={i} cx={x(p.x)} cy={y(p.y)} r="2.8" fill={palette[index % palette.length]}/>)}
      </g>)}
      <text x={(left + W - right) / 2} y={H - 15} textAnchor="middle" fontSize="14" fill="#334155">{scene.xLabel}</text>
      <text x="18" y={(top + H - bottom) / 2} textAnchor="middle" fontSize="14" fill="#334155" transform={`rotate(-90 18 ${(top + H - bottom) / 2})`}>{scene.yLabel}</text>
    </svg>
    <div className="flex flex-wrap justify-center gap-4 text-xs">{scene.series.map((s, i) => <span key={s.id} className="inline-flex items-center gap-2"><span className="h-0.5 w-5" style={{ background: palette[i % palette.length] }}/>{s.label}</span>)}</div>
  </div>;
}

export default function VisualSceneRenderer({ scene, className = "" }: Props) {
  return <section className={`my-6 rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-sm ${className}`}>
    <header className="mb-3"><h3 className="text-base font-bold">{scene.title}</h3>{scene.description && <p className="mt-1 text-sm text-slate-600">{scene.description}</p>}</header>
    {scene.kind === "flow" ? <FlowRenderer scene={scene}/> : scene.kind === "plot" ? <PlotRenderer scene={scene}/> : <CircuitRenderer scene={scene}/>}
  </section>;
}
