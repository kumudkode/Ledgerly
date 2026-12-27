import type { BudgetProgress, CurrencyCode, MonthlySummary } from '@/types/models';
import { formatMoney } from '@/utils/money';

export interface PersonalInsight {
  id: string;
  tone: 'info' | 'positive' | 'warning';
  icon: 'pie-chart-outline' | 'calendar-outline' | 'trending-up-outline' | 'trending-down-outline' | 'alert-circle-outline' | 'checkmark-circle-outline' | 'pricetag-outline';
  title: string;
  detail: string;
}

export interface GenerateInsightsInput {
  summary: MonthlySummary;
  prevSummary: MonthlySummary | null;
  overallBudget: BudgetProgress | null;
  uncategorizedCount: number;
  currency: CurrencyCode;
  masked?: boolean;
}

/**
 * Generates deterministic, explainable personal finance insights strictly from
 * recorded SQLite data. Never invents statistics when records are missing.
 */
export function generatePersonalInsights(input: GenerateInsightsInput): PersonalInsight[] {
  const { summary, prevSummary, overallBudget, uncategorizedCount, currency, masked = false } = input;
  const insights: PersonalInsight[] = [];

  if (summary.totalExpenseMinor > 0 && summary.categoryTotals.length > 0) {
    const top = summary.categoryTotals[0]!;
    const pct = Math.round(top.percentage);
    insights.push({
      id: 'top_category',
      tone: pct >= 45 ? 'warning' : 'info',
      icon: 'pie-chart-outline',
      title: `${top.categoryName} is your largest category`,
      detail: `${top.categoryName} represents ${pct}% (${formatMoney(top.amountMinor, { currency, compact: true, masked })}) of your recorded spending this month.`,
    });
  }

  const activeSpendDays = summary.dailyTotals.filter((d) => d.expenseMinor > 0).length;
  if (activeSpendDays > 0) {
    insights.push({
      id: 'active_days',
      tone: 'info',
      icon: 'calendar-outline',
      title: `Recorded expenses on ${activeSpendDays} ${activeSpendDays === 1 ? 'day' : 'days'}`,
      detail: `Average daily spend is ${formatMoney(summary.averageDailyExpenseMinor, { currency, compact: true, masked })} based on your recorded entries.`,
    });
  }

  if (overallBudget && overallBudget.amountMinor > 0) {
    const usedPct = Math.round(overallBudget.utilizationRatio * 100);
    if (overallBudget.isOverBudget) {
      insights.push({
        id: 'budget_over',
        tone: 'warning',
        icon: 'alert-circle-outline',
        title: `Monthly budget exceeded (${usedPct}%)`,
        detail: `You are ${formatMoney(Math.abs(overallBudget.remainingMinor), { currency, compact: true, masked })} over your configured monthly limit.`,
      });
    } else if (overallBudget.isNearLimit) {
      insights.push({
        id: 'budget_near',
        tone: 'warning',
        icon: 'alert-circle-outline',
        title: `Used ${usedPct}% of your monthly budget`,
        detail: `${formatMoney(overallBudget.remainingMinor, { currency, compact: true, masked })} remains before reaching your limit.`,
      });
    } else if (summary.totalExpenseMinor > 0) {
      insights.push({
        id: 'budget_ok',
        tone: 'positive',
        icon: 'checkmark-circle-outline',
        title: `On track at ${usedPct}% of monthly budget`,
        detail: `${formatMoney(overallBudget.remainingMinor, { currency, compact: true, masked })} remaining in your configured monthly target.`,
      });
    }
  }

  // Only compare against previous month when prior month actually has recorded spending
  if (prevSummary && prevSummary.totalExpenseMinor > 0 && summary.totalExpenseMinor > 0) {
    const delta = summary.totalExpenseMinor - prevSummary.totalExpenseMinor;
    const pctChange = Math.round((Math.abs(delta) / prevSummary.totalExpenseMinor) * 100);
    if (pctChange >= 5) {
      const lower = delta < 0;
      insights.push({
        id: 'mom_delta',
        tone: lower ? 'positive' : 'warning',
        icon: lower ? 'trending-down-outline' : 'trending-up-outline',
        title: lower ? `Spending is ${pctChange}% lower than last month` : `Spending is ${pctChange}% higher than last month`,
        detail: `Compared with ${formatMoney(prevSummary.totalExpenseMinor, { currency, compact: true, masked })} recorded in the previous month.`,
      });
    }
  }

  if (summary.totalIncomeMinor > 0 && summary.totalExpenseMinor >= 0) {
    const saved = summary.totalIncomeMinor - summary.totalExpenseMinor;
    if (saved > 0) {
      const rate = Math.round((saved / summary.totalIncomeMinor) * 100);
      insights.push({
        id: 'savings_rate',
        tone: 'positive',
        icon: 'checkmark-circle-outline',
        title: `${rate}% net cash flow retained`,
        detail: `You retained ${formatMoney(saved, { currency, compact: true, masked })} of recorded income so far this month.`,
      });
    }
  }

  if (uncategorizedCount > 0) {
    insights.push({
      id: 'uncategorized',
      tone: 'warning',
      icon: 'pricetag-outline',
      title: `${uncategorizedCount} uncategorized ${uncategorizedCount === 1 ? 'transaction' : 'transactions'}`,
      detail: 'Assign categories in the Ledger to keep your breakdowns accurate.',
    });
  }

  return insights;
}
