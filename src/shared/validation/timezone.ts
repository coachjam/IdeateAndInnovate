import { ValidationError } from "../errors";

export const COMMON_TIMEZONES = [
  "Africa/Lagos",
  "UTC",
  "Africa/Accra",
  "Africa/Nairobi",
  "Africa/Johannesburg",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "Asia/Dubai",
] as const;

export function isValidIanaTimezone(timeZone: string): boolean {
  const trimmed = timeZone.trim();
  if (!trimmed) return false;
  try {
    Intl.DateTimeFormat("en-US", { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

function getTimezoneParts(date: Date, timeZone: string) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const map: Record<string, number> = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== "literal") {
      map[part.type] = Number(part.value);
    }
  }
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour === 24 ? 0 : map.hour,
    minute: map.minute,
    second: map.second,
  };
}

/**
 * Converts a local datetime string (`YYYY-MM-DDTHH:mm` or `YYYY-MM-DDTHH:mm:ss`)
 * interpreted in the given IANA timezone into an exact UTC Date instance.
 */
export function localDateTimeToUtc(
  localDateTimeStr: string,
  timeZone: string,
): Date {
  const trimmed = localDateTimeStr.trim();
  if (!isValidIanaTimezone(timeZone)) {
    throw new ValidationError(`Invalid IANA timezone: ${timeZone}`);
  }

  const match =
    /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (!match) {
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
    throw new ValidationError(`Invalid local datetime string: ${localDateTimeStr}`);
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6] ?? "0");

  const targetAsUtcMs = Date.UTC(year, month - 1, day, hour, minute, second);
  let guess = new Date(targetAsUtcMs);

  // Two iterations converge accurately even across Daylight Saving Time transitions.
  for (let i = 0; i < 3; i += 1) {
    const parts = getTimezoneParts(guess, timeZone);
    const renderedAsUtcMs = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
    );
    const diffMs = targetAsUtcMs - renderedAsUtcMs;
    if (diffMs === 0) break;
    guess = new Date(guess.getTime() + diffMs);
  }

  return guess;
}

/**
 * Formats a UTC instant into `YYYY-MM-DDTHH:mm` inside the cohort's IANA timezone
 * for populating `<input type="datetime-local" />`.
 */
export function utcToLocalDateTimeInput(
  utcDate: Date | string | null | undefined,
  timeZone: string,
): string {
  if (!utcDate) return "";
  const date = typeof utcDate === "string" ? new Date(utcDate) : utcDate;
  if (Number.isNaN(date.getTime())) return "";
  const tz = isValidIanaTimezone(timeZone) ? timeZone : "UTC";
  const parts = getTimezoneParts(date, tz);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}`;
}

/**
 * Formats a UTC timestamp in the target IANA timezone with an explicit timezone label.
 */
export function formatInCohortTimezone(
  utcDate: Date | string | null | undefined,
  timeZone: string,
): string {
  if (!utcDate) return "Date to be announced";
  const date = typeof utcDate === "string" ? new Date(utcDate) : utcDate;
  if (Number.isNaN(date.getTime())) return "Date to be announced";
  const tz = isValidIanaTimezone(timeZone) ? timeZone : "Africa/Lagos";
  const formatted = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZoneName: "short",
  }).format(date);
  return `${formatted} (${tz})`;
}
