const IST_TIMEZONE = 'Asia/Kolkata';

/**
 * Returns YYYY-MM-DD for a given Date in Asia/Kolkata timezone.
 */
export function toIstDateString(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

const THREE_HOURS_MS = 3 * 60 * 60 * 1000;

/**
 * Returns the active study date (YYYY-MM-DD) in Asia/Kolkata with a 3:00 AM IST daily reset.
 * Sessions logged between 00:00 and 02:59 IST count toward the previous study day.
 */
export function getTodayIst(date: Date = new Date()): string {
  return toIstDateString(new Date(date.getTime() - THREE_HOURS_MS));
}

/**
 * Returns HH:MM in 24-hour Asia/Kolkata time.
 */
export function getCurrentTimeIst(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const hour = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${hour}:${minute}`;
}

/**
 * Shifts a YYYY-MM-DD date string by deltaDays without local-timezone drift.
 */
export function shiftIstDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utc = Date.UTC(y, m - 1, d + deltaDays);
  const dt = new Date(utc);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * Returns Monday–Sunday date range for the week containing dateStr (IST).
 */
export function getWeekRangeIst(dateStr: string = getTodayIst()): { start: string; end: string } {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun, 1=Mon, ...
  const diffToMonday = utcDay === 0 ? -6 : 1 - utcDay;
  const start = shiftIstDate(dateStr, diffToMonday);
  const end = shiftIstDate(start, 6);
  return { start, end };
}

export function getMonthRangeIst(dateStr: string = getTodayIst()): { start: string; end: string } {
  const [y, m] = dateStr.split('-').map(Number);
  const start = `${y}-${String(m).padStart(2, '0')}-01`;
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const end = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  return { start, end };
}

export function getYearRangeIst(dateStr: string = getTodayIst()): { start: string; end: string } {
  const [y] = dateStr.split('-').map(Number);
  return { start: `${y}-01-01`, end: `${y}-12-31` };
}

export function formatIstDateLabel(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(dt);
}

/**
 * Formats an ISO timestamp in Asia/Kolkata using the standardized "18 Dec 2026" format.
 */
export function formatIstTimestampLabel(isoTimestamp: string, includeTime = false): string {
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) return isoTimestamp;
  const datePart = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIMEZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(dt);
  if (!includeTime) return datePart;
  const timePart = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(dt);
  return `${datePart}, ${timePart}`;
}

/**
 * Replaces embedded YYYY-MM-DD substrings (e.g. in stored transaction descriptions) with "18 Dec 2026".
 */
export function formatEmbeddedDates(text: string): string {
  return text.replace(/\b(\d{4}-\d{2}-\d{2})\b/g, (match) => formatIstDateLabel(match));
}

export function formatShortDayLabel(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    weekday: 'short',
  }).format(dt);
}

export function formatHours(hours: number): string {
  const rounded = Math.round(hours * 100) / 100;
  return Number.isInteger(rounded) ? `${rounded}` : rounded.toFixed(2).replace(/0$/, '');
}

export function formatMinutesToHrMin(totalMinutes: number): string {
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export function formatHoursToHrMin(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) return '0h';
  const totalMinutes = Math.round(hours * 60);
  return formatMinutesToHrMin(totalMinutes);
}
