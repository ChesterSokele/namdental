import { describe, expect, it } from "vitest";
import { computeSlots, defaultRules } from "@/server/booking/slots";
import { zonedToUtc, weekdayOf } from "@/lib/time";

const base = {
  date: "2030-03-04", // a Monday
  durationMinutes: 30,
  clinicWindows: [{ opens: "08:00", closes: "12:00" }],
  dentistWindows: [{ starts: "09:00", ends: "17:00" }],
  isHoliday: false,
  blocked: [] as { start: number; end: number }[],
  now: new Date("2030-02-15T00:00:00Z"),
  rules: defaultRules,
};

describe("timezone", () => {
  it("Windhoek is UTC+2", () => expect(zonedToUtc("2030-03-04", "09:00").toISOString()).toBe("2030-03-04T07:00:00.000Z"));
  it("weekday", () => expect(weekdayOf("2030-03-04")).toBe(1));
});

describe("computeSlots", () => {
  it("intersects clinic and dentist hours", () => {
    const s = computeSlots(base);
    expect(s[0].toISOString()).toBe("2030-03-04T07:00:00.000Z"); // 09:00 local
    expect(s.at(-1)!.toISOString()).toBe("2030-03-04T09:30:00.000Z"); // 11:30 local, ends 12:00
    expect(s).toHaveLength(6);
  });
  it("respects service duration", () => {
    expect(computeSlots({ ...base, durationMinutes: 90 }).at(-1)!.toISOString()).toBe("2030-03-04T08:30:00.000Z"); // 10:30 -> 12:00
  });
  it("removes slots overlapping bookings or time off", () => {
    const start = zonedToUtc(base.date, "09:30").getTime();
    const s = computeSlots({ ...base, blocked: [{ start, end: start + 30 * 60_000 }] });
    expect(s.map((d) => d.toISOString())).not.toContain("2030-03-04T07:30:00.000Z");
    expect(s).toHaveLength(5);
  });
  it("returns nothing on holidays", () => expect(computeSlots({ ...base, isHoliday: true })).toEqual([]));
  it("enforces lead time", () => {
    const now = zonedToUtc(base.date, "09:00"); // minLead 120 -> earliest 11:00
    expect(computeSlots({ ...base, now })[0].toISOString()).toBe("2030-03-04T09:00:00.000Z");
  });
  it("rejects past and too-far dates", () => {
    expect(computeSlots({ ...base, now: new Date("2030-03-05T00:00:00Z") })).toEqual([]);
    expect(computeSlots({ ...base, now: new Date("2029-06-01T00:00:00Z") })).toEqual([]);
  });
});
