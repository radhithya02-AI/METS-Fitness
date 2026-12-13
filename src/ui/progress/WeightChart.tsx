import { addDays, daysBetween } from "@/domain/time";
import { displayWeight, unitLabels, type UnitSystem } from "@/domain/units";
import type { WeightPoint } from "@/domain/weight";
import { formatDay } from "../forms";

/**
 * Daily weigh-ins as dots and the 7-day trend as a line. The SVG stretches to its box while strokes
 * keep their width, and labels are HTML, so text stays readable from phone to laptop.
 */
export function WeightChart({ series, to, units }: { series: WeightPoint[]; to: string; units: UnitSystem }) {
  const show = (kg: number) => displayWeight(kg, units).value;
  const values = series.flatMap((p) => [show(p.kg), show(p.trendKg)]);
  const lo = Math.floor(Math.min(...values) - 0.5);
  const hi = Math.ceil(Math.max(...values) + 0.5);
  // Start a day before the first reading so the first dot isn't on the edge.
  const from = addDays(series[0]!.localDate, -1);
  const span = Math.max(1, daysBetween(from, to));
  const x = (d: string) => (daysBetween(from, d) / span) * 100;
  const y = (v: number) => ((hi - v) / (hi - lo)) * 100;
  const last = series.at(-1)!;
  const unit = unitLabels(units).weight;
  const ticks = [hi, (lo + hi) / 2, lo];
  const trend = series.map((p) => `${x(p.localDate)},${y(show(p.trendKg))}`).join(" ");

  return (
    <figure className="m-0">
      <div className="grid grid-cols-[2.5rem_1fr] gap-2">
        <div className="relative h-44 text-right font-mono text-2xs text-muted" aria-hidden="true">
          {ticks.map((v) => (
            <span key={v} className="absolute right-0 -translate-y-1/2" style={{ top: `${y(v)}%` }}>
              {v}
            </span>
          ))}
        </div>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="reveal-x h-44 w-full overflow-visible" role="img" aria-label={`Weight from ${series[0]!.localDate} to ${to}. Latest trend ${show(last.trendKg)} ${unit}.`}>
          <defs>
            <linearGradient id="trend-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--color-trend)" stopOpacity="0.28" />
              <stop offset="1" stopColor="var(--color-trend)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {ticks.map((v) => (
            <line key={v} x1="0" x2="100" y1={y(v)} y2={y(v)} className="stroke-line" strokeWidth="1" strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />
          ))}
          {series.length > 1 && (
            <polygon
              points={`${x(series[0]!.localDate)},100 ${trend} ${x(last.localDate)},100`}
              fill="url(#trend-fill)"
            />
          )}
          {series.map((p) => (
            <path key={p.localDate} d={`M${x(p.localDate)} ${y(show(p.kg))}h0`} className="stroke-muted opacity-70" strokeWidth="6" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          ))}
          {series.length > 1 && (
            <>
            {/* A wide faint stroke under the line is the glow: cheaper than a filter. */}
            <polyline points={trend} fill="none" className="stroke-trend opacity-20" strokeWidth="10" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            <polyline
              points={trend}
              fill="none"
              className="stroke-trend"
              strokeWidth="3"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
            </>
          )}
        </svg>
      </div>
      <div className="ml-12 mt-2 flex justify-between font-mono text-2xs text-muted" aria-hidden="true">
        <span>{formatDay(series[0]!.localDate, to)}</span>
        <span>{formatDay(to, to)}</span>
      </div>
      <figcaption className="mt-2 flex gap-4 text-xs text-muted">
        <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-muted opacity-60" /> Daily weigh-in</span>
        <span className="flex items-center gap-1"><span className="h-0.5 w-3 bg-trend" /> 7-day trend ({unit})</span>
      </figcaption>
    </figure>
  );
}
