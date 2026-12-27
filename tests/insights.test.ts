import { generatePersonalInsights } from '@/domain/analytics/insights';
import type { BudgetProgress, MonthlySummary } from '@/types/models';

function makeSummary(overrides: Partial<MonthlySummary> = {}): MonthlySummary {
  return {
    period: '2026-12',
    totalIncomeMinor: 0,
    totalExpenseMinor: 0,
    netCashFlowMinor: 0,
    transactionCount: 0,
    averageDailyExpenseMinor: 0,
    highestSpendingDay: null,
    dailyTotals: [],
    categoryTotals: [],
    ...overrides,
  };
}

describe('personal insights engine', () => {
  test('returns empty insights when no financial data exists', () => {
    const res = generatePersonalInsights({
      summary: makeSummary(),
      prevSummary: null,
      overallBudget: null,
      uncategorizedCount: 0,
      currency: 'INR',
    });
    expect(res).toEqual([]);
  });

  test('never generates month-over-month insight without previous-month spending', () => {
    const res = generatePersonalInsights({
      summary: makeSummary({
        totalExpenseMinor: 50000,
        dailyTotals: [{ date: '2026-12-01', day: 1, expenseMinor: 50000, incomeMinor: 0 }],
        categoryTotals: [
          {
            categoryId: 'food',
            categoryName: 'Food & Dining',
            categoryIcon: 'restaurant-outline',
            categoryColor: '#F5A472',
            amountMinor: 50000,
            percentage: 100,
            transactionCount: 1,
          },
        ],
      }),
      prevSummary: makeSummary({ period: '2026-11', totalExpenseMinor: 0 }),
      overallBudget: null,
      uncategorizedCount: 0,
      currency: 'INR',
    });
    expect(res.find((i) => i.id === 'mom_delta')).toBeUndefined();
    expect(res.find((i) => i.id === 'top_category')?.title).toContain('Food & Dining');
    expect(res.find((i) => i.id === 'active_days')?.title).toBe('Recorded expenses on 1 day');
  });

  test('generates budget, MoM comparison, savings rate, and uncategorized insights accurately', () => {
    const budget: BudgetProgress = {
      id: 'b1',
      userId: 'u1',
      categoryId: null,
      categoryName: 'Overall monthly',
      categoryIcon: 'wallet-outline',
      categoryColor: '#A3E6C4',
      period: '2026-12',
      amountMinor: 200000,
      spentMinor: 160000,
      remainingMinor: 40000,
      utilizationRatio: 0.8,
      alertThreshold: 0.8,
      isRecurring: true,
      isActive: true,
      isNearLimit: true,
      isOverBudget: false,
    };

    const res = generatePersonalInsights({
      summary: makeSummary({
        totalIncomeMinor: 400000,
        totalExpenseMinor: 160000,
        netCashFlowMinor: 240000,
        averageDailyExpenseMinor: 80000,
        dailyTotals: [
          { date: '2026-12-01', day: 1, expenseMinor: 90000, incomeMinor: 400000 },
          { date: '2026-12-02', day: 2, expenseMinor: 70000, incomeMinor: 0 },
        ],
        categoryTotals: [
          {
            categoryId: 'shop',
            categoryName: 'Shopping',
            categoryIcon: 'bag-handle-outline',
            categoryColor: '#F472B6',
            amountMinor: 90000,
            percentage: 56.25,
            transactionCount: 2,
          },
        ],
      }),
      prevSummary: makeSummary({ period: '2026-11', totalExpenseMinor: 200000 }),
      overallBudget: budget,
      uncategorizedCount: 3,
      currency: 'INR',
    });

    expect(res.find((i) => i.id === 'budget_near')?.title).toContain('80%');
    expect(res.find((i) => i.id === 'mom_delta')?.title).toContain('20% lower');
    expect(res.find((i) => i.id === 'savings_rate')?.title).toContain('60%');
    expect(res.find((i) => i.id === 'uncategorized')?.title).toBe('3 uncategorized transactions');
  });
});
