import type { Fact } from "@/domain/assist";

/** Whole numbers this small read as counts ("2 ideas", "one more set") rather than claims about the user. */
const MAX_COUNT = 3;

/** Numbers in the text, reading "1,850" as 1850 and "81,8" as 81.8. Signs are dropped, so facts are never negative. */
const numbersIn = (text: string): number[] =>
  (text.replace(/(\d),(?=\d{3}(?!\d))/g, "$1").match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => Number(n.replace(",", ".")));

/** A number matches a fact when it equals the fact's value at the precision the message used. */
function matches(n: number, value: number): boolean {
  const decimals = (String(n).split(".")[1] ?? "").length;
  const f = 10 ** decimals;
  return Math.round(value * f) / f === n || Math.round(value) === n;
}

/**
 * Grounding check for coaching output: cited ids must exist, and every number in the message other
 * than a small count must match one of the facts. Returns the problems found; empty means grounded.
 */
export function groundingProblems(output: { message: string; citedFactIds: string[] }, facts: readonly Fact[]): string[] {
  const ids = new Set(facts.map((f) => f.id));
  // Numbers in the facts' own labels ("last 7 days") may be repeated.
  const inLabels = new Set(facts.flatMap((f) => numbersIn(f.label)));
  const problems = output.citedFactIds.filter((id) => !ids.has(id)).map((id) => `cites unknown fact ${id}`);
  for (const n of numbersIn(output.message)) {
    if (!(Number.isInteger(n) && n <= MAX_COUNT) && !inLabels.has(n) && !facts.some((f) => matches(n, f.value))) problems.push(`number ${n} is not in the facts`);
  }
  return problems;
}
