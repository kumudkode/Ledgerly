import { formatMoney, minorToInputString, parseAmountToMinor } from '@/utils/money';

describe('money formatting and parsing', () => {
  test('formats INR using Indian numbering system', () => {
    expect(formatMoney(10_000_000, { currency: 'INR', hideDecimalsIfWhole: true })).toBe('₹1,00,000');
    expect(formatMoney(123_456_750, { currency: 'INR' })).toBe('₹12,34,567.50');
    expect(formatMoney(45_050, { currency: 'INR' })).toBe('₹450.50');
  });

  test('formats USD using Western grouping', () => {
    expect(formatMoney(10_000_000, { currency: 'USD', hideDecimalsIfWhole: true })).toBe('$100,000');
    expect(formatMoney(-2_599, { currency: 'USD' })).toBe('−$25.99');
  });

  test('formats compact INR values', () => {
    expect(formatMoney(15_000_000, { currency: 'INR', compact: true })).toBe('₹1.5L');
    expect(formatMoney(250_000, { currency: 'INR', compact: true })).toBe('₹2.5K');
  });

  test('masks amounts when privacy mask enabled', () => {
    expect(formatMoney(500_000, { currency: 'INR', masked: true })).toBe('₹•••••');
  });

  test('parses decimal input strings into exact integer paise without float drift', () => {
    expect(parseAmountToMinor('450.50')).toBe(45050);
    expect(parseAmountToMinor('1,00,000')).toBe(10_000_000);
    expect(parseAmountToMinor('19.99')).toBe(1999);
    expect(parseAmountToMinor('₹1,250.5')).toBe(125050);
    expect(parseAmountToMinor('-250.25')).toBe(-25025);
    expect(parseAmountToMinor('abc')).toBeNull();
    expect(parseAmountToMinor('')).toBeNull();
  });

  test('converts minor units back to clean editable string', () => {
    expect(minorToInputString(45050)).toBe('450.50');
    expect(minorToInputString(100000)).toBe('1000');
  });
});
