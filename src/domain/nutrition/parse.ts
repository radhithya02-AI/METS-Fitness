import { round } from "../base";
import { DISHES, FOODS, type Dish, type Food, type Per100g, type PortionUnit } from "./foods";

/** Units a parsed line can end up in. Mass and volume stay as typed; household units keep their count. */
export type LineUnit = "g" | "ml" | PortionUnit;

export type Nutrition = { kcal: number; proteinG: number; carbsG: number; fatG: number; fiberG: number };

export type ParsedLine = Nutrition & {
  /** The text this line came from, e.g. "80g soya chunks". */
  source: string;
  /** `food:<id>`, `dish:<id>` or `custom:<id>`. */
  ref: string;
  name: string;
  quantity: number;
  unit: LineUnit;
  grams: number;
  per100g: Per100g;
  /** Set when an amount had to be guessed, e.g. "No amount given: 1 bowl (150 g)". */
  assumption?: string;
  /** For a dish: its ingredients for this amount. */
  parts?: ParsedLine[];
};

export type ParsedMeal = { title?: string; lines: ParsedLine[]; unmatched: string[]; totals: Nutrition };

/** Calories and macros for a weight of a food: kcal whole, grams to 0.1. */
export function nutritionFor(per100g: Per100g, grams: number): Nutrition {
  const f = grams / 100;
  return {
    kcal: Math.round(per100g.kcal * f),
    proteinG: round(per100g.proteinG * f, 1),
    carbsG: round(per100g.carbsG * f, 1),
    fatG: round(per100g.fatG * f, 1),
    fiberG: round(per100g.fiberG * f, 1),
  };
}

export function sumNutrition(items: readonly Nutrition[]): Nutrition {
  const t = items.reduce((a, i) => ({ kcal: a.kcal + i.kcal, proteinG: a.proteinG + i.proteinG, carbsG: a.carbsG + i.carbsG, fatG: a.fatG + i.fatG, fiberG: a.fiberG + i.fiberG }), { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 });
  return { kcal: Math.round(t.kcal), proteinG: round(t.proteinG, 1), carbsG: round(t.carbsG, 1), fatG: round(t.fatG, 1), fiberG: round(t.fiberG, 1) };
}

// ---------------------------------------------------------------------------------------------- words

const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, single: 1, half: 0.5, quarter: 0.25, two: 2, couple: 2, three: 3, four: 4, five: 5, six: 6,
  seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, dozen: 12,
};

type MassUnit = "g" | "kg" | "ml" | "l" | "glass";
const UNIT_WORDS: Record<string, MassUnit | PortionUnit | "plate"> = {
  g: "g", gm: "g", gms: "g", gram: "g", grams: "g", gr: "g", grm: "g",
  kg: "kg", kgs: "kg", kilo: "kg", kilogram: "kg", kilograms: "kg",
  ml: "ml", mls: "ml", millilitre: "ml", milliliter: "ml", millilitres: "ml", milliliters: "ml",
  l: "l", ltr: "l", litre: "l", liter: "l", litres: "l", liters: "l",
  glass: "glass", glasses: "glass",
  cup: "cup", cups: "cup", mug: "cup", mugs: "cup",
  bowl: "bowl", bowls: "bowl", katori: "bowl", katoris: "bowl",
  tbsp: "tbsp", tbs: "tbsp", tablespoon: "tbsp", tablespoons: "tbsp", tbsps: "tbsp",
  tsp: "tsp", teaspoon: "tsp", teaspoons: "tsp", tsps: "tsp",
  piece: "piece", pieces: "piece", pc: "piece", pcs: "piece", no: "piece", nos: "piece", whole: "piece",
  slice: "slice", slices: "slice",
  scoop: "scoop", scoops: "scoop",
  serving: "serving", servings: "serving", portion: "serving", portions: "serving", plate: "plate", plates: "plate",
  handful: "handful", handfuls: "handful", fistful: "handful",
  clove: "clove", cloves: "clove", pod: "clove", pods: "clove",
  inch: "inch", inches: "inch",
};
const SIZES: Record<string, number> = { small: 0.7, medium: 1, med: 1, large: 1.3, big: 1.3, jumbo: 1.5 };
const FILLER = new Set(["of", "some", "about", "around", "approx", "roughly", "x", "the", "fresh", "chopped", "sliced", "diced", "fried", "homemade", "my", "few", "little", "bit", "full"]);

/** Plural to singular for matching: tomatoes → tomato, rotis → roti, strawberries → strawberry. */
export function singular(word: string): string {
  if (word.length <= 3 || word.endsWith("ss") || word.endsWith("us")) return word;
  if (word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.endsWith("oes")) return word.slice(0, -2);
  if (/(sh|ch|x)es$/.test(word)) return word.slice(0, -2);
  return word.endsWith("s") ? word.slice(0, -1) : word;
}

const tokens = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/½/g, " 1/2 ").replace(/¼/g, " 1/4 ").replace(/¾/g, " 3/4 ")
    .replace(/(\d)([a-z])/g, "$1 $2")
    .replace(/([a-z])(\d)/g, "$1 $2")
    .replace(/[^a-z0-9./\s-]/g, " ")
    .replace(/-/g, " ")
    .split(/\s+/)
    .filter(Boolean);

const parseNumber = (t: string): number | undefined => {
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
  const frac = /^(\d+)\/(\d+)$/.exec(t);
  if (frac && Number(frac[2]) > 0) return Number(frac[1]) / Number(frac[2]);
  return NUMBER_WORDS[t];
};

// --------------------------------------------------------------------------------------- matching

type Candidate = { kind: "food"; food: Food; ref: string } | { kind: "dish"; dish: Dish; ref: string };
type Index = { words: string[]; candidate: Candidate }[];

const normal = (s: string) => tokens(s).map(singular);

function buildIndex(foods: readonly Food[], custom: readonly Food[]): Index {
  const index: Index = [];
  const add = (names: readonly string[], candidate: Candidate) => {
    for (const n of new Set(names)) index.push({ words: normal(n), candidate });
  };
  // User foods first: on a tie, the user's own label wins over the built-in entry.
  for (const food of custom) add([food.name, ...food.aliases], { kind: "food", food, ref: `custom:${food.id}` });
  for (const food of foods) add([food.name.replace(/\(.*?\)/g, ""), ...food.aliases], { kind: "food", food, ref: `food:${food.id}` });
  for (const dish of DISHES) add([dish.name.replace(/\(.*?\)/g, ""), ...dish.aliases], { kind: "dish", dish, ref: `dish:${dish.id}` });
  return index;
}

const BUILT_IN_INDEX = buildIndex(FOODS, []);
const FOOD_BY_ID = new Map(FOODS.map((f) => [f.id, f]));

/** Where `needle` appears as consecutive words in `hay`, or -1. */
function findRun(hay: readonly string[], needle: readonly string[]): number {
  outer: for (let i = 0; i + needle.length <= hay.length; i++) {
    for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
    return i;
  }
  return -1;
}

/** The longest name found in the words. On equal length, dishes win at top level and foods inside a recipe list. */
function bestMatch(words: readonly string[], index: Index, preferDish: boolean): { candidate: Candidate; at: number; length: number } | null {
  let best: { candidate: Candidate; at: number; length: number; score: number } | null = null;
  for (const entry of index) {
    if (entry.words.length === 0) continue;
    const at = findRun(words, entry.words);
    if (at < 0) continue;
    const kindBonus = (entry.candidate.kind === "dish") === preferDish ? 0.5 : 0;
    const score = entry.words.length * 10 + kindBonus + (entry.words.length === words.length ? 1 : 0);
    if (!best || score > best.score) best = { candidate: entry.candidate, at, length: entry.words.length, score };
  }
  return best;
}

// -------------------------------------------------------------------------------------- amounts

type Amount = { quantity: number; unit: MassUnit | PortionUnit | "plate" | null; size: number; explicit: boolean };

/** Pulls the amount out of a segment's words and returns the words left for the food name. */
function readAmount(words: readonly string[]): { amount: Amount; rest: string[] } {
  let quantity: number | undefined;
  let unit: Amount["unit"] = null;
  let size = 1;
  const rest: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    const n = parseNumber(w);
    // "1 1/2" adds up; "a" alone only counts before a unit or food.
    if (n !== undefined && !(w === "a" && quantity !== undefined)) {
      const next = words[i + 1];
      const nextFrac = next && /^\d+\/\d+$/.test(next) ? parseNumber(next) : undefined;
      quantity = (quantity ?? 0) + n + (nextFrac ?? 0);
      if (nextFrac !== undefined) i++;
      continue;
    }
    if (UNIT_WORDS[w] && unit === null) {
      unit = UNIT_WORDS[w]!;
      continue;
    }
    if (SIZES[w] !== undefined) {
      size = SIZES[w]!;
      continue;
    }
    if (FILLER.has(w)) continue;
    rest.push(singular(w));
  }
  return { amount: { quantity: quantity ?? 1, unit, size, explicit: quantity !== undefined || unit !== null }, rest };
}

const GENERIC_ML: Partial<Record<PortionUnit, number>> = { tsp: 5, tbsp: 15, cup: 240 };
const FALLBACK_G: Partial<Record<PortionUnit, number>> = { bowl: 150, serving: 150, handful: 30, slice: 30, piece: 100, scoop: 30, clove: 3, inch: 5 };

const UNIT_LABEL: Record<PortionUnit, string> = { piece: "piece", slice: "slice", cup: "cup", bowl: "bowl", tbsp: "tbsp", tsp: "tsp", scoop: "scoop", serving: "serving", handful: "handful", clove: "clove", inch: "inch" };
const plural = (q: number, unit: string) => `${round(q, 2)} ${unit}${q === 1 || unit.endsWith("s") ? "" : "s"}`;

/** Grams for an amount of a food, saying so when a household measure had to be assumed. */
function gramsFor(food: Food, amount: Amount): { grams: number; unit: LineUnit; quantity: number; assumption?: string } {
  const density = food.density ?? 1;
  const q = amount.quantity;
  switch (amount.unit) {
    case "g": return { grams: q, unit: "g", quantity: q };
    case "kg": return { grams: q * 1000, unit: "g", quantity: q * 1000 };
    case "ml": return { grams: q * density, unit: "ml", quantity: q };
    case "l": return { grams: q * 1000 * density, unit: "ml", quantity: q * 1000 };
    case "glass": return { grams: q * 250 * density, unit: "ml", quantity: q * 250, assumption: "A glass is taken as 250 ml." };
    case "plate": return portion(food, "serving", q, amount.size);
    case null: {
      if (!amount.explicit) return portion(food, food.portions.piece ? "piece" : (food.defaultUnit ?? (food.portions.bowl ? "bowl" : "serving")), 1, amount.size, true);
      // A bare number: a count for foods that come in pieces, otherwise grams once it's big enough to be a weight.
      if (food.portions.piece && q <= 20) return portion(food, "piece", q, amount.size);
      if (food.defaultUnit && q <= 10) return portion(food, food.defaultUnit, q, amount.size);
      if (q >= 10) return { grams: q, unit: "g", quantity: q, assumption: `Read "${q}" as ${q} g.` };
      return portion(food, food.portions.bowl ? "bowl" : "serving", q, amount.size);
    }
    default: return portion(food, amount.unit, q, amount.size);
  }
}

function portion(food: Food, unit: PortionUnit, q: number, size: number, noAmount = false) {
  const known = food.portions[unit] ?? (unit === "serving" ? (food.portions.bowl ?? food.portions.piece ?? food.portions.cup) : undefined);
  const each = known ?? (GENERIC_ML[unit] !== undefined ? GENERIC_ML[unit]! * (food.density ?? 1) : FALLBACK_G[unit]!);
  const scaled = unit === "piece" ? each * size : each;
  const grams = round(q * scaled, 1);
  const notes: string[] = [];
  if (noAmount) notes.push(`No amount given: ${plural(q, UNIT_LABEL[unit])} (${grams} g).`);
  else if (known === undefined) notes.push(`1 ${UNIT_LABEL[unit]} is taken as ${round(each, 1)} g.`);
  return { grams, unit, quantity: q, ...(notes.length > 0 && { assumption: notes.join(" ") }) };
}

// ----------------------------------------------------------------------------------------- lines

function foodLine(source: string, food: Food, ref: string, amount: Amount): ParsedLine {
  const g = gramsFor(food, amount);
  return { source, ref, name: food.name, quantity: round(g.quantity, 2), unit: g.unit, grams: round(g.grams, 1), per100g: food.per100g, ...nutritionFor(food.per100g, g.grams), ...(g.assumption && { assumption: g.assumption }) };
}

function dishLine(source: string, dish: Dish, ref: string, amount: Amount): ParsedLine {
  const servingGrams = dish.ingredients.reduce((s, [, g]) => s + g, 0);
  const byWeight = amount.unit === "g" || amount.unit === "kg";
  const grams = byWeight ? amount.quantity * (amount.unit === "kg" ? 1000 : 1) : amount.quantity * servingGrams;
  const factor = grams / servingGrams;
  const parts = dish.ingredients.map(([id, g]): ParsedLine => {
    const food = FOOD_BY_ID.get(id)!;
    return { source, ref: `food:${id}`, name: food.name, quantity: round(g * factor, 1), unit: "g", grams: round(g * factor, 1), per100g: food.per100g, ...nutritionFor(food.per100g, g * factor) };
  });
  const total = sumNutrition(parts);
  const per100g = perServing(parts, grams);
  return {
    source,
    ref,
    name: dish.name,
    quantity: byWeight ? round(grams, 1) : round(amount.quantity, 2),
    unit: byWeight ? "g" : "serving",
    grams: round(grams, 1),
    per100g,
    ...total,
    parts,
    ...(!amount.explicit && { assumption: `No amount given: 1 ${dish.servingName} (${Math.round(servingGrams)} g).` }),
  };
}

/** Per-100 g nutrients of a dish from its parts and their total weight. */
function perServing(parts: readonly ParsedLine[], grams: number): Per100g {
  const t = parts.reduce((a, p) => ({ kcal: a.kcal + p.kcal, proteinG: a.proteinG + p.proteinG, carbsG: a.carbsG + p.carbsG, fatG: a.fatG + p.fatG, fiberG: a.fiberG + p.fiberG }), { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 });
  const k = grams > 0 ? 100 / grams : 0;
  return { kcal: round(t.kcal * k, 1), proteinG: round(t.proteinG * k, 2), carbsG: round(t.carbsG * k, 2), fatG: round(t.fatG * k, 2), fiberG: round(t.fiberG * k, 2) };
}

function parseSegment(segment: string, index: Index, preferDish: boolean): { line: ParsedLine; name: string[] } | null {
  const { amount, rest } = readAmount(tokens(segment));
  if (rest.length === 0) return null;
  const match = bestMatch(rest, index, preferDish);
  if (!match) return null;
  const source = segment.trim();
  const c = match.candidate;
  const line = c.kind === "dish" ? dishLine(source, c.dish, c.ref, amount) : foodLine(source, c.food, c.ref, amount);
  return { line, name: rest.slice(match.at, match.at + match.length) };
}

const SPLIT = /\s*(?:[,;\n+&]|\band\b|\bplus\b)\s*/i;

/**
 * Reads a meal from free text, offline. Two shapes:
 * - A list: "2 rotis, 1 bowl dal, 1 tsp ghee" or "200g chicken breast and 150 g rice".
 * - A recipe: "Soya bhurji: 80g soya chunks, 1 onion, 1 tomato, 1 tsp oil". The title is kept; the list
 *   after the colon is read as ingredients, so a name like "soya" means the food, not the dish.
 * A dish name alone ("masala dosa", "1 plate chicken biryani") expands to its standard recipe.
 * Anything not recognised is returned in `unmatched` rather than guessed.
 */
export function parseMeal(text: string, customFoods: readonly Food[] = []): ParsedMeal {
  const index = customFoods.length ? buildIndex(FOODS, customFoods) : BUILT_IN_INDEX;
  const colon = text.indexOf(":");
  const title = colon > 0 ? text.slice(0, colon).trim() : undefined;
  const body = colon > 0 ? text.slice(colon + 1) : text;
  const inRecipe = colon > 0 && body.trim().length > 0;
  const lines: ParsedLine[] = [];
  const unmatched: string[] = [];
  const segments = (inRecipe ? body : text).split(SPLIT).map((s) => s.trim()).filter(Boolean);
  for (const segment of segments) {
    const whole = parseSegment(segment, index, !inRecipe);
    // "oats with banana" is two foods; "oats with milk" is one dish whose name has "with" in it.
    const sides = segment.split(/\s+with\s+/i);
    if (sides.length > 1 && !whole?.name.includes("with")) {
      const parsed = sides.map((side) => parseSegment(side, index, !inRecipe));
      if (parsed.every(Boolean)) {
        lines.push(...parsed.map((p) => p!.line));
        continue;
      }
    }
    if (whole) lines.push(whole.line);
    else unmatched.push(segment);
  }
  return { ...(title && { title }), lines, unmatched, totals: sumNutrition(lines) };
}

/** Per-100 g values for a built-in food or dish reference, so a saved meal can rescale when edited. */
export function per100gForRef(ref: string | undefined): Per100g | undefined {
  const [kind, id] = ref?.split(":") ?? [];
  if (kind === "food") return FOOD_BY_ID.get(id!)?.per100g;
  const dish = kind === "dish" ? DISHES.find((d) => d.id === id) : undefined;
  return dish && dishLine("", dish, ref!, { quantity: 1, unit: null, size: 1, explicit: true }).per100g;
}

/** A user's saved food in the shape the parser reads. */
export type CustomFoodSource = { id: string; name: string; aliases?: readonly string[]; per100g: Omit<Per100g, "fiberG"> & { fiberG?: number }; pieceGrams?: number; servingGrams?: number };

export function customFood(f: CustomFoodSource): Food {
  return {
    id: f.id,
    name: f.name,
    aliases: (f.aliases ?? []).map((a) => a.toLowerCase()),
    per100g: { ...f.per100g, fiberG: f.per100g.fiberG ?? 0 },
    portions: { ...(f.pieceGrams && { piece: f.pieceGrams }), ...(f.servingGrams && { serving: f.servingGrams }) },
    group: "custom",
  };
}
