"use client";

import { useEffect, useRef, useState } from "react";
import { hueColor } from "../macros";
import { prefersReducedMotion } from "../motion/use-count-up";
import type { EnergyScene, Ring } from "./energy-scene";

const RADII = [46, 38, 30, 22];

/** Flat rings: shown while the 3D scene loads, and instead of it where WebGL isn't available. */
function FlatRings({ rings }: { rings: Ring[] }) {
  return (
    <svg viewBox="0 0 100 100" className="absolute inset-[9%]">
      {rings.map((r, i) => (
        <g key={r.hue} transform="rotate(-90 50 50)" fill="none" strokeWidth="4.6" strokeLinecap="round">
          <circle cx="50" cy="50" r={RADII[i]} className="stroke-surface-2" />
          <circle cx="50" cy="50" r={RADII[i]} pathLength="100" strokeDasharray={`${Math.min(1, r.progress) * 100} 100`} style={{ stroke: hueColor(r.hue) }} />
        </g>
      ))}
    </svg>
  );
}

/**
 * The 3D energy core. three.js loads in its own chunk after first paint, only on pages that show this, so
 * it never delays the numbers next to it. Purely visual: the same values are always written out as text.
 */
export function EnergyCore({ rings, energy, className = "" }: { rings: Ring[]; energy: number; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<EnergyScene | null>(null);
  const [mode, setMode] = useState<"loading" | "3d" | "flat">("loading");
  const latest = useRef({ rings, energy });
  latest.current = { rings, energy };

  useEffect(() => {
    let cancelled = false;
    import("./energy-scene")
      .then(({ createEnergyScene }) => {
        if (cancelled || !canvas.current) return;
        scene.current = createEnergyScene(canvas.current, { ...latest.current, animate: !prefersReducedMotion(), onContextLost: () => setMode("flat") });
        setMode("3d");
      })
      .catch(() => !cancelled && setMode("flat"));
    return () => {
      cancelled = true;
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  const key = JSON.stringify(latest.current);
  useEffect(() => scene.current?.update(latest.current), [key]);

  return (
    <div aria-hidden="true" className={`relative aspect-square w-full ${className}`}>
      {/* The glow is CSS, not WebGL: free to composite and it still shows when the canvas can't. */}
      <div className="core-glow absolute inset-[18%] rounded-full" />
      {mode !== "3d" && <FlatRings rings={rings} />}
      <canvas ref={canvas} className={`absolute inset-0 size-full transition-opacity duration-700 ${mode === "3d" ? "opacity-100" : "opacity-0"}`} />
    </div>
  );
}
