import React from "react";
import type { FlowScene, PlotScene, VisualSceneSpec } from "../core/SceneSpec";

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
    {scene.kind === "flow" ? <FlowRenderer scene={scene}/> : <PlotRenderer scene={scene}/>}
  </section>;
}
