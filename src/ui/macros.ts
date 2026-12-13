import type { MacroTotals } from "@/domain/meal";

export type Hue = "kcal" | "protein" | "carbs" | "fat";

/** The four tracked numbers, each with its hue. Order is outermost ring first. */
export const MACROS = [
  { key: "kcal", label: "Calories", unit: "kcal", hue: "kcal" },
  { key: "proteinG", label: "Protein", unit: "g", hue: "protein" },
  { key: "carbsG", label: "Carbs", unit: "g", hue: "carbs" },
  { key: "fatG", label: "Fat", unit: "g", hue: "fat" },
] as const satisfies readonly { key: keyof MacroTotals; label: string; unit: string; hue: Hue }[];

/** A metric hue as a CSS color, tuned for text and bars in the current scheme. */
export const hueColor = (hue: Hue) => `var(--color-${hue})`;

/** Share of target eaten, 0 when there is no target. */
export const progressOf = (value: number, target: number | undefined) => (target ? value / target : 0);
