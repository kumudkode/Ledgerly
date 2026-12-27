import { format, parseISO, getDaysInMonth, subMonths, addMonths, differenceInCalendarDays, startOfISOWeek, endOfISOWeek } from 'date-fns';

export const MONTH_SHORT_LABELS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

export const MONTH_FULL_LABELS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

export function getDeviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
  } catch {
    return 'Asia/Kolkata';
  }
}

/**
 * Formats an instant as YYYY-MM-DD in the given IANA timezone.
 */
export function getLocalDateString(date: Date = new Date(), timezone?: string): string {
  if (timezone) {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(date);
      const y = parts.find((p) => p.type === 'year')?.value;
      const m = parts.find((p) => p.type === 'month')?.value;
      const d = parts.find((p) => p.type === 'day')?.value;
      if (y && m && d) return `${y}-${m}-${d}`;
    } catch {
      // Fallback to device local date
    }
  }
  return format(date, 'yyyy-MM-dd');
}

export function getPeriodKey(dateStr: string): string {
  return dateStr.slice(0, 7); // YYYY-MM
}

export function getCurrentPeriod(timezone?: string): string {
  return getPeriodKey(getLocalDateString(new Date(), timezone));
}

export function getWeekPeriodKey(localDate: string): string {
  const date = parseISO(`${localDate}T00:00:00`);
  const monday = startOfISOWeek(date);
  return `W-${format(monday, 'yyyy-MM-dd')}`;
}

export function getWeekDateRange(localDate: string): { start: string; end: string } {
  const date = parseISO(`${localDate}T00:00:00`);
  return {
    start: format(startOfISOWeek(date), 'yyyy-MM-dd'),
    end: format(endOfISOWeek(date), 'yyyy-MM-dd'),
  };
}

export function getDaysCountInPeriod(period: string): number {
  const [y = 2026, m = 1] = period.split('-').map((n) => Number.parseInt(n, 10));
  return getDaysInMonth(new Date(y, m - 1, 1));
}

export function shiftPeriod(period: string, deltaMonths: number): string {
  const [y = 2026, m = 1] = period.split('-').map((n) => Number.parseInt(n, 10));
  const base = new Date(y, m - 1, 1);
  const shifted = deltaMonths >= 0 ? addMonths(base, deltaMonths) : subMonths(base, Math.abs(deltaMonths));
  return format(shifted, 'yyyy-MM');
}

export function formatPeriodLabel(period: string, short = false): string {
  const [y = 2026, m = 1] = period.split('-').map((n) => Number.parseInt(n, 10));
  const labels = short ? MONTH_SHORT_LABELS : MONTH_FULL_LABELS;
  return `${labels[m - 1] ?? 'Jan'} ${y}`;
}

export function formatDisplayDate(localDate: string, todayStr?: string): string {
  const today = todayStr ?? getLocalDateString();
  if (localDate === today) return 'Today';
  const diff = differenceInCalendarDays(parseISO(`${today}T00:00:00`), parseISO(`${localDate}T00:00:00`));
  if (diff === 1) return 'Yesterday';
  if (diff === -1) return 'Tomorrow';
  try {
    return format(parseISO(`${localDate}T00:00:00`), 'd MMM yyyy');
  } catch {
    return localDate;
  }
}

export function formatDayHeading(localDate: string, todayStr?: string): string {
  const today = todayStr ?? getLocalDateString();
  if (localDate === today) return 'Today';
  const diff = differenceInCalendarDays(parseISO(`${today}T00:00:00`), parseISO(`${localDate}T00:00:00`));
  if (diff === 1) return 'Yesterday';
  try {
    return format(parseISO(`${localDate}T00:00:00`), 'EEE, d MMM');
  } catch {
    return localDate;
  }
}

export function calendarDayDiff(dateAStr: string, dateBStr: string): number {
  return differenceInCalendarDays(
    parseISO(`${dateAStr}T00:00:00`),
    parseISO(`${dateBStr}T00:00:00`),
  );
}

export function isValidLocalDate(dateStr: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(dateStr);
}

export function getGreeting(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function formatRelativeTimestamp(isoString: string): string {
  try {
    const dt = parseISO(isoString);
    return format(dt, 'd MMM yyyy, h:mm a');
  } catch {
    return isoString;
  }
}
