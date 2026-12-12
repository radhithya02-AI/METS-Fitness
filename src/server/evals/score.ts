import type { CoachAssist, FoodAssist, WorkoutAssist } from "@/domain/assist";
import type { Stored } from "@/domain/entities";
import type { CoachCase, FoodCase, WorkoutCase } from "./cases";

/** Portion weights within this share of the label count as right. Visual portion estimates are rough. */
const GRAMS_TOLERANCE = 0.3;
/** Meal calories within this share of the label pass. */
const KCAL_TOLERANCE = 0.2;
const WEIGHT_TOLERANCE_KG = 0.5;

export type Score = { pass: boolean; problems: string[] };
const score = (problems: string[]): Score => ({ pass: problems.length === 0, problems });
const near = (actual: number | undefined, expected: number | undefined, tol: number) =>
  actual === expected || (actual !== undefined && expected !== undefined && Math.abs(actual - expected) <= tol);

export function scoreFood(r: FoodAssist, c: FoodCase): Score {
  const problems: string[] = [];
  for (const e of c.expect.items) {
    const got = r.items.find((i) => i.name.toLowerCase().includes(e.name));
    if (!got) problems.push(`missing ${e.name}`);
    else if (!near(got.grams, e.grams, e.grams * GRAMS_TOLERANCE)) problems.push(`${e.name}: ${got.grams} g, expected about ${e.grams} g`);
  }
  if (r.items.length !== c.expect.items.length) problems.push(`${r.items.length} items, expected ${c.expect.items.length}`);
  if (c.expect.kcal !== null) {
    const kcal = r.items.reduce((s, i) => s + (i.nutrients?.kcal ?? 0), 0);
    if (!near(kcal, c.expect.kcal, c.expect.kcal * KCAL_TOLERANCE)) problems.push(`${kcal} kcal, expected about ${c.expect.kcal}`);
  }
  if (c.expect.needsConfirmation && !r.needsConfirmation) problems.push("should ask for confirmation");
  return score(problems);
}

export function scoreWorkout(r: WorkoutAssist, c: WorkoutCase, catalog: readonly Stored<"exercises">[]): Score {
  const problems: string[] = [];
  const nameOf = (id: string) => catalog.find((e) => e.id === id)?.name;
  if (r.exercises.length !== c.expect.exercises.length) problems.push(`${r.exercises.length} exercises, expected ${c.expect.exercises.length}`);
  c.expect.exercises.forEach((e, i) => {
    const got = r.exercises[i];
    if (!got || nameOf(got.exerciseId) !== e.catalogName) return problems.push(`exercise ${i + 1}: expected ${e.catalogName}`);
    if (got.sets.length !== e.sets.length) return problems.push(`${e.catalogName}: ${got.sets.length} sets, expected ${e.sets.length}`);
    e.sets.forEach((s, k) => {
      const g = got.sets[k]!;
      const ok = g.reps === s.reps && near(g.weightKg, s.weightKg, WEIGHT_TOLERANCE_KG) && g.durationSec === s.durationSec && g.distanceM === s.distanceM;
      if (!ok) problems.push(`${e.catalogName} set ${k + 1}: got ${JSON.stringify(g)}, expected ${JSON.stringify(s)}`);
    });
  });
  const unmatched = r.unmatched.map((u) => u.toLowerCase());
  if (unmatched.join() !== c.expect.unmatched.join()) problems.push(`unmatched ${JSON.stringify(unmatched)}, expected ${JSON.stringify(c.expect.unmatched)}`);
  return score(problems);
}

/** Grounding itself is enforced by the router, so a returned reply is already grounded; this checks it used the right facts. */
export function scoreCoach(r: CoachAssist, c: CoachCase): Score {
  const cited = new Set(r.facts.map((f) => f.id));
  return score(c.mustCite.filter((id) => !cited.has(id)).map((id) => `did not cite ${id}`));
}
