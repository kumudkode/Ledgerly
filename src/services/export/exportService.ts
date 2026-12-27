import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import type { CurrencyCode, EnrichedTransaction } from '@/types/models';
import { formatMoney } from '@/utils/money';

function escapeCsvCell(val: string | number | null | undefined): string {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function escapeHtml(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildTransactionsCsv(transactions: EnrichedTransaction[]): string {
  const header = [
    'Date',
    'Type',
    'Merchant / Description',
    'Category',
    'Account',
    'Destination Account',
    'Amount',
    'Currency',
    'Status',
    'Notes',
  ];

  const rows = transactions.map((tx) => [
    tx.transactionDate,
    tx.type,
    tx.merchant,
    tx.categoryName ?? '',
    tx.accountName,
    tx.destinationAccountName ?? '',
    (tx.amountMinor / 100).toFixed(2),
    tx.currency,
    tx.status,
    tx.notes ?? '',
  ]);

  return [header, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\n');
}

export async function exportTransactionsCsv(
  transactions: EnrichedTransaction[],
  label: string,
): Promise<string> {
  const csv = buildTransactionsCsv(transactions);
  const safeName = label.replace(/[^a-zA-Z0-9_-]/g, '-').toLowerCase();
  const file = new File(Paths.cache, `ledgerly-report-${safeName}.csv`);
  file.create({ overwrite: true, intermediates: true });
  file.write(csv);

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, {
      mimeType: 'text/csv',
      dialogTitle: `Export CSV · ${label}`,
    });
  }
  return file.uri;
}

export async function exportTransactionsPdf(params: {
  transactions: EnrichedTransaction[];
  title: string;
  subtitle: string;
  currency: CurrencyCode;
}): Promise<string> {
  const { transactions, title, subtitle, currency } = params;
  let totalExpenseMinor = 0;
  let totalIncomeMinor = 0;

  for (const tx of transactions) {
    if (tx.status !== 'confirmed') continue;
    if (tx.type === 'expense' || tx.type === 'credit_card_purchase') totalExpenseMinor += tx.amountMinor;
    else if (tx.type === 'refund') totalExpenseMinor = Math.max(0, totalExpenseMinor - tx.amountMinor);
    else if (tx.type === 'income') totalIncomeMinor += tx.amountMinor;
  }

  const netMinor = totalIncomeMinor - totalExpenseMinor;

  const rowHtml = transactions
    .map(
      (tx) => `
      <tr>
        <td>${escapeHtml(tx.transactionDate)}</td>
        <td><strong>${escapeHtml(tx.merchant || tx.type)}</strong>${tx.notes ? `<div class="muted">${escapeHtml(tx.notes)}</div>` : ''}</td>
        <td>${escapeHtml(tx.categoryName ?? tx.type)}</td>
        <td>${escapeHtml(tx.accountName)}${tx.destinationAccountName ? ` → ${escapeHtml(tx.destinationAccountName)}` : ''}</td>
        <td class="num ${tx.type === 'income' || tx.type === 'refund' ? 'inc' : tx.type === 'transfer' ? 'trf' : 'exp'}">
          ${escapeHtml(formatMoney(tx.type === 'income' || tx.type === 'refund' ? tx.amountMinor : -tx.amountMinor, { currency, showSign: true }))}
        </td>
      </tr>`,
    )
    .join('');

  const html = `<!DOCTYPE html>
  <html>
    <head>
      <meta charset="utf-8" />
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #15231E; padding: 28px; margin: 0; }
        .header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #267A60; padding-bottom: 14px; margin-bottom: 20px; }
        .brand { font-size: 13px; letter-spacing: 1.5px; text-transform: uppercase; color: #267A60; font-weight: 700; }
        h1 { margin: 4px 0 2px; font-size: 24px; }
        .sub { color: #64748B; font-size: 13px; }
        .summary { display: flex; gap: 14px; margin-bottom: 22px; }
        .card { flex: 1; background: #F6F8F7; border: 1px solid #E2E8E5; border-radius: 10px; padding: 12px 14px; }
        .card-label { font-size: 11px; color: #64748B; text-transform: uppercase; letter-spacing: 0.6px; }
        .card-val { font-size: 18px; font-weight: 700; margin-top: 4px; font-variant-numeric: tabular-nums; }
        .inc { color: #16A34A; }
        .exp { color: #C2410C; }
        .trf { color: #2563EB; }
        table { width: 100%; border-collapse: collapse; font-size: 12px; }
        th { text-align: left; color: #64748B; border-bottom: 1px solid #CBD5E1; padding: 8px 6px; font-size: 11px; text-transform: uppercase; }
        td { border-bottom: 1px solid #E2E8E5; padding: 9px 6px; vertical-align: top; }
        .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; font-weight: 600; }
        .muted { color: #64748B; font-size: 11px; margin-top: 2px; }
        .footer { margin-top: 24px; font-size: 11px; color: #64748B; text-align: center; }
      </style>
    </head>
    <body>
      <div class="header">
        <div>
          <div class="brand">Ledgerly Financial Report</div>
          <h1>${escapeHtml(title)}</h1>
          <div class="sub">${escapeHtml(subtitle)} · ${transactions.length} records</div>
        </div>
        <div class="sub">Your money. Your data. Your control.</div>
      </div>

      <div class="summary">
        <div class="card">
          <div class="card-label">Total Income</div>
          <div class="card-val inc">${escapeHtml(formatMoney(totalIncomeMinor, { currency }))}</div>
        </div>
        <div class="card">
          <div class="card-label">Total Expense</div>
          <div class="card-val exp">${escapeHtml(formatMoney(totalExpenseMinor, { currency }))}</div>
        </div>
        <div class="card">
          <div class="card-label">Net Cash Flow</div>
          <div class="card-val">${escapeHtml(formatMoney(netMinor, { currency, showSign: true }))}</div>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Description</th>
            <th>Category</th>
            <th>Account</th>
            <th style="text-align:right">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${rowHtml || '<tr><td colspan="5" style="text-align:center;color:#64748B;padding:20px;">No transactions in this period.</td></tr>'}
        </tbody>
      </table>

      <div class="footer">Generated locally on your device by Ledgerly · Double-entry verified ledger</div>
    </body>
  </html>`;

  const { uri } = await Print.printToFileAsync({ html });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: `Share PDF · ${title}`,
    });
  }
  return uri;
}
