import { addDays, dateInTz, zonedToUtc } from "@/lib/time";

export type Interval = { start: number; end: number }; // epoch ms

export type BookingRules = { slotIntervalMinutes: number; minLeadMinutes: number; maxAdvanceDays: number };
export const defaultRules: BookingRules = { slotIntervalMinutes: 30, minLeadMinutes: 120, maxAdvanceDays: 60 };

export type SlotInput = {
  date: string; // YYYY-MM-DD in clinic timezone
  durationMinutes: number;
  clinicWindows: { opens: string; closes: string }[];
  dentistWindows: { starts: string; ends: string }[];
  isHoliday: boolean;
  /** Time off and existing active appointments (epoch ms). */
  blocked: Interval[];
  now: Date;
  rules: BookingRules;
};

const MIN = 60_000;

function intersect(a: Interval[], b: Interval[]): Interval[] {
  const out: Interval[] = [];
  for (const x of a) for (const y of b) {
    const start = Math.max(x.start, y.start), end = Math.min(x.end, y.end);
    if (end > start) out.push({ start, end });
  }
  return out;
}

/** Pure slot engine: returns slot start times (UTC) for one dentist on one date. */
export function computeSlots(i: SlotInput): Date[] {
  if (i.isHoliday) return [];
  const today = dateInTz(i.now);
  if (i.date < today || i.date > addDays(today, i.rules.maxAdvanceDays)) return [];

  const toIv = (s: string, e: string): Interval => ({ start: zonedToUtc(i.date, s.slice(0, 5)).getTime(), end: zonedToUtc(i.date, e.slice(0, 5)).getTime() });
  const windows = intersect(i.clinicWindows.map((w) => toIv(w.opens, w.closes)), i.dentistWindows.map((w) => toIv(w.starts, w.ends)));

  const earliest = i.now.getTime() + i.rules.minLeadMinutes * MIN;
  const step = i.rules.slotIntervalMinutes * MIN;
  const dur = i.durationMinutes * MIN;
  const slots: Date[] = [];

  for (const w of windows) {
    for (let s = w.start; s + dur <= w.end; s += step) {
      if (s < earliest) continue;
      const e = s + dur;
      if (i.blocked.some((b) => s < b.end && e > b.start)) continue;
      slots.push(new Date(s));
    }
  }
  return slots.sort((a, b) => a.getTime() - b.getTime());
}
