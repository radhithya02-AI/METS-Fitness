import { addDays } from "@/domain/time";
import { displayWeight } from "@/domain/units";
import type { WeightPoint } from "@/domain/weight";

const dayIndex = (from: string, d: string) => Math.round((Date.parse(d) - Date.parse(from)) / 86_400_000);

/**
 * Daily weigh-ins as dots and the 7-day trend as a line. The SVG stretches to its box while strokes
 * keep their width, and labels are HTML, so text stays readable from phone to laptop.
 */
export function WeightChart({ series, to, units }: { series: WeightPoint[]; to: string; units: "metric" | "imperial" }) {
  const show = (kg: number) => displayWeight(kg, units).value;
  const values = series.flatMap((p) => [show(p.kg), show(p.trendKg)]);
  const lo = Math.floor(Math.min(...values) - 0.5);
  const hi = Math.ceil(Math.max(...values) + 0.5);
  // Start a day before the first reading so the first dot isn't on the edge.
  const from = addDays(series[0]!.localDate, -1);
  const span = Math.max(1, dayIndex(from, to));
  const x = (d: string) => (dayIndex(from, d) / span) * 100;
  const y = (v: number) => ((hi - v) / (hi - lo)) * 100;
  const last = series.at(-1)!;
  const unit = displayWeight(0, units).unit;
  const ticks = [hi, (lo + hi) / 2, lo];

  return (
    <figure className="m-0">
      <div className="grid grid-cols-[2.5rem_1fr] gap-2">
        <div className="relative h-44 text-right text-xs tabular-nums text-muted" aria-hidden="true">
          {ticks.map((v) => (
            <span key={v} className="absolute right-0 -translate-y-1/2" style={{ top: `${y(v)}%` }}>
              {v}
            </span>
          ))}
        </div>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-44 w-full overflow-visible" role="img" aria-label={`Weight from ${series[0]!.localDate} to ${to}. Latest trend ${show(last.trendKg)} ${unit}.`}>
          {ticks.map((v) => (
            <line key={v} x1="0" x2="100" y1={y(v)} y2={y(v)} className="stroke-line" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          ))}
          {series.map((p) => (
            <path key={p.localDate} d={`M${x(p.localDate)} ${y(show(p.kg))}h0`} className="stroke-muted opacity-60" strokeWidth="7" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          ))}
          {series.length > 1 && (
            <polyline
              points={series.map((p) => `${x(p.localDate)},${y(show(p.trendKg))}`).join(" ")}
              fill="none"
              className="stroke-accent"
              strokeWidth="2.5"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
      </div>
      <div className="ml-12 mt-1 flex justify-between text-xs text-muted" aria-hidden="true">
        <span>{series[0]!.localDate}</span>
        <span>{to}</span>
      </div>
      <figcaption className="mt-2 flex gap-4 text-xs text-muted">
        <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-muted opacity-60" /> Daily weigh-in</span>
        <span className="flex items-center gap-1"><span className="h-0.5 w-3 bg-accent" /> 7-day trend ({unit})</span>
      </figcaption>
    </figure>
  );
}
