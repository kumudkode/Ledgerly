import type { AccountType, Category } from '@/types/models';

export interface DefaultCategorySeed {
  key: string;
  name: string;
  transactionType: 'expense' | 'income';
  icon: string;
  color: string;
}

export const DEFAULT_CATEGORIES: DefaultCategorySeed[] = [
  { key: 'food', name: 'Food & Dining', transactionType: 'expense', icon: 'restaurant-outline', color: '#F5A472' },
  { key: 'groceries', name: 'Groceries', transactionType: 'expense', icon: 'basket-outline', color: '#4ADE80' },
  { key: 'transport', name: 'Transportation', transactionType: 'expense', icon: 'car-outline', color: '#60A5FA' },
  { key: 'housing', name: 'Housing', transactionType: 'expense', icon: 'home-outline', color: '#A78BFA' },
  { key: 'shopping', name: 'Shopping', transactionType: 'expense', icon: 'bag-handle-outline', color: '#F472B6' },
  { key: 'bills', name: 'Bills & Utilities', transactionType: 'expense', icon: 'flash-outline', color: '#FACC15' },
  { key: 'health', name: 'Health', transactionType: 'expense', icon: 'medkit-outline', color: '#EF6464' },
  { key: 'education', name: 'Education', transactionType: 'expense', icon: 'school-outline', color: '#38BDF8' },
  { key: 'entertainment', name: 'Entertainment', transactionType: 'expense', icon: 'film-outline', color: '#C084FC' },
  { key: 'travel', name: 'Travel', transactionType: 'expense', icon: 'airplane-outline', color: '#2DD4BF' },
  { key: 'subscriptions', name: 'Subscriptions', transactionType: 'expense', icon: 'repeat-outline', color: '#FB923C' },
  { key: 'other_exp', name: 'Other', transactionType: 'expense', icon: 'ellipsis-horizontal-circle-outline', color: '#94A3B8' },
  // Income categories
  { key: 'salary', name: 'Salary', transactionType: 'income', icon: 'briefcase-outline', color: '#4ADE80' },
  { key: 'freelance', name: 'Freelance', transactionType: 'income', icon: 'laptop-outline', color: '#2DD4BF' },
  { key: 'bonus', name: 'Bonus & Gifts', transactionType: 'income', icon: 'gift-outline', color: '#FACC15' },
  { key: 'interest', name: 'Interest & Returns', transactionType: 'income', icon: 'trending-up-outline', color: '#60A5FA' },
  { key: 'other_inc', name: 'Other Income', transactionType: 'income', icon: 'cash-outline', color: '#94A3B8' },
];

export const ACCOUNT_TYPE_META: Record<
  AccountType,
  { label: string; icon: string; defaultColor: string; helper: string }
> = {
  cash: {
    label: 'Cash',
    icon: 'cash-outline',
    defaultColor: '#267A60',
    helper: 'Physical cash in hand',
  },
  bank: {
    label: 'Bank account',
    icon: 'business-outline',
    defaultColor: '#3B82F6',
    helper: 'Checking or savings balance',
  },
  credit_card: {
    label: 'Credit card',
    icon: 'card-outline',
    defaultColor: '#8B5CF6',
    helper: 'Tracked manually (no card number needed)',
  },
  wallet: {
    label: 'Digital wallet',
    icon: 'wallet-outline',
    defaultColor: '#14B8A6',
    helper: 'UPI or prepaid wallet balance',
  },
};

export function createCategoryMap(categories: Category[]) {
  const map = new Map<string, { id: string; name: string; icon: string; color: string }>();
  for (const c of categories) {
    map.set(c.id, { id: c.id, name: c.name, icon: c.icon, color: c.color });
  }
  return map;
}
