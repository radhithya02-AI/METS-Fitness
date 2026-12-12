import type { Fact } from "./contracts";

/** Numbers this small read as counts ("2 suggestions", "3 sets") rather than claims about the user. */
const SMALL = 10;

const numbersIn = (text: string): number[] => (text.match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => Number(n.replace(",", ".")));

/** A number matches a fact when it equals the fact's value at the precision the message used. */
function matches(n: number, value: number): boolean {
  const decimals = (String(n).split(".")[1] ?? "").length;
  const f = 10 ** decimals;
  return Math.round(value * f) / f === n || Math.round(value) === n;
}

/**
 * Grounding check for coaching output: cited ids must exist, and every number above 10 in the
 * message must match one of the facts. Returns the problems found; empty means grounded.
 */
export function groundingProblems(output: { message: string; citedFactIds: string[] }, facts: readonly Fact[]): string[] {
  const ids = new Set(facts.map((f) => f.id));
  const problems = output.citedFactIds.filter((id) => !ids.has(id)).map((id) => `cites unknown fact ${id}`);
  for (const n of numbersIn(output.message)) {
    if (n > SMALL && !facts.some((f) => matches(n, f.value))) problems.push(`number ${n} is not in the facts`);
  }
  return problems;
}
