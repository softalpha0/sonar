import { describe, expect, it } from 'vitest';
import {
  describeNairaInSol,
  nairaInSol,
  parseNairaAmounts,
  pickBestNairaAmount,
} from '../src/naira';

describe('parseNairaAmounts', () => {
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
    expect(pickBestNairaAmount(text)?.amount).toBe(expected);
  });

  it('prefers the largest amount next to a currency marker on a real price tag', () => {
    // OCR from a phone shop shelf label
    const ocr = `TECNO SPARK 20\n8GB RAM 128GB\nWAS N245,000\nNOW ₦219,999\nPromo ends 31/12`;
    const best = pickBestNairaAmount(ocr)!;
    expect(best.amount).toBe(245_000);
    const amounts = parseNairaAmounts(ocr)
      .filter((a) => a.hasMarker)
      .map((a) => a.amount);
    expect(amounts).toEqual([245_000, 219_999]);
  });

  it('reads a fuel pump display', () => {
    const ocr = 'PMS\nPRICE/LITRE ₦1,030.00\nLITRES 12.62\nAMOUNT ₦13,000.00';
    expect(pickBestNairaAmount(ocr)?.amount).toBe(13_000);
  });

  it('reads a suya menu board and offers every price as a choice', () => {
    const ocr = 'Mallam Suya Spot\nBeef suya N3,500\nChicken N4,000\nKilishi 1.5k';
    const amounts = parseNairaAmounts(ocr).map((a) => a.amount);
    expect(amounts.slice(0, 2)).toEqual([4000, 3500]);
    expect(amounts).toContain(1500);
  });

  it('does not treat words starting with N as a marker', () => {
    // "N" inside a word like NOKIA must not count as a naira sign.
    expect(parseNairaAmounts('NOKIA 3310').every((a) => !a.hasMarker)).toBe(true);
  });

  it('drops numbers over 8 digits unless ₦, N or NGN is next to them', () => {
    // Receipt: barcode, phone number and order number must not become amount chips.
    const ocr =
      'Shoprite Lekki\n6154000123456\nTel 08031234567\nOrder #1234567890\nTOTAL ₦12,450.00';
    expect(parseNairaAmounts(ocr).map((a) => a.amount)).toEqual([12_450]);
    expect(pickBestNairaAmount('Land, Ajah ₦125,000,000')?.amount).toBe(125_000_000);
    expect(pickBestNairaAmount('N150000000')?.amount).toBe(150_000_000);
    expect(pickBestNairaAmount('NGN 1,500,000,000')?.amount).toBe(1_500_000_000);
    expect(pickBestNairaAmount('200000000 naira')?.amount).toBe(200_000_000);
    // 8 digits is still fine without a marker.
    expect(pickBestNairaAmount('Total 12345678')?.amount).toBe(12_345_678);
  });

  it('falls back to bare numbers when there is no marker', () => {
    expect(pickBestNairaAmount('Total 4500')).toMatchObject({ amount: 4500, hasMarker: false });
    expect(pickBestNairaAmount('size 7')).toBeNull();
    expect(pickBestNairaAmount('')).toBeNull();
  });
});

describe('nairaInSol', () => {
  // SOL ≈ ₦215,000 today; ≈ ₦184,000 a year earlier.
  const r = nairaInSol(3500, 215_000, 184_000);

  it('converts today and on the past date', () => {
    expect(r.solToday).toBeCloseTo(0.016279, 5);
    expect(r.solThen).toBeCloseTo(0.019022, 5);
    expect(r.worthNowNgn).toBeCloseTo(4089.67, 1);
    expect(r.changePct).toBeCloseTo(16.85, 1);
  });

  it('writes the plain sentence', () => {
    expect(describeNairaInSol(r, '8 Dec 2025')).toBe(
      '₦3,500 = 0.016 SOL today. Put into SOL on 8 Dec 2025, it would be ₦4,090 now (+17%).',
    );
  });

  it('rejects zero or negative inputs', () => {
    expect(() => nairaInSol(0, 1, 1)).toThrow();
    expect(() => nairaInSol(100, 0, 1)).toThrow();
  });
});
