const DAY_MS = 86_400_000;

/**
 * Number of the user's calendar day. It grows by exactly one at local midnight,
 * also across a clock change and New Year.
 */
export function dayNumber(now: Date = new Date()): number {
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY_MS;
}

/** Turns a day-of-year number (1–366), saved by older versions, into a calendar day number. */
export function fromDayOfYear(dayOfYear: number, now: Date = new Date()): number {
  const inYear = (year: number) => Date.UTC(year, 0, dayOfYear) / DAY_MS;
  const thisYear = inYear(now.getFullYear());
  return thisYear <= dayNumber(now) + 1 ? thisYear : inYear(now.getFullYear() - 1);
}
