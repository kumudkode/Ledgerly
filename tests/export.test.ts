import type { EnrichedTransaction } from '@/types/models';

const mockCreate = jest.fn();
const mockWrite = jest.fn();
const mockShareAsync = jest.fn().mockResolvedValue(undefined);
const mockIsAvailableAsync = jest.fn().mockResolvedValue(true);
const mockPrintToFileAsync = jest.fn().mockResolvedValue({ uri: 'file:///cache/report.pdf' });

jest.mock('expo-file-system', () => ({
  Paths: { cache: 'file:///cache' },
  File: jest.fn().mockImplementation((dir: string, name: string) => ({
    uri: `${dir}/${name}`,
    create: mockCreate,
    write: mockWrite,
  })),
}));

jest.mock('expo-sharing', () => ({
  isAvailableAsync: (...args: unknown[]) => mockIsAvailableAsync(...args),
  shareAsync: (...args: unknown[]) => mockShareAsync(...args),
}));

jest.mock('expo-print', () => ({
  printToFileAsync: (...args: unknown[]) => mockPrintToFileAsync(...args),
}));

import {
  buildTransactionsCsv,
  exportTransactionsCsv,
  exportTransactionsPdf,
} from '@/services/export/exportService';

function makeTx(overrides: Partial<EnrichedTransaction> = {}): EnrichedTransaction {
  return {
    id: 'tx_1',
    userId: 'u_1',
    type: 'expense',
    amountMinor: 45050,
    currency: 'INR',
    accountId: 'acct_1',
    accountName: 'HDFC Bank',
    accountColor: '#3B82F6',
    destinationAccountId: null,
    destinationAccountName: null,
    categoryId: 'cat_food',
    categoryName: 'Food & Dining',
    categoryIcon: 'restaurant-outline',
    categoryColor: '#F5A472',
    merchant: 'Cafe Mocha',
    notes: 'Breakfast',
    transactionDate: '2026-12-26',
    createdAt: '2026-12-26T08:00:00.000Z',
    updatedAt: '2026-12-26T08:00:00.000Z',
    revision: 1,
    status: 'confirmed',
    ...overrides,
  };
}

describe('export service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('builds CSV with header and RFC-4180 escaping for commas, quotes, and newlines', () => {
    const csv = buildTransactionsCsv([
      makeTx({
        merchant: 'Joe, "The Baker"',
        notes: 'Line 1\nLine 2',
        amountMinor: 12345,
        categoryName: null,
        destinationAccountName: 'Cash',
      }),
    ]);

    const lines = csv.split('\n');
    expect(lines[0]).toBe(
      'Date,Type,Merchant / Description,Category,Account,Destination Account,Amount,Currency,Status,Notes',
    );
    expect(csv).toContain('"Joe, ""The Baker"""');
    expect(csv).toContain('"Line 1\nLine 2"');
    expect(csv).toContain(',123.45,INR,confirmed,');
  });

  test('exports CSV file with sanitized name and opens share sheet', async () => {
    const uri = await exportTransactionsCsv([makeTx()], 'Dec 2026 / Report!');
    expect(uri).toBe('file:///cache/ledgerly-report-dec-2026---report-.csv');
    expect(mockCreate).toHaveBeenCalledWith({ overwrite: true, intermediates: true });
    expect(mockWrite).toHaveBeenCalledTimes(1);
    expect(mockShareAsync).toHaveBeenCalledWith(uri, {
      mimeType: 'text/csv',
      dialogTitle: 'Export CSV · Dec 2026 / Report!',
    });
  });

  test('exports PDF with XSS-safe HTML escaping and accurate income/expense/net totals', async () => {
    const txs = [
      makeTx({ id: '1', type: 'income', amountMinor: 100000, merchant: 'Salary' }),
      makeTx({
        id: '2',
        type: 'expense',
        amountMinor: 40000,
        merchant: '<script>alert("xss")</script>',
        notes: 'A & B',
      }),
      makeTx({ id: '3', type: 'refund', amountMinor: 10000, merchant: 'Refund' }),
      makeTx({ id: '4', type: 'transfer', amountMinor: 50000, merchant: 'Internal' }),
      makeTx({ id: '5', type: 'expense', amountMinor: 99999, merchant: 'Voided', status: 'voided' }),
    ];

    const uri = await exportTransactionsPdf({
      transactions: txs,
      title: 'December 2026',
      subtitle: 'All Accounts',
      currency: 'INR',
    });

    expect(uri).toBe('file:///cache/report.pdf');
    expect(mockPrintToFileAsync).toHaveBeenCalledTimes(1);
    const html = mockPrintToFileAsync.mock.calls[0][0].html as string;
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
    expect(html).toContain('A &amp; B');
    // Income: ₹1,000.00 | Expense: ₹400 - ₹100 refund = ₹300.00 | Net: +₹700.00
    expect(html).toContain('₹1,000.00');
    expect(html).toContain('₹300.00');
    expect(html).toContain('+₹700.00');
    expect(mockShareAsync).toHaveBeenCalledWith('file:///cache/report.pdf', {
      mimeType: 'application/pdf',
      dialogTitle: 'Share PDF · December 2026',
    });
  });

  test('renders empty-state row in PDF when there are no transactions', async () => {
    await exportTransactionsPdf({
      transactions: [],
      title: 'Empty Month',
      subtitle: 'None',
      currency: 'INR',
    });
    const html = mockPrintToFileAsync.mock.calls[0][0].html as string;
    expect(html).toContain('No transactions in this period.');
  });
});
