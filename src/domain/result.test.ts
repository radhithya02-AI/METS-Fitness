import { describe, expect, it } from "vitest";
import { z } from "zod";
import { fail, parseWith } from "./result";

describe("result helpers", () => {
  it("marks only transient errors as retryable", () => {
    expect(fail("network", "x").ok === false && fail("network", "x")).toMatchObject({ error: { retryable: true } });
    expect(fail("validation", "x")).toMatchObject({ error: { retryable: false } });
  });
  it("maps zod issues to dotted field paths", () => {
    const r = parseWith(z.object({ items: z.array(z.object({ kcal: z.number() })), name: z.string() }), { items: [{ kcal: "x" }] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.error.fieldErrors ?? {}).sort()).toEqual(["items.0.kcal", "name"]);
  });
  it("uses _root for whole-object issues", () => {
    const r = parseWith(z.string(), 5);
    expect(!r.ok && r.error.fieldErrors?._root).toBeTruthy();
  });
});
