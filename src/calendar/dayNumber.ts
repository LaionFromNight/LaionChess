const DAY_MS = 86_400_000;

/**
 * Number of the user's calendar day. It grows by exactly one at local midnight,
 * also across a clock change and New Year.
 */
export function dayNumber(now: Date = new Date()): number {
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY_MS;
}

/**
 * Turns a UTC day-of-year (1–366), saved by older versions, into a calendar day number.
 * The UTC date can be one day off the user's date, so a doubtful day counts as today or yesterday.
 */
export function fromUtcDayOfYear(dayOfYear: number, now: Date = new Date()): number {
  const today = dayNumber(now);
  const inYear = (year: number) => Date.UTC(year, 0, dayOfYear) / DAY_MS;
  const thisYear = inYear(now.getFullYear());
  const day = thisYear <= today + 1 ? thisYear : inYear(now.getFullYear() - 1);
  if (day > today) return today;
  return day === today - 2 ? today - 1 : day;
}
