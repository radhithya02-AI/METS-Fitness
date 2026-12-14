import { describe, expect, it } from "vitest";
import { newId } from "../ids";
import { customFoodInput } from "../nutrition/custom-food";
import { nutritionTargetInput } from "../profile";
import { weightLogInput } from "../weight";
import { workoutSessionInput } from "../workout";
import { mealEntryInput } from "../meal";
import { meal, target, weight, workout } from "../../test/fixtures";
import { activePlan, buildPlan, coachDay, customRotation, customSplitSchema, mondayIndex, planDayOn, trainingPlanInput, weekStart } from "./plan";
import { adherence, alignment, volumeTrendPct, weekProgress, weeklyVolume } from "./progress";
import { rankSplits, whyTop } from "./rank";
import { SPLITS, splitById, weekSchedule, type TrainingPrefs } from "./splits";

const prefs = (over: Partial<TrainingPrefs> = {}): TrainingPrefs => ({ daysPerWeek: 4, experience: "intermediate", equipment: "full_gym", focus: "muscle", sessionMinutes: 60, ...over });
const top = (p: TrainingPrefs, goal?: "lose" | "maintain" | "gain") => rankSplits(p, goal)[0]!.split.id;

describe("split catalogue", () => {
  it("has seven splits whose rotations fit their day counts", () => {
    expect(SPLITS).toHaveLength(7);
    for (const s of SPLITS) {
      expect(s.rotation.length, s.id).toBeLessThanOrEqual(s.days);
      expect(new Set(s.rotation.map((d) => d.key)).size).toBe(s.rotation.length);
      expect(s.rationale.length).toBeGreaterThan(40);
    }
    expect(splitById("ppl")?.name).toBe("Push / pull / legs");
    expect(splitById("nope")).toBeUndefined();
  });

  it("spreads rest days through the week", () => {
    expect(weekSchedule([{ key: "A" }, { key: "B" }], 3)).toEqual(["A", null, "B", null, "A", null, null]);
    expect(weekSchedule(splitById("upper_lower")!.rotation, 4)).toEqual(["U1", "L1", null, "U2", "L2", null, null]);
    expect(weekSchedule([{ key: "A" }], 9).filter(Boolean)).toHaveLength(7);
  });
});

describe("rankSplits", () => {
  it("is deterministic and scores 0-100", () => {
    const a = rankSplits(prefs());
    expect(rankSplits(prefs())).toEqual(a);
    for (const r of a) expect(r.score).toBeGreaterThanOrEqual(0), expect(r.score).toBeLessThanOrEqual(100);
    expect(a.map((r) => r.score)).toEqual([...a.map((r) => r.score)].sort((x, y) => y - x));
  });

  it("puts full body first for a 3-day beginner", () => {
    expect(top(prefs({ daysPerWeek: 3, experience: "beginner", focus: "general" }))).toBe("full_body");
    expect(top(prefs({ daysPerWeek: 3, experience: "beginner", focus: "fat_loss", equipment: "bodyweight" }), "lose")).toBe("full_body");
  });

  it("puts upper/lower or PHUL first for 4 days", () => {
    expect(top(prefs({ focus: "muscle" }))).toBe("upper_lower");
    // PHUL sessions run ~70 min, so it wins once there is time for them.
    expect(top(prefs({ focus: "strength", sessionMinutes: 75 }))).toBe("phul");
  });

  it("matches 5 and 6 day lifters to the hybrid, PPL and Arnold", () => {
    expect(top(prefs({ daysPerWeek: 5 }), "gain")).toBe("ppl_ul");
    expect(top(prefs({ daysPerWeek: 6, experience: "advanced" }), "gain")).toBe("ppl");
    expect(rankSplits(prefs({ daysPerWeek: 6, experience: "advanced" })).slice(0, 3).map((r) => r.split.id)).toContain("arnold");
  });

  it("never ranks a 6-day split first for someone with 3 days", () => {
    const r = rankSplits(prefs({ daysPerWeek: 3, experience: "advanced", focus: "muscle" }));
    expect(r[0]!.split.days).toBeLessThanOrEqual(3);
    const ppl = r.find((x) => x.split.id === "ppl")!;
    expect(ppl.cautions.join(" ")).toMatch(/Needs 6 days/);
  });

  it("explains itself", () => {
    const r = rankSplits(prefs({ daysPerWeek: 4, equipment: "dumbbells" }));
    expect(r[0]!.reasons[0]).toMatch(/exactly 4 days/);
    expect(r.find((x) => x.split.id === "body_part")!.cautions.join(" ")).toMatch(/once a week/);
    expect(r.find((x) => x.split.id === "phul")!.cautions.join(" ")).toMatch(/dumbbells/);
    expect(whyTop(r, prefs({ daysPerWeek: 4, equipment: "dumbbells" }))).toMatch(/fits you best.*scores \d+ against \d+/);
    expect(whyTop([], prefs())).toBe("");
    expect(rankSplits(prefs({ sessionMinutes: 30 }))[0]!.cautions.join(" ")).toMatch(/you have 30/);
    expect(rankSplits(prefs({ daysPerWeek: 7 }), "maintain").find((x) => x.split.id === "full_body")!.reasons.join(" ")).toMatch(/leaving extra recovery/);
  });
});

describe("plans", () => {
  const today = "2026-12-14"; // a Monday

  it("builds a valid coach plan for every split and setup", () => {
    for (const split of SPLITS) {
      for (const equipment of ["full_gym", "dumbbells", "bodyweight"] as const) {
        for (const experience of ["beginner", "advanced"] as const) {
          const plan = buildPlan({ id: newId(), split, prefs: prefs({ equipment, experience, daysPerWeek: 7 }), mode: "coach", today });
          const parsed = trainingPlanInput.safeParse(plan);
          expect(parsed.success, `${split.id} ${equipment}`).toBe(true);
          expect(plan.schedule.filter(Boolean)).toHaveLength(split.days);
          for (const d of plan.days) expect(d.exercises.length).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });

  it("chooses exercises for the equipment and reps for the day", () => {
    const phul = splitById("phul")!;
    const power = coachDay(phul.rotation[0]!, prefs({ focus: "muscle" }));
    expect(power.exercises[0]).toMatchObject({ name: "Barbell bench press", repsMin: 3, repsMax: 5 });
    const home = coachDay(phul.rotation[0]!, prefs({ equipment: "bodyweight" }));
    expect(home.exercises[0]!.name).toBe("Push-up");
    const strength = coachDay(splitById("upper_lower")!.rotation[0]!, prefs({ focus: "strength" }));
    expect(strength.exercises[0]).toMatchObject({ repsMin: 4, repsMax: 6 });
    const advanced = coachDay(splitById("upper_lower")!.rotation[0]!, prefs({ experience: "advanced" }));
    expect(advanced.exercises[0]!.sets).toBe(4);
  });

  it("fits the session length", () => {
    const day = splitById("ppl")!.rotation[0]!;
    expect(coachDay(day, prefs({ sessionMinutes: 30 })).exercises).toHaveLength(3);
    expect(coachDay(day, prefs({ sessionMinutes: 120 })).exercises).toHaveLength(6);
  });

  it("uses fewer days when the person has fewer, and starts manual days empty", () => {
    const plan = buildPlan({ id: newId(), split: splitById("ppl")!, prefs: prefs({ daysPerWeek: 3 }), mode: "manual", today });
    expect(plan.schedule).toEqual(["P1", null, "PL1", null, "L1", null, null]);
    expect(plan.days.every((d) => d.exercises.length === 0)).toBe(true);
  });

  it("plans a custom split from its muscles", () => {
    const custom = customSplitSchema.parse({ name: "My split", days: [{ name: "Chest and arms", muscles: ["chest", "biceps", "triceps"] }, { name: "Legs", muscles: ["quads", "hamstrings"] }] });
    const rotation = customRotation(custom);
    const plan = buildPlan({ id: newId(), split: { id: "custom", name: custom.name, days: 2, rotation }, prefs: prefs({ daysPerWeek: 2 }), mode: "coach", today });
    expect(plan.schedule).toEqual(["D1", null, null, "D2", null, null, null]);
    expect(plan.days[0]!.exercises.map((e) => e.name).slice(0, 3)).toEqual(["Barbell bench press", "EZ-bar curl", "Cable triceps pushdown"]);
    expect(trainingPlanInput.safeParse(plan).success).toBe(true);
  });

  it("rejects broken plans", () => {
    const plan = buildPlan({ id: newId(), split: splitById("full_body")!, prefs: prefs(), mode: "coach", today });
    expect(trainingPlanInput.safeParse({ ...plan, schedule: [null, null, null, null, null, null, null] }).success).toBe(false);
    expect(trainingPlanInput.safeParse({ ...plan, schedule: ["Z", null, null, null, null, null, null] }).success).toBe(false);
    expect(trainingPlanInput.safeParse({ ...plan, days: [plan.days[0], plan.days[0]] }).success).toBe(false);
    expect(trainingPlanInput.safeParse({ ...plan, days: [{ ...plan.days[0]!, exercises: [{ name: "x", sets: 3, repsMin: 10, repsMax: 8 }] }] }).success).toBe(false);
  });

  it("finds the day for a date and the active plan", () => {
    const plan = buildPlan({ id: newId(), split: splitById("full_body")!, prefs: prefs(), mode: "coach", today });
    expect(mondayIndex("2026-12-14")).toBe(0);
    expect(mondayIndex("2026-12-20")).toBe(6);
    expect(weekStart("2026-12-17")).toBe("2026-12-14");
    expect(planDayOn(plan, "2026-12-16")?.key).toBe("B");
    expect(planDayOn(plan, "2026-12-15")).toBeNull();
    const older = { ...plan, updatedAt: "2026-12-01T00:00:00Z" };
    const newer = { ...plan, id: "n", updatedAt: "2026-12-10T00:00:00Z" };
    expect(activePlan([older, newer])?.id).toBe("n");
    expect(activePlan([{ ...newer, active: false }])).toBeNull();
  });
});

describe("progress alignment", () => {
  const ex = newId();
  const plan = buildPlan({ id: newId(), split: splitById("full_body")!, prefs: prefs(), mode: "coach", today: "2026-11-23" });
  const w = (localDate: string, status = "completed") => workoutSessionInput.parse(workout(ex, { localDate, occurredAt: `${localDate}T10:00:00Z`, status }));

  it("tracks this week's split days", () => {
    const wp = weekProgress(plan, [w("2026-12-14"), w("2026-12-15")], "2026-12-16");
    expect(wp.planned).toBe(3);
    expect(wp.days.map((d) => d.key)).toEqual(["A", null, "B", null, "A", null, null]);
    expect(wp.days[0]!.done).toBe(true);
    expect(wp.days[2]!.isToday).toBe(true);
    // Monday on plan plus Tuesday's extra session.
    expect(wp.completed).toBe(2);
  });

  it("measures adherence from the plan start, capped per week", () => {
    const workouts = [w("2026-11-23"), w("2026-11-25"), w("2026-11-27"), w("2026-11-28"), w("2026-12-02"), w("2026-12-09", "planned")];
    const a = adherence(plan, workouts, "2026-12-14", 4);
    expect(a.weeks.map((x) => [x.planned, x.done])).toEqual([[3, 3], [3, 1], [3, 0], [1, 0]]);
    expect(a.pct).toBe(40);
    expect(adherence({ ...plan, startedOn: "2027-01-01" }, [], "2026-12-14").pct).toBeNull();
  });

  it("sums weekly volume and its trend", () => {
    const weeks = weeklyVolume([w("2026-11-10"), w("2026-11-24"), w("2026-12-08"), w("2026-12-09"), w("2026-12-10", "planned"), w("2026-12-14"), w("2025-01-01")], "2026-12-14", 6);
    expect(weeks.map((x) => x.sessions)).toEqual([1, 0, 1, 0, 2, 1]);
    expect(weeks[0]!.volumeKg).toBe(960);
    expect(weeks[0]!.workingSets).toBe(2);
    // Last two full weeks (0 + 2 sessions) against the two before (0 + 1); this week is ignored.
    expect(volumeTrendPct(weeks)).toBe(100);
    expect(volumeTrendPct(weeklyVolume([], "2026-12-14"))).toBeNull();
  });

  it("compares intake and weight trend with the targets", () => {
    const targets = [nutritionTargetInput.parse(target({ kcal: 2000, proteinG: 150, carbsG: 200, fatG: 67 }))];
    const meals = [
      mealEntryInput.parse(meal({ localDate: "2026-12-13", items: [{ name: "a", quantity: 1, unit: "g", grams: 1, kcal: 1800, proteinG: 120, carbsG: 0, fatG: 0 }] })),
      mealEntryInput.parse(meal({ localDate: "2026-12-14", items: [{ name: "a", quantity: 1, unit: "g", grams: 1, kcal: 2200, proteinG: 150, carbsG: 0, fatG: 0 }] })),
      mealEntryInput.parse(meal({ localDate: "2026-01-01" })),
    ];
    const weights = Array.from({ length: 14 }, (_, i) => weightLogInput.parse(weight(`2026-12-${String(i + 1).padStart(2, "0")}`, 85 - i * 0.07)));
    const a = alignment({ profile: { goalRateKgPerWeek: -0.5 }, targets, meals, weights, today: "2026-12-14" });
    expect(a).toMatchObject({ loggedDays: 2, avgKcal: 2000, avgProteinG: 135, kcalPct: 100, proteinPct: 90, pace: "on_pace" });
    expect(a.weightKgPerWeek).toBeCloseTo(-0.49, 1);
    expect(alignment({ profile: { goalRateKgPerWeek: 0.25 }, targets, meals, weights, today: "2026-12-14" }).pace).toBe("wrong_way");
    expect(alignment({ profile: { goalRateKgPerWeek: -1 }, targets, meals, weights, today: "2026-12-14" }).pace).toBe("too_slow");
    expect(alignment({ profile: { goalRateKgPerWeek: -0.2 }, targets, meals, weights, today: "2026-12-14" }).pace).toBe("too_fast");
    expect(alignment({ profile: { goalRateKgPerWeek: 0 }, targets, meals, weights, today: "2026-12-14" }).pace).toBe("too_fast");
    const empty = alignment({ profile: { goalRateKgPerWeek: 0 }, targets: [], meals: [], weights: [], today: "2026-12-14" });
    expect(empty).toMatchObject({ loggedDays: 0, avgKcal: null, target: null, kcalPct: null, pace: "unknown" });
  });
});

describe("custom foods", () => {
  it("accepts a label and rejects impossible numbers", () => {
    const ok = customFoodInput.safeParse({ id: newId(), name: "Protein bar", per100g: { kcal: 380, proteinG: 33, carbsG: 38, fatG: 11 }, pieceGrams: 60 });
    expect(ok.success).toBe(true);
    expect(customFoodInput.safeParse({ id: newId(), name: "x", per100g: { kcal: 100, proteinG: 60, carbsG: 50, fatG: 0 } }).success).toBe(false);
    expect(customFoodInput.safeParse({ id: newId(), name: "x", per100g: { kcal: 900, proteinG: 10, carbsG: 10, fatG: 10 } }).success).toBe(false);
  });
});
