import { formatDate } from "../lib/dates";
import { formatRange } from "../lib/ranges";
import type { ParsedRange, Status, TrendPoint, TrendSeries } from "../lib/types";

const W = 760;
const H = 340;
const M = { left: 58, right: 28, top: 28, bottom: 56 };
const INSET = 40; // keeps the first and last markers and their date labels inside the frame

const COLOR: Record<Status, string> = { high: "#e0503f", low: "#e0503f", normal: "#0f766e", unknown: "#64748b", conflict: "#b45309" };

function niceTicks(min: number, max: number, count = 5): number[] {
  const span = max - min || 1;
  const rough = span / (count - 1);
  const pow = Math.pow(10, Math.floor(Math.log10(rough)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= rough) ?? rough;
  const start = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= max + step * 0.001; v += step) ticks.push(Number(v.toFixed(6)));
  return ticks;
}

function fmt(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Number(n.toPrecision(4)));
}

/** Range of the most recent point that has one, used for the shaded band. */
function bandRange(points: TrendPoint[]): ParsedRange | null {
  for (let i = points.length - 1; i >= 0; i--) if (points[i].range) return points[i].range;
  return null;
}

export function TrendChart({ series }: { series: TrendSeries }) {
  const pts = series.points;
  const band = bandRange(pts);
  const values = pts.map((p) => p.value);
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (band?.low != null) lo = Math.min(lo, band.low);
  if (band?.high != null) hi = Math.max(hi, band.high);
  const pad = (hi - lo || Math.abs(hi) || 1) * 0.18;
  const yMin = lo >= 0 ? Math.max(0, lo - pad) : lo - pad;
  const yMax = hi + pad;
  const ticks = niceTicks(yMin, yMax);
  const dMin = ticks[0];
  const dMax = ticks[ticks.length - 1];

  const times = pts.map((p) => Date.parse(p.date));
  const tMin = Math.min(...times);
  const tMax = Math.max(...times);
  const plotW = W - M.left - M.right;
  const plotH = H - M.top - M.bottom;
  const x = (t: number) => (tMax === tMin ? M.left + plotW / 2 : M.left + INSET + ((t - tMin) / (tMax - tMin)) * (plotW - 2 * INSET));
  const y = (v: number) => M.top + plotH - ((v - dMin) / (dMax - dMin || 1)) * plotH;

  const bandTop = band ? y(band.high ?? dMax) : 0;
  const bandBottom = band ? y(band.low ?? dMin) : 0;
  const path = pts.map((p, i) => `${i === 0 ? "M" : "L"}${x(Date.parse(p.date)).toFixed(1)} ${y(p.value).toFixed(1)}`).join(" ");

  const summary = `${series.name}${series.unit ? ` in ${series.unit}` : ""}: ${pts.map((p) => `${p.value} on ${formatDate(p.date)}`).join(", ")}.`;

  return (
    <figure className="chart" data-testid="trend-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary} preserveAspectRatio="xMidYMid meet">
        <rect x="0" y="0" width={W} height={H} rx="14" fill="#fff" />
        {band && (
          <g>
            <rect x={M.left} y={Math.min(bandTop, bandBottom)} width={plotW} height={Math.abs(bandBottom - bandTop)} fill="#14b8a6" opacity="0.14" />
            <text x={M.left + plotW - 6} y={Math.min(bandTop, bandBottom) + 14} textAnchor="end" className="chart-band-label">
              Printed range: {formatRange(band)}
            </text>
          </g>
        )}
        {ticks.map((t) => (
          <g key={t}>
            <line x1={M.left} x2={W - M.right} y1={y(t)} y2={y(t)} stroke="#e1eeec" />
            <text x={M.left - 10} y={y(t) + 4} textAnchor="end" className="chart-axis">
              {fmt(t)}
            </text>
          </g>
        ))}
        {series.unit && (
          <text x={14} y={M.top + plotH / 2} className="chart-axis" transform={`rotate(-90 14 ${M.top + plotH / 2})`} textAnchor="middle">
            {series.unit}
          </text>
        )}
        {pts.length > 1 && <path d={path} fill="none" stroke="#0f766e" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />}
        {pts.map((p) => {
          const cx = x(Date.parse(p.date));
          const cy = y(p.value);
          return (
            <g key={p.reportId} data-testid="trend-point" data-status={p.status}>
              <circle cx={cx} cy={cy} r="8" fill="#fff" stroke={COLOR[p.status]} strokeWidth="3" strokeDasharray={p.status === "unknown" ? "3 2" : undefined} />
              <circle cx={cx} cy={cy} r="3.5" fill={COLOR[p.status]} />
              <text x={cx} y={cy - 15} textAnchor="middle" className="chart-value" fill={COLOR[p.status]}>
                {fmt(p.value)}
              </text>
              <text x={cx} y={H - M.bottom + 22} textAnchor="middle" className="chart-axis">
                {formatDate(p.date)}
              </text>
              <title>{`${formatDate(p.date)}: ${p.value} ${p.unit}`.trim()}</title>
            </g>
          );
        })}
      </svg>
      <figcaption>
        Shaded band: range printed on the most recent report that has one. Marker colour shows each report’s own status; teal is in range, coral is outside it, dashed grey is unknown.
      </figcaption>
    </figure>
  );
}

export function Sparkline({ series }: { series: TrendSeries }) {
  const pts = series.points;
  if (pts.length < 2) return <div className="spark spark-empty" aria-hidden="true" />;
  const vals = pts.map((p) => p.value);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const w = 120;
  const h = 34;
  const sx = (i: number) => 4 + (i / (pts.length - 1)) * (w - 8);
  const sy = (v: number) => (hi === lo ? h / 2 : h - 5 - ((v - lo) / (hi - lo)) * (h - 10));
  const d = pts.map((p, i) => `${i ? "L" : "M"}${sx(i).toFixed(1)} ${sy(p.value).toFixed(1)}`).join(" ");
  const last = pts[pts.length - 1];
  return (
    <svg className="spark" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <path d={d} fill="none" stroke="#14b8a6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={sx(pts.length - 1)} cy={sy(last.value)} r="3.5" fill={COLOR[last.status]} />
    </svg>
  );
}
