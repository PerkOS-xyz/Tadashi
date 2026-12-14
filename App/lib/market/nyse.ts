// NYSE regular-session calendar: last close, open/closed status.
// Holidays and early closes from the NYSE published calendar; update each year.

const HOLIDAYS = new Set([
  // 2026
  "2026-01-01", "2026-01-19", "2026-02-16", "2026-04-03", "2026-05-25",
  "2026-06-19", "2026-07-03", "2026-09-07", "2026-11-26", "2026-12-25",
  // 2027
  "2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26", "2027-05-31",
  "2027-06-18", "2027-07-05", "2027-09-06", "2027-11-25", "2027-12-24",
]);

// Days the market closes at 1:00 pm ET instead of 4:00 pm ET.
const EARLY_CLOSES = new Set(["2026-11-27", "2026-12-24", "2027-11-26"]);

const NY = "America/New_York";

/** Calendar date (YYYY-MM-DD) in New York for an instant. */
export function nyDate(at: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: NY, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

/** UTC instant for a New York wall-clock time on a given date (handles DST). */
export function nyToUtc(date: string, hour: number, minute = 0): Date {
  const [y, m, d] = date.split("-").map(Number);
  const guess = new Date(Date.UTC(y, m - 1, d, hour + 5, minute)); // EST guess
  const offset = new Intl.DateTimeFormat("en-US", { timeZone: NY, timeZoneName: "shortOffset" })
    .formatToParts(guess)
    .find((p) => p.type === "timeZoneName")!.value; // e.g. "GMT-5"
  const hours = Number(offset.replace("GMT", "") || 0);
  return new Date(Date.UTC(y, m - 1, d, hour - hours, minute));
}

function shiftDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function isTradingDay(date: string): boolean {
  const [y, m, d] = date.split("-").map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return weekday !== 0 && weekday !== 6 && !HOLIDAYS.has(date);
}

export function sessionOf(date: string): { open: Date; close: Date } {
  return {
    open: nyToUtc(date, 9, 30),
    close: nyToUtc(date, EARLY_CLOSES.has(date) ? 13 : 16),
  };
}

/** Market status now and the last regular close strictly before now. */
export function marketState(now: Date): { status: "open" | "closed"; lastClose: Date } {
  let status: "open" | "closed" = "closed";
  let date = nyDate(now);
  for (let i = 0; i < 15; i++, date = shiftDays(date, -1)) {
    if (!isTradingDay(date)) continue;
    const { open, close } = sessionOf(date);
    if (now >= close) return { status, lastClose: close };
    if (now >= open) status = "open";
  }
  throw new Error("No NYSE close found in the last 15 days");
}

/** Next regular-session open strictly after now. */
export function nextOpen(now: Date): Date {
  let date = nyDate(now);
  for (let i = 0; i < 15; i++, date = shiftDays(date, 1)) {
    if (!isTradingDay(date)) continue;
    const { open } = sessionOf(date);
    if (open > now) return open;
  }
  throw new Error("No NYSE open found in the next 15 days");
}

/**
 * When overnight trading of US stocks starts before the next regular open: 8:00 pm ET the evening before
 * (24/5 venues run Sunday 8:00 pm to Friday 8:00 pm ET). Null if that moment has already passed.
 */
export function overnightOpen(now: Date): Date | null {
  const start = new Date(nextOpen(now).getTime() - 13.5 * 3_600_000);
  return start > now ? start : null;
}
