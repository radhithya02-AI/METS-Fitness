import { z } from "zod";
import type { Nutrients } from "@/domain/assist";

/** A food database entry with nutrients per 100 g. */
type FoodMatch = { refId: string; description: string; per100g: Nutrients };
/** Finds the best entry for a search phrase; null when nothing usable matches. Throws on network errors. */
export type FoodLookup = (query: string) => Promise<FoodMatch | null>;

const FDC_SEARCH = "https://api.nal.usda.gov/fdc/v1/foods/search";
/** Generic foods with values per 100 g. Branded entries are per serving and vary by label, so they're left out. */
const DATA_TYPES = ["Foundation", "SR Legacy", "Survey (FNDDS)"];
const TIMEOUT_MS = 4000;
const CACHE_SIZE = 500;

const searchResponse = z.object({
  foods: z.array(
    z.object({
      fdcId: z.number(),
      description: z.string(),
      foodNutrients: z.array(z.object({ nutrientId: z.number(), unitName: z.string().optional(), value: z.number().optional() })).default([]),
    }),
  ),
});

/** FDC nutrient ids. Foundation foods often report energy only as Atwater factors (2048, 2047). */
const ENERGY_IDS = [1008, 2048, 2047];
const PROTEIN = 1003;
const FAT = 1004;
const CARBS = 1005;
const FIBER = 1079;

function per100gFrom(nutrients: z.infer<typeof searchResponse>["foods"][number]["foodNutrients"]): Nutrients | null {
  const get = (id: number) => nutrients.find((n) => n.nutrientId === id && n.unitName?.toUpperCase() !== "KJ")?.value;
  const kcal = ENERGY_IDS.map(get).find((v) => v !== undefined);
  const [proteinG, fatG, carbsG, fiberG] = [get(PROTEIN), get(FAT), get(CARBS), get(FIBER)];
  if (kcal === undefined || proteinG === undefined || fatG === undefined || carbsG === undefined) return null;
  return { kcal, proteinG, carbsG, fatG, ...(fiberG !== undefined && { fiberG }) };
}

/**
 * USDA FoodData Central search. Takes the first of the top results that has complete energy and
 * macro values. Lookups are cached in memory (least recently used out), in-flight ones included,
 * since the same foods come up again and again; failed lookups aren't cached.
 */
export function fdcLookup(apiKey: string, fetcher: typeof fetch = fetch): FoodLookup {
  const cache = new Map<string, Promise<FoodMatch | null>>();

  async function search(query: string): Promise<FoodMatch | null> {
    const res = await fetcher(FDC_SEARCH, {
      method: "POST",
      // The key goes in a header so it never appears in URLs or access logs.
      headers: { "content-type": "application/json", "x-api-key": apiKey },
      body: JSON.stringify({ query, dataType: DATA_TYPES, pageSize: 5 }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`FoodData Central answered ${res.status}`);
    for (const f of searchResponse.parse(await res.json()).foods) {
      const per100g = per100gFrom(f.foodNutrients);
      if (per100g) return { refId: `fdc:${f.fdcId}`, description: f.description, per100g };
    }
    return null;
  }

  return (query) => {
    const key = query.trim().toLowerCase();
    const hit = cache.get(key) ?? search(key);
    cache.delete(key);
    cache.set(key, hit);
    if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!);
    hit.catch(() => cache.get(key) === hit && cache.delete(key));
    return hit;
  };
}
