import { describe, expect, it, vi } from "vitest";
import { fdcLookup } from "./fdc";

/** Search results shaped like FoodData Central's /foods/search reply (trimmed to the fields we read). */
const food = (fdcId: number, description: string, nutrients: [number, number, string?][]) => ({
  fdcId,
  description,
  dataType: "SR Legacy",
  foodNutrients: nutrients.map(([nutrientId, value, unitName = "G"]) => ({ nutrientId, nutrientName: "x", value, unitName })),
});
const reply = (body: unknown, status = 200) => vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response(JSON.stringify(body), { status }));

describe("fdcLookup", () => {
  it("returns the first complete match, keeps the key out of the URL, and caches", async () => {
    const f = reply({
      foods: [
        food(1, "Egg, whole, raw", [[1003, 12.6]]), // no energy: skipped
        food(2, "Egg, whole, cooked, fried", [[1008, 820, "kJ"], [2048, 196, "KCAL"], [1003, 13.6], [1004, 14.8], [1005, 0.8], [1079, 0]]),
      ],
    });
    const lookup = fdcLookup("secret", f as unknown as typeof fetch);
    const m = await lookup(" Egg whole fried ");
    expect(m).toEqual({ refId: "fdc:2", description: "Egg, whole, cooked, fried", per100g: { kcal: 196, proteinG: 13.6, fatG: 14.8, carbsG: 0.8, fiberG: 0 } });
    const [url, init] = f.mock.calls[0]!;
    expect(url).not.toContain("secret");
    expect(init).toMatchObject({ method: "POST", headers: { "x-api-key": "secret" } });
    expect(JSON.parse(init!.body as string)).toMatchObject({ query: "egg whole fried", dataType: ["Foundation", "SR Legacy", "Survey (FNDDS)"] });
    await Promise.all([lookup("egg whole fried"), lookup("EGG WHOLE FRIED")]);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("returns null when nothing has complete macros, and throws on HTTP errors", async () => {
    expect(await fdcLookup("k", reply({ foods: [food(3, "Sauce", [[1008, 50, "KCAL"]])] }) as unknown as typeof fetch)("sauce")).toBeNull();
    const down = reply({}, 429);
    const lookup = fdcLookup("k", down as unknown as typeof fetch);
    await expect(lookup("egg")).rejects.toThrow("429");
    await expect(lookup("egg")).rejects.toThrow("429"); // failures aren't cached
    expect(down).toHaveBeenCalledTimes(2);
  });

  it("evicts the least recently used entry when the cache is full", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ foods: [] })));
    const lookup = fdcLookup("k", f as unknown as typeof fetch);
    await lookup("food 0");
    for (let i = 1; i <= 500; i++) {
      await lookup(`food ${i}`);
      if (i === 250) await lookup("food 0"); // used again: moves to the back
    }
    await lookup("food 0");
    expect(f).toHaveBeenCalledTimes(501);
    await lookup("food 1");
    expect(f).toHaveBeenCalledTimes(502);
  });
});
