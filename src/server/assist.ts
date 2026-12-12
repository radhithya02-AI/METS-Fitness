import { runTask, type Adapters } from "@/ai/router";
import type { RouterConfig } from "@/ai/router-config";
import { coachingFacts } from "@/ai/facts";
import type { Repositories } from "@/data/repositories";
import { nutrientsForGrams, type CoachAssist, type Fact, type FoodAssist, type WorkoutAssist } from "@/domain/assist";
import type { Stored } from "@/domain/entities";
import { ok, type Result } from "@/domain/result";
import { daySummary } from "@/domain/summary";
import { addDays } from "@/domain/time";
import { TREND_WINDOW_DAYS } from "@/domain/weight";
import type { FoodLookup } from "./fdc";

export type AssistDeps = { adapters: Adapters; config: RouterConfig; foods: FoodLookup | null };

/**
 * Meal text to draft food items. The model only names foods and estimates grams; calories and macros
 * come from the food database scaled to those grams. Items without a match keep empty nutrients and
 * the draft is flagged for confirmation, so a guess is never saved as a fact.
 */
export async function assistFood(text: string, deps: AssistDeps): Promise<Result<FoodAssist>> {
  const r = await runTask("food_parse", { text }, deps);
  if (!r.ok) return r;
  const items = await Promise.all(
    r.value.output.items.map(async ({ name, quantity, unit, grams, confidence, fdcQuery }) => {
      const match = deps.foods ? await deps.foods(fdcQuery).catch((e: unknown) => (console.warn("[fdc] lookup failed:", e instanceof Error ? e.message : e), null)) : null;
      return {
        name,
        quantity,
        unit,
        grams,
        confidence,
        nutrients: match && nutrientsForGrams(match.per100g, grams),
        ...(match && { foodRefId: match.refId, matchedName: match.description, per100g: match.per100g }),
      };
    }),
  );
  return ok({ items, needsConfirmation: r.value.needsConfirmation || items.some((i) => !i.nutrients), model: r.value.model });
}

/** Lower-case words, in any script, with plural "s" dropped: "Pull-ups" → ["pull", "up"]. */
const words = (s: string) => (s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).map((w) => (w.length > 2 ? w.replace(/s$/, "") : w));
const sameWords = (a: string[], b: string[]) => a.length === b.length && a.every((w, i) => w === b[i]);
const allIn = (part: string[], whole: string[]) => part.length > 0 && part.every((w) => whole.includes(w));

/** The catalog exercise a parsed name refers to: same words, or the only one whose words contain, or are contained in, the name's. */
function findExercise(name: string, catalog: readonly Stored<"exercises">[]): Stored<"exercises"> | undefined {
  const n = words(name);
  if (!n.length) return undefined;
  const named = catalog.map((e) => ({ e, w: words(e.name) }));
  const exact = named.find(({ w }) => sameWords(w, n));
  if (exact) return exact.e;
  const partial = named.filter(({ w }) => allIn(n, w) || allIn(w, n));
  return partial.length === 1 ? partial[0]!.e : undefined;
}

/** The model sees at most this many of the user's exercise names. */
const MAX_NAMES = 300;

/** Workout text to draft exercises from the user's own catalog. Names not in the catalog are reported, not created. */
export async function assistWorkout(text: string, catalog: readonly Stored<"exercises">[], deps: AssistDeps): Promise<Result<WorkoutAssist>> {
  const r = await runTask("workout_parse", { text, exerciseNames: catalog.slice(0, MAX_NAMES).map((e) => e.name) }, deps);
  if (!r.ok) return r;
  const exercises: WorkoutAssist["exercises"] = [];
  const unmatched: string[] = [];
  for (const ex of r.value.output.exercises) {
    const found = findExercise(ex.name, catalog);
    if (found) exercises.push({ exerciseId: found.id, exerciseKind: found.kind, sets: ex.sets });
    else unmatched.push(ex.name);
  }
  return ok({ exercises, unmatched, needsConfirmation: r.value.needsConfirmation || unmatched.length > 0, model: r.value.model });
}

/** A short coaching reply that may only quote the user's own numbers for that day and the 6 days before. */
export async function assistCoach(
  { userId, repos }: { userId: string; repos: Repositories },
  localDate: string,
  question: string | undefined,
  deps: AssistDeps,
): Promise<Result<CoachAssist>> {
  const from = addDays(localDate, -(TREND_WINDOW_DAYS - 1));
  const range = { from, to: localDate };
  const [targets, meals, workouts, weights, habits, habitLogs, [profile]] = await Promise.all([
    repos.targets.list(userId),
    repos.meals.list(userId, range),
    repos.workouts.list(userId, range),
    // The trend on the first day of the week needs the week before it too.
    repos.weights.list(userId, { from: addDays(from, -(TREND_WINDOW_DAYS - 1)), to: localDate }),
    repos.habits.list(userId),
    repos.habitLogs.list(userId, range),
    repos.profile.list(userId),
  ]);
  const week = Array.from({ length: TREND_WINDOW_DAYS }, (_, i) =>
    daySummary({ localDate: addDays(from, i), targets, meals, workouts, weights, habits, habitLogs }));
  return coachFromFacts(coachingFacts(week.at(-1)!, week, profile?.unitSystem ?? "metric"), question, deps);
}

/** Runs coaching on a fact list. The router rejects any reply that quotes a number not in the facts. */
export async function coachFromFacts(facts: Fact[], question: string | undefined, deps: AssistDeps): Promise<Result<CoachAssist>> {
  const r = await runTask("coaching", { facts, ...(question && { question }) }, deps);
  if (!r.ok) return r;
  const cited = new Set(r.value.output.citedFactIds);
  return ok({ message: r.value.output.message, facts: facts.filter((f) => cited.has(f.id)), model: r.value.model });
}
