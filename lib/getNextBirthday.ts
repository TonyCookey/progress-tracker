/**
 * Returns the next occurrence of a birthday (today or in the future) and days remaining.
 * Reads the month/day in UTC, not local time - `dob` is a date-only value (e.g. stored at
 * UTC midnight), so local getters would shift it a day in timezones behind UTC.
 * Returns null for a missing/invalid date of birth (never count down to 1 January 1970).
 */
export function getNextBirthday(dob: string | Date | null | undefined): { nextBirthday: Date; daysUntil: number } | null {
  if (dob === null || dob === undefined || dob === "") return null;
  const birthDate = new Date(dob);
  if (Number.isNaN(birthDate.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  let next = new Date(today.getFullYear(), birthDate.getUTCMonth(), birthDate.getUTCDate());
  if (next < today) {
    next = new Date(today.getFullYear() + 1, birthDate.getUTCMonth(), birthDate.getUTCDate());
  }

  const daysUntil = Math.round((next.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  return { nextBirthday: next, daysUntil };
}
