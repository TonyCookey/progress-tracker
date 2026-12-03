/** "5 March 2026". A missing/invalid date renders `fallback` ("Not set"), never "1 January 1970". */
export function formatDate(dateStr: string | Date | null | undefined, fallback = "Not set") {
  if (dateStr === null || dateStr === undefined || dateStr === "") return fallback;
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return fallback;
  return date.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
}

/**
 * Formats a date-only value (e.g. an Activity date stored at UTC midnight) in the
 * UTC calendar day, not the viewer's/server's local timezone - avoids off-by-one-day
 * shifts for dates that don't carry meaningful time-of-day information.
 */
export function formatDateUTC(dateStr: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(new Date(dateStr));
}

/** Formats a "YYYY-MM" month bucket key (e.g. from an analytics endpoint) as "Jan 2026". */
export function formatMonthLabel(monthKey: string) {
  const [year, month] = monthKey.split("-").map(Number);
  return formatDateUTC(new Date(Date.UTC(year, month - 1, 1)).toISOString(), { month: "short", year: "numeric" });
}
