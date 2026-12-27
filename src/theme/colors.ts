export interface ThemeColors {
  isDark: boolean;
  background: string;
  backgroundSecondary: string;
  surface: string;
  surfaceElevated: string;
  surfacePressed: string;
  accent: string;
  accentMuted: string;
  accentText: string;
  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  border: string;
  borderSubtle: string;
  income: string;
  incomeBg: string;
  expense: string;
  expenseBg: string;
  warning: string;
  warningBg: string;
  error: string;
  errorBg: string;
  streak: string;
  streakBg: string;
  transfer: string;
  transferBg: string;
  overlay: string;
  tabBar: string;
  skeleton: string;
}

/**
 * Midnight Mint — Dark Theme (exact spec palette)
 */
export const darkColors: ThemeColors = {
  isDark: true,
  background: '#0D1525',
  backgroundSecondary: '#111D2B',
  surface: '#182637',
  surfaceElevated: '#223446',
  surfacePressed: '#293E53',
  accent: '#A3E6C4',
  accentMuted: 'rgba(163, 230, 196, 0.14)',
  accentText: '#0D1525',
  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',
  textTertiary: '#64748B',
  border: '#304154',
  borderSubtle: 'rgba(48, 65, 84, 0.55)',
  income: '#4ADE80',
  incomeBg: 'rgba(74, 222, 128, 0.14)',
  expense: '#F5A472',
  expenseBg: 'rgba(245, 164, 114, 0.14)',
  warning: '#FACC15',
  warningBg: 'rgba(250, 204, 21, 0.14)',
  error: '#EF6464',
  errorBg: 'rgba(239, 100, 100, 0.15)',
  streak: '#FB923C',
  streakBg: 'rgba(251, 146, 60, 0.16)',
  transfer: '#60A5FA',
  transferBg: 'rgba(96, 165, 250, 0.14)',
  overlay: 'rgba(6, 10, 19, 0.72)',
  tabBar: '#111D2B',
  skeleton: '#223446',
};

/**
 * Midnight Mint — Light Theme (exact spec palette)
 */
export const lightColors: ThemeColors = {
  isDark: false,
  background: '#F6F8F7',
  backgroundSecondary: '#ECF1EE',
  surface: '#FFFFFF',
  surfaceElevated: '#F0F4F2',
  surfacePressed: '#E3EBE6',
  accent: '#267A60',
  accentMuted: 'rgba(38, 122, 96, 0.10)',
  accentText: '#FFFFFF',
  textPrimary: '#15231E',
  textSecondary: '#64748B',
  textTertiary: '#94A3B8',
  border: '#E2E8E5',
  borderSubtle: 'rgba(226, 232, 229, 0.8)',
  income: '#16A34A',
  incomeBg: 'rgba(22, 163, 74, 0.10)',
  expense: '#C2410C',
  expenseBg: 'rgba(194, 65, 12, 0.10)',
  warning: '#B45309',
  warningBg: 'rgba(217, 119, 6, 0.12)',
  error: '#DC2626',
  errorBg: 'rgba(220, 38, 38, 0.10)',
  streak: '#EA580C',
  streakBg: 'rgba(234, 88, 12, 0.12)',
  transfer: '#2563EB',
  transferBg: 'rgba(37, 99, 235, 0.10)',
  overlay: 'rgba(15, 23, 20, 0.45)',
  tabBar: '#FFFFFF',
  skeleton: '#E2E8E5',
};

export const CATEGORY_COLOR_PALETTE = [
  '#F5A472',
  '#4ADE80',
  '#60A5FA',
  '#A78BFA',
  '#F472B6',
  '#FACC15',
  '#2DD4BF',
  '#FB923C',
  '#EF6464',
  '#38BDF8',
  '#C084FC',
  '#94A3B8',
] as const;

export const ACCOUNT_COLOR_PALETTE = [
  '#267A60',
  '#3B82F6',
  '#8B5CF6',
  '#EC4899',
  '#F59E0B',
  '#14B8A6',
  '#EF6464',
  '#64748B',
] as const;
