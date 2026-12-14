import type { ExamPlotSpec } from "@/lib/types";

/** Pure SVG, also serialized for the mobile API. A single unit in both directions. */
export default function ExamPlot({ spec }: { spec: ExamPlotSpec }) {
  const [l, r, b, t] = spec.range;
  const unit = Math.min(320 / (r - l), 390 / (t - b));
  const w = (r - l) * unit, h = (t - b) * unit;
  const x = (n: number) => 30 + (n - l) * unit;
  const y = (n: number) => 44 + (t - n) * unit;
  const ticks = (min: number, max: number) => Array.from(
    { length: Math.floor(max) - Math.ceil(min) + 1 }, (_, i) => Math.ceil(min) + i
  );
  const colors = ["#2158AF", "#A23B19"];
  const halo = { paintOrder: "stroke", stroke: "white", strokeWidth: 3, strokeLinejoin: "round" } as const;
  const ink = "#243D36";
  const clip = "plot-" + spec.range.join("_") + "-" + spec.curves.length;
  const X = x(Math.min(r, Math.max(l, 0))), Y = y(Math.min(t, Math.max(b, 0)));
  const stride = Math.max(1, Math.ceil(21 / unit));
  const tickY = (i: number) => spec.marks.some(([a,b]) => a === i && b < 0 && b * unit > -27)
    ? Y - 7 : Y + 16;
  const xs = ticks(l,r), ys = ticks(b,t);
  const width = Math.max(224, w + 62);
  const offset = (width - w - 62) / 2;
  return (
    <svg viewBox={`0 0 ${width} ${h+72}`} preserveAspectRatio="xMidYMid meet"
      role="img" aria-label={spec.curves.map(c => c.label).join(", ")} fontSize={12} fill={ink}>
      {spec.curves.map((c,i) => (
        <g key={i} transform={`translate(${12 + i * (width-12)/spec.curves.length} 14)`}>
          <line x2={20} y1={-4} y2={-4} stroke={colors[i]} strokeWidth={2.5} strokeDasharray={i ? "6 3" : undefined}/>
          <text x={26} fill={colors[i]} fontSize={14} fontWeight="600">{c.label}</text>
        </g>
      ))}
      <g transform={`translate(${offset} 0)`}>
        <defs><clipPath id={clip}><rect x={30} y={44} width={w} height={h}/></clipPath></defs>
        <rect x={30} y={44} width={w} height={h} fill="#fff" />
        <g stroke="#CFDDD8" strokeWidth={0.9}>
          {xs.map(i => <line key={i} x1={x(i)} x2={x(i)} y1={y(t)} y2={y(b)}/>)}
          {ys.map(i => <line key={i} x1={x(l)} x2={x(r)} y1={y(i)} y2={y(i)}/>)}
        </g>
        <g stroke={ink} strokeWidth={1.6} fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d={`M${x(l)} ${Y}H${x(r)+10}m-6 -3l6 3 -6 3`}/>
          <path d={`M${X} ${y(b)}V${y(t)-10}m-3 6l3 -6 3 6`}/>
          {xs.map(i => <line key={"x"+i} x1={x(i)} x2={x(i)} y1={Y-3} y2={Y+3}/>)}
          {ys.map(i => <line key={"y"+i} x1={X-3} x2={X+3} y1={y(i)} y2={y(i)}/>)}
        </g>
        {spec.curves.map((c,i) => (
          <polyline key={i} clipPath={`url(#${clip})`} fill="none" stroke={colors[i]} strokeWidth={2.4}
            strokeDasharray={i ? "6 3" : undefined} points={c.points.map(([a,b]) => x(a)+","+y(b)).join(" ")} />
        ))}
        <g fontWeight="500">
          {xs.filter(i => i && i % stride === 0).map(i => (
            <text {...halo} key={"x"+i} x={x(i)} y={tickY(i)} textAnchor="middle">{i}</text>
          ))}
          {ys.filter(i => i % stride === 0).map(i => (
            <text {...halo} key={"y"+i} x={X-6} y={i ? y(i)+4 : Y+16} textAnchor="end">{i}</text>
          ))}
          <text x={x(r)+15} y={Y+4} fontSize={15}>x</text>
          <text x={X+8} y={y(t)-6} fontSize={15}>y</text>
        </g>
        {spec.marks.map(([a,b,label],i) => (
          <g key={i}>
            <circle cx={x(a)} cy={y(b)} r={4} stroke="white" strokeWidth={1.2}/>
            <text x={x(a)+7} y={y(b)+(b === -1 || y(b) < 52 ? 17 : -11)}
              {...halo} fontWeight="700">{label}</text>
          </g>
        ))}
      </g>
    </svg>
  );
}
