import { describe, expect, it } from "vitest";
import { addDays, ageOn, checkLogDate, dayOfWeek, localDateSchema, timezoneSchema, toLocalDate } from "./time";

describe("localDateSchema", () => {
  it.each(["2026-12-12", "2024-02-29"])("accepts %s", (d) => expect(localDateSchema.safeParse(d).success).toBe(true));
  it.each(["2026-13-01", "2025-02-29", "12-12-2026", "2026-1-1", ""])("rejects %s", (d) => expect(localDateSchema.safeParse(d).success).toBe(false));
});

describe("timezoneSchema", () => {
  it("accepts IANA names and rejects junk", () => {
    expect(timezoneSchema.safeParse("Asia/Kolkata").success).toBe(true);
    expect(timezoneSchema.safeParse("Mars/Olympus").success).toBe(false);
  });
});

describe("toLocalDate", () => {
  it("uses the user's timezone, not UTC", () => {
    const instant = new Date("2026-12-12T20:00:00Z");
    expect(toLocalDate(instant, "UTC")).toBe("2026-12-12");
    expect(toLocalDate(instant, "Asia/Kolkata")).toBe("2026-12-13");
    expect(toLocalDate(instant, "America/Los_Angeles")).toBe("2026-12-12");
  });
  it("is stable across a DST change", () => {
    expect(toLocalDate(new Date("2026-03-08T09:30:00Z"), "America/New_York")).toBe("2026-03-08");
  });
});

describe("date helpers", () => {
  it("adds days across months and leap years", () => {
    expect(addDays("2024-02-28", 1)).toBe("2024-02-29");
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
  });
  it("gives the weekday", () => expect(dayOfWeek("2026-12-13")).toBe(0));
  it("computes age before and after the birthday", () => {
    expect(ageOn("2000-06-15", "2026-06-14")).toBe(25);
    expect(ageOn("2000-06-15", "2026-06-15")).toBe(26);
  });
});

describe("checkLogDate", () => {
  const now = new Date("2026-12-12T20:00:00Z"); // already 13 Dec in Kolkata
  it("allows today in the user's timezone", () => expect(checkLogDate("2026-12-13", "Asia/Kolkata", now).ok).toBe(true));
  it("rejects future days", () => {
    const r = checkLogDate("2026-12-13", "UTC", now);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.fieldErrors?.localDate).toBeDefined();
  });
  it("allows 365 days back and rejects 366", () => {
    expect(checkLogDate("2025-12-12", "UTC", now).ok).toBe(true);
    expect(checkLogDate("2025-12-11", "UTC", now).ok).toBe(false);
  });
});
