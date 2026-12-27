export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP';

export type AccountType = 'cash' | 'bank' | 'credit_card' | 'wallet';

export type TransactionType =
  | 'expense'
  | 'income'
  | 'transfer'
  | 'credit_card_purchase'
  | 'credit_card_settlement'
  | 'cash_withdrawal'
  | 'refund'
  | 'opening_balance'
  | 'balance_adjustment';

export type TransactionStatus = 'confirmed' | 'voided';

export type JournalEventType = 'created' | 'revised' | 'voided';

export type ThemePreference = 'system' | 'dark' | 'light';

export type BudgetPeriodType = 'monthly';

export type MissionPeriodType = 'daily' | 'weekly';

export interface UserProfile {
  id: string;
  firebaseUid: string;
  displayName: string;
  email: string;
  currency: CurrencyCode;
  timezone: string;
  createdAt: string;
}

export interface FinancialAccount {
  id: string;
  userId: string;
  name: string;
  accountType: AccountType;
  currency: CurrencyCode;
  openingBalanceMinor: number;
  openingDate: string;
  icon: string;
  color: string;
  notes: string | null;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AccountWithBalance extends FinancialAccount {
  currentBalanceMinor: number;
  totalInflowMinor: number;
  totalOutflowMinor: number;
}

export interface Category {
  id: string;
  userId: string;
  name: string;
  transactionType: 'expense' | 'income';
  icon: string;
  color: string;
  isArchived: boolean;
}

export interface TransactionRecord {
  id: string;
  userId: string;
  type: TransactionType;
  amountMinor: number;
  currency: CurrencyCode;
  accountId: string;
  destinationAccountId: string | null;
  categoryId: string | null;
  merchant: string;
  notes: string | null;
  transactionDate: string; // YYYY-MM-DD local date in user timezone
  createdAt: string;
  updatedAt: string;
  revision: number;
  status: TransactionStatus;
}

export interface EnrichedTransaction extends TransactionRecord {
  accountName: string;
  accountColor: string;
  destinationAccountName: string | null;
  categoryName: string | null;
  categoryIcon: string | null;
  categoryColor: string | null;
}

export interface JournalEvent {
  id: string;
  transactionId: string;
  revision: number;
  eventType: JournalEventType;
  createdAt: string;
}

export interface LedgerEntry {
  id: string;
  journalEventId: string;
  ledgerAccountId: string;
  debitMinor: number;
  creditMinor: number;
  currency: CurrencyCode;
}

export interface LedgerPostingDraft {
  ledgerAccountId: string;
  debitMinor: number;
  creditMinor: number;
  currency: CurrencyCode;
}

export interface Budget {
  id: string;
  userId: string;
  categoryId: string | null; // null = overall monthly budget
  period: string; // YYYY-MM
  amountMinor: number;
  alertThreshold: number; // e.g. 0.8 for 80%
  isRecurring: boolean;
  isActive: boolean;
}

export interface BudgetProgress extends Budget {
  categoryName: string;
  categoryIcon: string;
  categoryColor: string;
  spentMinor: number;
  remainingMinor: number;
  utilizationRatio: number; // 0..N
  isNearLimit: boolean;
  isOverBudget: boolean;
}

export interface DailyCheckin {
  id: string;
  userId: string;
  localDate: string;
  mode: 'reviewed' | 'no_spend' | 'recorded';
  completedAt: string;
}

export interface MissionDefinition {
  id: string;
  title: string;
  description: string;
  instructions: string;
  missionType: MissionPeriodType;
  actionRoute: string;
  actionLabel: string;
  target: number;
  xpReward: number;
}

export interface MissionProgress extends MissionDefinition {
  periodKey: string;
  current: number;
  isCompleted: boolean;
  completedAt: string | null;
}

export interface XpEvent {
  id: string;
  userId: string;
  rewardSource: string;
  sourceId: string;
  xp: number;
  earnedAt: string;
}

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  icon: string;
  color: string;
  target: number;
  metric: 'transactions' | 'streak' | 'budgets' | 'monthly_reviews' | 'checkins' | 'xp';
}

export interface AchievementStatus extends AchievementDefinition {
  unlocked: boolean;
  unlockedAt: string | null;
  progress: number;
}

export interface BackupHistoryItem {
  id: string;
  userId: string;
  backupId: string;
  schemaVersion: number;
  createdAt: string;
  status: 'verified' | 'failed' | 'in_progress' | 'deleted';
  provider: 'local' | 'google_drive';
  remoteFileId: string | null;
  sizeBytes: number;
  errorMessage: string | null;
}

export interface MonthlySummary {
  period: string; // YYYY-MM
  totalExpenseMinor: number;
  totalIncomeMinor: number;
  netCashFlowMinor: number;
  transactionCount: number;
  averageDailyExpenseMinor: number;
  highestSpendingDay: { date: string; amountMinor: number } | null;
  categoryTotals: Array<{
    categoryId: string;
    categoryName: string;
    categoryIcon: string;
    categoryColor: string;
    amountMinor: number;
    percentage: number;
    transactionCount: number;
  }>;
  dailyTotals: Array<{
    date: string;
    day: number;
    expenseMinor: number;
    incomeMinor: number;
  }>;
}

export interface AnnualSummary {
  year: number;
  totalExpenseMinor: number;
  totalIncomeMinor: number;
  netCashFlowMinor: number;
  averageMonthlyExpenseMinor: number;
  highestSpendingMonth: { period: string; label: string; amountMinor: number } | null;
  months: Array<{
    period: string;
    monthIndex: number; // 0..11
    label: string;
    expenseMinor: number;
    incomeMinor: number;
    netMinor: number;
  }>;
  categoryTotals: Array<{
    categoryId: string;
    categoryName: string;
    categoryColor: string;
    categoryIcon: string;
    amountMinor: number;
    percentage: number;
  }>;
}

export interface LevelInfo {
  level: number;
  title: string;
  minXp: number;
  nextLevelXp: number | null;
  currentXp: number;
  progressToNext: number; // 0..1
}

export interface JourneySnapshot {
  currentStreak: number;
  longestStreak: number;
  totalXp: number;
  levelInfo: LevelInfo;
  todayCheckinDone: boolean;
  dailyMissions: MissionProgress[];
  weeklyMissions: MissionProgress[];
  achievements: AchievementStatus[];
  completedDates: string[]; // YYYY-MM-DD
}
