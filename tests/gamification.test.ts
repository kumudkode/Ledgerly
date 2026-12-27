import { buildXpSourceId, computeLevelInfo, computeStreaks } from '@/domain/gamification/engine';

describe('gamification engine', () => {
  test('computes level progression accurately across thresholds', () => {
    expect(computeLevelInfo(0)).toMatchObject({ level: 1, title: 'Money Rookie', nextLevelXp: 100 });
    expect(computeLevelInfo(100)).toMatchObject({ level: 2, title: 'Money Tracker', nextLevelXp: 200 });
    expect(computeLevelInfo(400)).toMatchObject({ level: 4, title: 'Budget Navigator', nextLevelXp: 800 });
    expect(computeLevelInfo(6500)).toMatchObject({ level: 8, title: 'Ledger Legend', nextLevelXp: null, progressToNext: 1 });
  });

  test('computes active streak when completed today or yesterday', () => {
    expect(
      computeStreaks(['2026-12-24', '2026-12-25', '2026-12-26'], '2026-12-26'),
    ).toEqual({ currentStreak: 3, longestStreak: 3 });

    expect(
      computeStreaks(['2026-12-23', '2026-12-24', '2026-12-25'], '2026-12-26'),
    ).toEqual({ currentStreak: 3, longestStreak: 3 });
  });

  test('resets current streak after missed day while preserving longest streak', () => {
    expect(
      computeStreaks(
        ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-20'],
        '2026-12-26',
      ),
    ).toEqual({ currentStreak: 0, longestStreak: 4 });
  });

  test('deduplicates repeated dates on the same day', () => {
    expect(
      computeStreaks(['2026-12-25', '2026-12-25', '2026-12-26', '2026-12-26'], '2026-12-26'),
    ).toEqual({ currentStreak: 2, longestStreak: 2 });
  });

  test('generates deterministic XP deduplication keys', () => {
    expect(buildXpSourceId('daily_checkin', '2026-12-26')).toBe('daily_checkin:2026-12-26');
  });
});
