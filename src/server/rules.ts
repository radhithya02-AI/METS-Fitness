import type { Repositories } from "@/data/repositories";
import type { EntityName, EntityValue } from "@/domain/entities";
import { checkHabitLogValue } from "@/domain/habit";
import { mealWarnings } from "@/domain/meal";
import { checkAge, targetWarnings } from "@/domain/profile";
import { fail, ok, type Result, type Warning } from "@/domain/result";
import { addDays, checkLogDate, toLocalDate } from "@/domain/time";
import { dailyWeights, weightWarnings } from "@/domain/weight";

export type RuleContext = { userId: string; now: Date; repos: Repositories };

const none = ok<Warning[]>([]);

async function timezoneOf({ repos, userId }: RuleContext): Promise<string> {
  const [profile] = await repos.profile.list(userId);
  // Before a profile exists, use the zone where the day starts first, so "today" on any device is accepted.
  return profile?.timezone ?? "Etc/GMT-14";
}

type Rule<E extends EntityName> = (value: EntityValue<E>, ctx: RuleContext) => Promise<Result<Warning[]>>;

/** Checks that need the clock, the user's timezone or other records. Shape checks live in the schemas. */
const RULES: { [E in EntityName]: Rule<E> } = {
  profile: async (p, { now }) => {
    const age = checkAge(p.birthDate, toLocalDate(now, p.timezone));
    return age.ok ? none : age;
  },
  targets: async (t) => ok(targetWarnings(t)),
  exercises: async () => none,
  habits: async () => none,
  foods: async () => none,
  plans: async () => none,
  workouts: async (w, ctx) => {
    for (const id of new Set(w.exercises.map((e) => e.exerciseId))) {
      const ex = await ctx.repos.exercises.get(ctx.userId, id);
      if (!ex.ok) return fail("validation", "A workout references an exercise that doesn't exist.", { exercises: [id] });
    }
    return none;
  },
  meals: async (m) => ok(mealWarnings(m)),
  weights: async (w, { repos, userId }) => {
    const recent = await repos.weights.list(userId, { from: addDays(w.localDate, -1), to: w.localDate });
    return ok(weightWarnings(w, dailyWeights(recent.filter((r) => r.id !== w.id))));
  },
  habitLogs: async (log, { repos, userId }) => {
    const habit = await repos.habits.get(userId, log.habitId);
    if (!habit.ok) return fail("validation", "That habit doesn't exist.", { habitId: ["Unknown habit."] });
    const checked = checkHabitLogValue(habit.value, log);
    return checked.ok ? none : checked;
  },
};

/** Runs the back-dating guard for logs, then the entity's own rules. */
export async function checkRules<E extends EntityName>(entity: E, value: EntityValue<E>, dated: boolean, ctx: RuleContext): Promise<Result<Warning[]>> {
  if (dated) {
    const date = checkLogDate((value as { localDate: string }).localDate, await timezoneOf(ctx), ctx.now);
    if (!date.ok) return date;
  }
  return (RULES[entity] as Rule<E>)(value, ctx);
}
