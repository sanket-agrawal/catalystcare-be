import { DateTime } from "luxon";

/**
 * Convert a date + "HH:mm" string into the correct UTC timestamp,
 * interpreting the time as IST (or therapist timezone).
 */
export function timeStrToDate(baseDate: Date, timeStr: string) {
  const [hour, minute] = timeStr.split(":").map(Number);

  // Therapist timezone (use dynamic later if needed)
  const tz = "Asia/Kolkata";

  // Build local datetime in IST
  const local = DateTime.fromObject(
    {
      year: baseDate.getFullYear(),
      month: baseDate.getMonth() + 1,
      day: baseDate.getDate(),
      hour,
      minute,
      second: 0,
      millisecond: 0,
    },
    { zone: tz }
  );

  // Convert IST → UTC
  return local.toUTC().toJSDate();
}

export const formatToIST = (date: Date | string) => {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date(date));
};

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Parse a query date or ISO datetime string into a UTC Date.
 * Date-only values (YYYY-MM-DD) are interpreted in Asia/Kolkata.
 */
export function parseQueryDate(value: string, boundary: "start" | "end"): Date {
  if (DATE_ONLY_REGEX.test(value)) {
    const dt = DateTime.fromISO(value, { zone: "Asia/Kolkata" });
    return (boundary === "start" ? dt.startOf("day") : dt.endOf("day")).toUTC().toJSDate();
  }
  return new Date(value);
}

/**
 * Build a Prisma `{ gte, lte }` date range filter from optional query strings.
 */
export function buildDateRangeFilter(
  fromDate?: string,
  toDate?: string
): { gte?: Date; lte?: Date } | undefined {
  if (!fromDate && !toDate) return undefined;
  const range: { gte?: Date; lte?: Date } = {};
  if (fromDate) range.gte = parseQueryDate(fromDate, "start");
  if (toDate) range.lte = parseQueryDate(toDate, "end");
  return range;
}
