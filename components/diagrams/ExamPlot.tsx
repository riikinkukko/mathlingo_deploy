import type { ExamPlotSpec } from "@/lib/types";

/** The same pure SVG is serialized by the native API. Keep the two unit scales equal. */
export default function ExamPlot({ spec }: { spec: ExamPlotSpec }) {
  const [l, r, b, t] = spec.range;
  const unit = Math.min(290 / (r - l), 338 / (t - b));
  const w = (r - l) * unit, h = (t - b) * unit;
  const x = (n: number) => 22 + (n - l) * unit;
  const y = (n: number) => 30 + (t - n) * unit;
  const ticks = (min: number, max: number) => Array.from({ length: max - min + 1 }, (_, i) => min + i);
  const colors = ["#2456b6", "#a23b19"];
  const clip = "plot-" + spec.range.join("_") + "-" + spec.curves.length;
  return (
    <svg viewBox={`0 0 ${w+48} ${h+55}`} className="mx-auto w-full max-w-sm" role="img"
      aria-label={spec.curves.map(c => c.label).join(", ")} fontSize={12} fill="#25364b">
      <defs><clipPath id={clip}><rect x={22} y={30} width={w} height={h}/></clipPath></defs>
      {ticks(l, r).map(i => <g key={"x"+i}>
        <line x1={x(i)} x2={x(i)} y1={y(t)} y2={y(b)} stroke={i ? "#ccd6e2" : "#334155"}/>
        {i !== 0 && <text x={x(i)} y={y(0)+14} textAnchor="middle">{i}</text>}
      </g>)}
      {ticks(b, t).map(i => <g key={"y"+i}>
        <line x1={x(l)} x2={x(r)} y1={y(i)} y2={y(i)} stroke={i ? "#ccd6e2" : "#334155"}/>
        <text x={x(0)-5} y={y(i)+(i ? 4 : 14)} textAnchor="end">{i}</text>
      </g>)}
      <text x={x(r)+8} y={y(0)+4}>x</text><text x={x(0)-4} y={y(t)-4}>y</text>
      {spec.curves.map((c,i) => <g key={i}>
        <text x={22+i*94} y={14} fill={colors[i]}>{c.label}</text>
        <polyline clipPath={`url(#${clip})`} fill="none" stroke={colors[i]} strokeWidth={2.2}
          strokeDasharray={i ? "6 3" : undefined} points={c.points.map(([a,b]) => x(a)+","+y(b)).join(" ")} />
      </g>)}
      {spec.marks.map(([a,b,label],i) => <g key={i}>
        <circle cx={x(a)} cy={y(b)} r={3.5} />
        <text x={x(a)+7} y={y(b)+(b === -1 ? 17 : -7)} stroke="white" strokeWidth={3} paintOrder="stroke">{label}</text>
      </g>)}
    </svg>
  );
}
