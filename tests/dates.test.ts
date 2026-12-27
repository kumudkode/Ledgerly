import {
  calendarDayDiff,
  formatDayHeading,
  formatDisplayDate,
  formatPeriodLabel,
  getDaysCountInPeriod,
  getGreeting,
  getLocalDateString,
  getPeriodKey,
  getWeekDateRange,
  getWeekPeriodKey,
  isValidLocalDate,
  shiftPeriod,
} from '@/utils/dates';

describe('date utilities', () => {
  test('formats instants into timezone-accurate YYYY-MM-DD local dates', () => {
    // 2026-12-25 22:30 UTC is already 2026-12-26 04:00 IST, and still 2026-12-25 in New York
    const instant = new Date('2026-12-25T22:30:00.000Z');
    expect(getLocalDateString(instant, 'Asia/Kolkata')).toBe('2026-12-26');
    expect(getLocalDateString(instant, 'America/New_York')).toBe('2026-12-25');
    // Invalid timezone falls back gracefully without throwing
    expect(getLocalDateString(instant, 'Invalid/Timezone')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  test('computes period keys and ISO week ranges across year boundaries', () => {
    expect(getPeriodKey('2026-12-26')).toBe('2026-12');
    // 2026-12-31 is Thursday -> ISO week runs Mon 2026-12-28 to Sun 2027-01-03
    expect(getWeekPeriodKey('2026-12-31')).toBe('W-2026-12-28');
    expect(getWeekDateRange('2026-12-31')).toEqual({
      start: '2026-12-28',
      end: '2027-01-03',
    });
  });

  test('computes days in month including leap years', () => {
    expect(getDaysCountInPeriod('2024-02')).toBe(29);
    expect(getDaysCountInPeriod('2026-02')).toBe(28);
    expect(getDaysCountInPeriod('2026-11')).toBe(30);
    expect(getDaysCountInPeriod('2026-12')).toBe(31);
  });

  test('shifts periods forward and backward across year boundaries', () => {
    expect(shiftPeriod('2026-12', 1)).toBe('2027-01');
    expect(shiftPeriod('2026-01', -1)).toBe('2025-12');
    expect(shiftPeriod('2026-06', 0)).toBe('2026-06');
  });

  test('formats full and short period labels', () => {
    expect(formatPeriodLabel('2026-12')).toBe('December 2026');
    expect(formatPeriodLabel('2026-12', true)).toBe('Dec 2026');
    expect(formatPeriodLabel('2026-01', true)).toBe('Jan 2026');
  });

  test('formats display dates and day headings relative to today', () => {
    expect(formatDisplayDate('2026-12-26', '2026-12-26')).toBe('Today');
    expect(formatDisplayDate('2026-12-25', '2026-12-26')).toBe('Yesterday');
    expect(formatDisplayDate('2026-12-27', '2026-12-26')).toBe('Tomorrow');
    expect(formatDisplayDate('2026-12-10', '2026-12-26')).toBe('10 Dec 2026');

    expect(formatDayHeading('2026-12-26', '2026-12-26')).toBe('Today');
    expect(formatDayHeading('2026-12-25', '2026-12-26')).toBe('Yesterday');
    expect(formatDayHeading('2026-12-10', '2026-12-26')).toBe('Thu, 10 Dec');
  });

  test('calculates calendar day difference and validates local dates', () => {
    expect(calendarDayDiff('2026-12-26', '2026-12-20')).toBe(6);
    expect(calendarDayDiff('2026-12-20', '2026-12-26')).toBe(-6);
    expect(isValidLocalDate('2026-12-26')).toBe(true);
    expect(isValidLocalDate('26-12-2026')).toBe(false);
    expect(isValidLocalDate('2026-12')).toBe(false);
  });

  test('returns time-of-day greetings', () => {
    expect(getGreeting(new Date('2026-12-26T09:00:00'))).toBe('Good morning');
    expect(getGreeting(new Date('2026-12-26T14:00:00'))).toBe('Good afternoon');
    expect(getGreeting(new Date('2026-12-26T20:00:00'))).toBe('Good evening');
  });
});
