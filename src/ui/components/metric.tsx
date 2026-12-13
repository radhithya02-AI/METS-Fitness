import type { CSSProperties } from "react";

/** Entrance order for `.rise` and `.grow-x` animations (see globals.css). */
export const stagger = (i: number) => ({ "--i": i }) as CSSProperties;

/** The small glowing dot that tags a number with its metric's hue. */
export function HueDot({ color, className = "size-1.5" }: { color: string; className?: string }) {
  return <span aria-hidden="true" className={`shrink-0 rounded-full ${className}`} style={{ background: color, boxShadow: `0 0 10px -1px ${color}` }} />;
}

/** A thin bar filled to `share` (0..1, clamped) that grows in on entrance. Decorative unless given a label. */
export function Meter({ share, color, index = 0, className = "h-1", label }: { share: number; color: string; index?: number; className?: string; label?: { name: string; value: number; max: number } }) {
  const meter = label ? { role: "meter", "aria-label": label.name, "aria-valuenow": label.value, "aria-valuemin": 0, "aria-valuemax": label.max } : { "aria-hidden": true };
  return (
    <div {...meter} className={`overflow-hidden rounded-full bg-surface-2 ${className}`}>
      <div className="grow-x h-full rounded-full" style={{ ...stagger(index), width: `${Math.min(1, Math.max(0, share)) * 100}%`, background: color }} />
    </div>
  );
}
