import { z } from "zod";
import { fixed, idSchema, text } from "../base";
import { macroKcal } from "../profile";

const per100 = fixed(0, 100, 1);
const KCAL_TOLERANCE = 0.2;
const MIN_KCAL_TO_CHECK = 50;

/**
 * A food the user saves from a label (a protein bar, a brand of paneer). The meal parser reads these
 * before the built-in table, so "1 bar" uses the user's own numbers.
 */
export const customFoodInput = z
  .object({
    id: idSchema,
    name: text(1, 80),
    aliases: z.array(text(1, 60)).max(10).default([]),
    per100g: z.object({ kcal: z.number().min(0).max(900), proteinG: per100, carbsG: per100, fatG: per100, fiberG: per100.optional() }),
    /** Weight of one piece (a bar, a slice), so "2 bars" works. */
    pieceGrams: fixed(0.1, 2000, 1).optional(),
    servingGrams: fixed(0.1, 2000, 1).optional(),
  })
  .superRefine((f, ctx) => {
    const { kcal, proteinG, carbsG, fatG } = f.per100g;
    if (proteinG + carbsG + fatG > 100.5) ctx.addIssue({ code: "custom", path: ["per100g"], message: "Protein, carbs and fat can't add up to more than 100 g per 100 g." });
    const fromMacros = macroKcal(proteinG, carbsG, fatG);
    if (kcal >= MIN_KCAL_TO_CHECK && Math.abs(fromMacros - kcal) > kcal * KCAL_TOLERANCE) {
      ctx.addIssue({ code: "custom", path: ["per100g", "kcal"], message: `Macros add up to ${Math.round(fromMacros)} kcal per 100 g, far from ${kcal}. Check the label.` });
    }
  });
export type CustomFood = z.output<typeof customFoodInput>;
