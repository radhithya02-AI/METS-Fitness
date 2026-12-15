import type { Alignment } from "../training/progress";
import type { DayTarget } from "./day-target";

export type Insight = { id: string; tone: "good" | "nudge" | "warn"; title: string; body: string };

type WeekDay = { key: string | null; name: string | null; done: boolean; isPast: boolean; beforePlan?: boolean };

export type BriefInputs = {
  target: DayTarget | null;
  hasPlan: boolean;
  /** Eaten so far today. */
  intake: { kcal: number; proteinG: number };
  /** Local hour of the day, with minutes as a fraction (13.5 = 1:30 pm). */
  hour: number;
  sessionDone: boolean;
  week: readonly WeekDay[];
  pace: Alignment["pace"];
  goalKgPerWeek: number;
  /** Measured and formula TDEE, when there's enough data to compare. */
  tdee?: { measured: number; formula: number } | null;
};

/** The eating day is taken as 7 am to 8 pm; pacing compares intake with the share of it that has passed. */
const DAY_START = 7;
const DAY_LENGTH = 13;
const MAX_INSIGHTS = 4;
const TDEE_GAP_KCAL = 150;

const n = (v: number) => Math.round(v).toLocaleString("en-US");
const TONE_ORDER = { warn: 0, nudge: 1, good: 2 } as const;

/**
 * Today's coaching in a few lines, all from the user's own data: what kind of day it is in their split
 * and what that means for food, whether protein and calories are on pace for the hour, the session
 * still to do or done, missed sessions this week, weight pace against the goal, and whether measured
 * energy use says the targets need updating. The day line comes first, then warnings, nudges and wins.
 */
export function coachBrief(i: BriefInputs): Insight[] {
  const out: Insight[] = [];
  const t = i.target;

  if (t?.kind === "training") out.push({ id: "day", tone: "good", title: `Training day · ${t.dayName}`, body: `${n(t.kcal)} kcal today, with ${t.carbShiftG} g more carbs to fuel the session. Protein stays at ${n(t.proteinG)} g.` });
  else if (t?.kind === "rest") out.push({ id: "day", tone: "good", title: "Rest day", body: `${n(t.kcal)} kcal today: ${-t.carbShiftG} g fewer carbs, given back on training days. Protein stays at ${n(t.proteinG)} g for recovery.` });
  else if (!i.hasPlan) out.push({ id: "day", tone: "nudge", title: "Pick a training split", body: "With a split, targets follow your week: more carbs on training days, fewer on rest days, same weekly total." });

  const rest: Insight[] = [];
  const share = Math.min(1, Math.max(0, (i.hour - DAY_START) / DAY_LENGTH));
  if (t && share >= 0.15) {
    const expected = t.proteinG * share;
    if (i.intake.proteinG >= t.proteinG) rest.push({ id: "protein", tone: "good", title: "Protein target hit", body: `${n(i.intake.proteinG)} g of ${n(t.proteinG)} g. Anything more today is a bonus.` });
    else if (i.intake.proteinG < expected * 0.7) rest.push({ id: "protein", tone: "nudge", title: "Protein is behind", body: `${n(i.intake.proteinG)} g of ${n(t.proteinG)} g so far; about ${n(expected)} g by now keeps you on pace. A protein-first next meal closes it.` });
    else rest.push({ id: "protein", tone: "good", title: "Protein on pace", body: `${n(i.intake.proteinG)} g of ${n(t.proteinG)} g, right where it should be for the hour.` });
    if (i.intake.kcal > t.kcal * 1.05) rest.push({ id: "kcal", tone: "warn", title: "Over today's calories", body: `${n(i.intake.kcal - t.kcal)} kcal over ${n(t.kcal)}. One day barely moves the trend; tomorrow is a normal day.` });
    else if (share >= 0.6 && i.intake.kcal < t.kcal * share * 0.6) rest.push({ id: "kcal", tone: "nudge", title: "Eating light today", body: `${n(i.intake.kcal)} of ${n(t.kcal)} kcal. Undereating often turns into a big late meal; plan the next one.` });
  }

  if (t?.kind === "training") {
    if (i.sessionDone) rest.push({ id: "session", tone: "good", title: `${t.dayName} done`, body: "Session logged. The next meal with protein and carbs is part of the training." });
    else if (i.hour >= 17) rest.push({ id: "session", tone: "nudge", title: `${t.dayName} still to do`, body: "Even a shorter version keeps the split's rhythm. The plan is on the Training tab." });
  }

  // Days before the plan started were never asked of the person, so they are not missed.
  const missed = i.week.filter((d) => d.isPast && d.key && !d.done && !d.beforePlan);
  const extra = i.week.filter((d) => !d.key && d.done).length;
  if (missed.length > extra) rest.push({ id: "missed", tone: "nudge", title: `Missed ${missed[0]!.name}`, body: `${missed.length - extra} session${missed.length - extra > 1 ? "s" : ""} behind this week. Move ${missed[0]!.name} onto a rest day to catch up.` });

  const losing = i.goalKgPerWeek < 0;
  if (i.pace === "wrong_way") rest.push({ id: "pace", tone: "warn", title: "Weight moving the wrong way", body: `Your trend is going ${losing ? "up" : "down"} against the goal. Check logging is complete before cutting further.` });
  else if (i.pace === "too_fast" && losing) rest.push({ id: "pace", tone: "warn", title: "Losing faster than planned", body: "Fast losses cost muscle. About 150 kcal more a day keeps you on plan." });
  else if (i.pace === "too_slow") rest.push({ id: "pace", tone: "nudge", title: "Slower than planned", body: `Your trend is behind the goal. Check the measured energy use under More, or tighten ${losing ? "weekends" : "intake"}.` });

  if (i.tdee && Math.abs(i.tdee.measured - i.tdee.formula) >= TDEE_GAP_KCAL) {
    rest.push({ id: "tdee", tone: "nudge", title: "Your targets can be sharper", body: `Your logs show about ${n(i.tdee.measured)} kcal of daily energy use, not the formula's ${n(i.tdee.formula)}. Update targets under More.` });
  }

  rest.sort((a, b) => TONE_ORDER[a.tone] - TONE_ORDER[b.tone]);
  return [...out, ...rest].slice(0, MAX_INSIGHTS);
}
