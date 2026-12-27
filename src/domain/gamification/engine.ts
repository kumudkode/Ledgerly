import type {
  AchievementDefinition,
  LevelInfo,
  MissionDefinition,
} from '@/types/models';
import { calendarDayDiff } from '@/utils/dates';

export const XP_REWARDS = {
  DAILY_CHECKIN: 20,
  SPENDING_REVIEW: 10,
  CATEGORIZATION_REVIEW: 15,
  FIVE_CHECKINS_WEEK: 75,
  WEEKLY_REVIEW: 50,
  MONTHLY_REVIEW: 150,
} as const;

export const LEVELS: Array<{ level: number; title: string; minXp: number }> = [
  { level: 1, title: 'Money Rookie', minXp: 0 },
  { level: 2, title: 'Money Tracker', minXp: 100 },
  { level: 3, title: 'Money Explorer', minXp: 200 },
  { level: 4, title: 'Budget Navigator', minXp: 400 },
  { level: 5, title: 'Finance Strategist', minXp: 800 },
  { level: 6, title: 'Money Guardian', minXp: 1500 },
  { level: 7, title: 'Finance Master', minXp: 3000 },
  { level: 8, title: 'Ledger Legend', minXp: 6000 },
];

export const MISSIONS: MissionDefinition[] = [
  {
    id: 'daily_checkin',
    title: 'Daily financial check-in',
    description: 'Confirm today’s records are complete — even on a no-spend day.',
    instructions:
      'Open your ledger or tap “Check in” on the Journey screen to confirm you reviewed today’s spending or had zero spend today.',
    missionType: 'daily',
    actionRoute: '/(tabs)/journey',
    actionLabel: 'Complete check-in',
    target: 1,
    xpReward: XP_REWARDS.DAILY_CHECKIN,
  },
  {
    id: 'daily_spending_review',
    title: 'Review today’s ledger',
    description: 'Check your monthly journal and make sure amounts look right.',
    instructions:
      'Visit the Monthly Ledger screen to glance through your entries and confirm there are no duplicates or missed items.',
    missionType: 'daily',
    actionRoute: '/(tabs)/ledger',
    actionLabel: 'Open ledger',
    target: 1,
    xpReward: XP_REWARDS.SPENDING_REVIEW,
  },
  {
    id: 'daily_categorization',
    title: 'Keep categories tidy',
    description: 'Ensure confirmed expenses are assigned to a category.',
    instructions:
      'Review recent transactions and categorize any uncategorized expense entries so your insights stay accurate.',
    missionType: 'daily',
    actionRoute: '/(tabs)/ledger',
    actionLabel: 'Review categories',
    target: 1,
    xpReward: XP_REWARDS.CATEGORIZATION_REVIEW,
  },
  {
    id: 'weekly_five_checkins',
    title: '5-day awareness week',
    description: 'Complete five daily check-ins within the current week.',
    instructions:
      'Consistency beats perfection. Check in on any five days from Monday through Sunday to earn a bonus.',
    missionType: 'weekly',
    actionRoute: '/(tabs)/journey',
    actionLabel: 'View progress',
    target: 5,
    xpReward: XP_REWARDS.FIVE_CHECKINS_WEEK,
  },
  {
    id: 'weekly_review',
    title: 'Weekly financial review',
    description: 'Open your Financial Wrapped recap to review this week.',
    instructions:
      'Spend 30 seconds looking at your weekly spending breakdown, top category, and trend compared with last week.',
    missionType: 'weekly',
    actionRoute: '/journey/wrapped?scope=weekly',
    actionLabel: 'Open weekly recap',
    target: 1,
    xpReward: XP_REWARDS.WEEKLY_REVIEW,
  },
];

export const ACHIEVEMENTS: AchievementDefinition[] = [
  {
    id: 'first_step',
    title: 'First Step',
    description: 'Record your first transaction in Ledgerly.',
    icon: 'footsteps-outline',
    color: '#A3E6C4',
    target: 1,
    metric: 'transactions',
  },
  {
    id: 'consistent_7',
    title: 'Consistent',
    description: 'Build a 7-day financial check-in streak.',
    icon: 'flame-outline',
    color: '#FB923C',
    target: 7,
    metric: 'streak',
  },
  {
    id: 'money_guardian_30',
    title: 'Money Guardian',
    description: 'Maintain a 30-day tracking streak.',
    icon: 'shield-checkmark-outline',
    color: '#4ADE80',
    target: 30,
    metric: 'streak',
  },
  {
    id: 'goal_setter',
    title: 'Goal Setter',
    description: 'Create your first monthly or category budget.',
    icon: 'flag-outline',
    color: '#60A5FA',
    target: 1,
    metric: 'budgets',
  },
  {
    id: 'monthly_master',
    title: 'Monthly Master',
    description: 'Complete your first monthly financial review.',
    icon: 'calendar-outline',
    color: '#A78BFA',
    target: 1,
    metric: 'monthly_reviews',
  },
  {
    id: 'ledger_legend',
    title: 'Ledger Legend',
    description: 'Reach Level 8 (6,000 XP) through healthy tracking habits.',
    icon: 'trophy-outline',
    color: '#FACC15',
    target: 6000,
    metric: 'xp',
  },
];

export function computeLevelInfo(totalXp: number): LevelInfo {
  const safeXp = Math.max(0, Math.floor(totalXp));
  let current = LEVELS[0]!;
  let next: { level: number; title: string; minXp: number } | null = null;

  for (let i = 0; i < LEVELS.length; i++) {
    const lvl = LEVELS[i]!;
    if (safeXp >= lvl.minXp) {
      current = lvl;
      next = LEVELS[i + 1] ?? null;
    } else {
      break;
    }
  }

  const progressToNext = next
    ? Math.max(0, Math.min(1, (safeXp - current.minXp) / (next.minXp - current.minXp)))
    : 1;

  return {
    level: current.level,
    title: current.title,
    minXp: current.minXp,
    nextLevelXp: next ? next.minXp : null,
    currentXp: safeXp,
    progressToNext,
  };
}

/**
 * Calculates current streak and longest streak from unique completed YYYY-MM-DD local dates.
 * Current streak stays active if completed today OR yesterday (so users don't lose a streak mid-day).
 */
export function computeStreaks(
  completedDates: string[],
  todayLocalDate: string,
): { currentStreak: number; longestStreak: number } {
  const uniqueSorted = Array.from(new Set(completedDates))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();

  if (uniqueSorted.length === 0) {
    return { currentStreak: 0, longestStreak: 0 };
  }

  let longestStreak = 1;
  let running = 1;
  for (let i = 1; i < uniqueSorted.length; i++) {
    const diff = calendarDayDiff(uniqueSorted[i]!, uniqueSorted[i - 1]!);
    if (diff === 1) {
      running += 1;
      if (running > longestStreak) longestStreak = running;
    } else if (diff > 1) {
      running = 1;
    }
  }

  const dateSet = new Set(uniqueSorted);
  let currentStreak = 0;
  const lastDate = uniqueSorted[uniqueSorted.length - 1]!;
  const daysFromToday = calendarDayDiff(todayLocalDate, lastDate);

  if (daysFromToday === 0 || daysFromToday === 1) {
    let cursor = lastDate;
    while (dateSet.has(cursor)) {
      currentStreak += 1;
      // Walk back 1 calendar day deterministically in UTC noon to avoid DST issues
      const dt = new Date(`${cursor}T12:00:00Z`);
      dt.setUTCDate(dt.getUTCDate() - 1);
      cursor = dt.toISOString().slice(0, 10);
    }
  }

  return { currentStreak, longestStreak };
}

/**
 * Builds deterministic XP deduplication key so users can never earn duplicate XP
 * by repeatedly editing transactions or tapping buttons.
 */
export function buildXpSourceId(rewardSource: string, periodKey: string): string {
  return `${rewardSource}:${periodKey}`;
}
