import { formatInTimeZone, fromZonedTime } from 'date-fns-tz'

export function formatForDisplay(
  utcDate: string | Date,
  timezone: string,
  fmt = 'MMM d, yyyy h:mm a'
): string {
  return formatInTimeZone(new Date(utcDate), timezone, fmt)
}

export function formatDateOnly(utcDate: string | Date, timezone: string): string {
  return formatInTimeZone(new Date(utcDate), timezone, 'MMMM d, yyyy')
}

export function formatTimeOnly(utcDate: string | Date, timezone: string): string {
  return formatInTimeZone(new Date(utcDate), timezone, 'h:mm a')
}

// Convert a "YYYY-MM-DDTHH:mm" local datetime string (in given tz) to a UTC Date
export function toUTC(localDateStr: string, timezone: string): Date {
  return fromZonedTime(localDateStr, timezone)
}
