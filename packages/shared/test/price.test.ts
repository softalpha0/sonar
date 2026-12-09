import { describe, expect, it } from 'vitest';
import {
  CURRENCIES,
  currencyFor,
  describeFiatInSol,
  fiatInSol,
  formatFiat,
  isSupportedCurrency,
  parsePriceAmounts,
  pickBestPrice,
} from '../src/price';

describe('parsePriceAmounts: naira (kept from the naira-only version)', () => {
  it.each([
    ['₦3,500', 3500],
    ['N3500', 3500],
    ['NGN 3,500.00', 3500],
    ['3.5k', 3500],
    ['#1,200', 1200],
    ['₦ 850', 850],
    ['2,500 naira', 2500],
    ['N1.2m', 1_200_000],
    ['₦1 250 000', 1_250_000],
  ])('reads %s as %d', (text, expected) => {
    expect(pickBestPrice(text)?.amount).toBe(expected);
  });

  it('knows these are naira', () => {
    for (const t of ['₦3,500', 'N3500', 'NGN 3,500.00', '#1,200', '2,500 naira']) {
      expect(pickBestPrice(t)?.currency).toBe('ngn');
    }
    expect(pickBestPrice('3.5k')?.currency).toBeNull();
  });

  it('prefers the largest amount next to a currency marker on a real price tag', () => {
    const ocr = `TECNO SPARK 20\n8GB RAM 128GB\nWAS N245,000\nNOW ₦219,999\nPromo ends 31/12`;
    expect(pickBestPrice(ocr)!.amount).toBe(245_000);
    const amounts = parsePriceAmounts(ocr)
      .filter((a) => a.hasMarker)
      .map((a) => a.amount);
    expect(amounts).toEqual([245_000, 219_999]);
  });

  it('reads a fuel pump display', () => {
    const ocr = 'PMS\nPRICE/LITRE ₦1,030.00\nLITRES 12.62\nAMOUNT ₦13,000.00';
    expect(pickBestPrice(ocr)?.amount).toBe(13_000);
  });

  it('reads a suya menu board and offers every price as a choice', () => {
    const ocr = 'Mallam Suya Spot\nBeef suya N3,500\nChicken N4,000\nKilishi 1.5k';
    const amounts = parsePriceAmounts(ocr).map((a) => a.amount);
    expect(amounts.slice(0, 2)).toEqual([4000, 3500]);
    expect(amounts).toContain(1500);
  });

  it('does not treat words starting with N or R as a marker', () => {
    expect(parsePriceAmounts('NOKIA 3310').every((a) => !a.hasMarker)).toBe(true);
    expect(parsePriceAmounts('ROOM 204').every((a) => !a.hasMarker)).toBe(true);
  });

  it('drops numbers over 8 digits unless a currency marker is next to them', () => {
    const ocr =
      'Shoprite Lekki\n6154000123456\nTel 08031234567\nOrder #1234567890\nTOTAL ₦12,450.00';
    expect(parsePriceAmounts(ocr).map((a) => a.amount)).toEqual([12_450]);
    expect(pickBestPrice('Land, Ajah ₦125,000,000')?.amount).toBe(125_000_000);
    expect(pickBestPrice('N150000000')?.amount).toBe(150_000_000);
    expect(pickBestPrice('NGN 1,500,000,000')?.amount).toBe(1_500_000_000);
    expect(pickBestPrice('200000000 naira')?.amount).toBe(200_000_000);
    expect(pickBestPrice('Total 12345678')?.amount).toBe(12_345_678);
  });

  it('falls back to bare numbers when there is no marker', () => {
    expect(pickBestPrice('Total 4500')).toMatchObject({
      amount: 4500,
      hasMarker: false,
      currency: null,
    });
    expect(pickBestPrice('size 7')).toBeNull();
    expect(pickBestPrice('')).toBeNull();
  });
});

describe('parsePriceAmounts: other currencies', () => {
  it.each([
    ['$4.99', 4.99, 'usd'],
    ['US$ 120', 120, 'usd'],
    ['20 USD', 20, 'usd'],
    ['€12.50', 12.5, 'eur'],
    ['3,50 €', 3.5, 'eur'],
    ['EUR 1,299.00', 1299, 'eur'],
    ['£2.40', 2.4, 'gbp'],
    ['₹1,499', 1499, 'inr'],
    ['Rs. 250', 250, 'inr'],
    ['¥1,200', 1200, 'jpy'],
    ['R 89.99', 89.99, 'zar'],
    ['R$ 35,90', 35.9, 'brl'],
    ['C$15', 15, 'cad'],
    ['Rp 25.000', 25_000, 'idr'],
    ['€1.299,00', 1299, 'eur'],
    ['₱450', 450, 'php'],
    ['CHF 9.90', 9.9, 'chf'],
  ])('reads %s as %d %s', (text, amount, currency) => {
    expect(pickBestPrice(text)).toMatchObject({ amount, currency, hasMarker: true });
  });

  it('reads a coffee shop menu in dollars', () => {
    const ocr = 'BLUE BOTTLE\nLatte $5.25\nCappuccino $4.75\nCroissant $3.95\n12 oz';
    const found = parsePriceAmounts(ocr);
    expect(found[0]).toMatchObject({ amount: 5.25, currency: 'usd' });
    expect(found.filter((a) => a.hasMarker).map((a) => a.amount)).toEqual([5.25, 4.75, 3.95]);
  });

  it('reads a UK receipt total', () => {
    const ocr = 'TESCO\nMilk 2L £1.65\nBread £1.40\nTOTAL £3.05\nVAT NO 220430231';
    expect(pickBestPrice(ocr)).toMatchObject({ amount: 3.05, currency: 'gbp' });
  });
});

describe('currencies', () => {
  it('only lists currencies CoinGecko prices SOL in, each once', () => {
    const codes = CURRENCIES.map((c) => c.code);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes).toEqual(expect.arrayContaining(['usd', 'eur', 'gbp', 'ngn']));
    expect(isSupportedCurrency('USD')).toBe(true);
    expect(isSupportedCurrency('kes')).toBe(false);
    expect(currencyFor('jpy')?.decimals).toBe(0);
  });

  it('formats money the way a price tag does', () => {
    expect(formatFiat(4.5, 'usd')).toBe('$4.50');
    expect(formatFiat(3500, 'ngn')).toBe('₦3,500');
    expect(formatFiat(1200, 'jpy')).toBe('¥1,200');
    expect(formatFiat(25000, 'idr')).toBe('Rp 25,000');
    expect(formatFiat(9.9, 'chf')).toBe('CHF 9.90');
    expect(formatFiat(12.5, 'eur')).toBe('€12.50');
  });
});

describe('fiatInSol', () => {
  // SOL ≈ ₦215,000 today; ≈ ₦184,000 a year earlier.
  const r = fiatInSol(3500, 215_000, 184_000);

  it('converts today and on the past date', () => {
    expect(r.solToday).toBeCloseTo(0.016279, 5);
    expect(r.solThen).toBeCloseTo(0.019022, 5);
    expect(r.worthNow).toBeCloseTo(4089.67, 1);
    expect(r.changePct).toBeCloseTo(16.85, 1);
  });

  it('writes the plain sentence in the right currency', () => {
    expect(describeFiatInSol(r, 'ngn', '8 Dec 2025')).toBe(
      '₦3,500 = 0.016 SOL today. Put into SOL on 8 Dec 2025, it would be ₦4,090 now (+17%).',
    );
    const usd = fiatInSol(25, 182.41, 228.7);
    expect(describeFiatInSol(usd, 'usd', '8 Dec 2025')).toBe(
      '$25.00 = 0.14 SOL today. Put into SOL on 8 Dec 2025, it would be $19.94 now (-20%).',
    );
  });

  it('rejects zero or negative inputs', () => {
    expect(() => fiatInSol(0, 1, 1)).toThrow();
    expect(() => fiatInSol(100, 0, 1)).toThrow();
  });
});
