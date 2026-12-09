import { describe, expect, it } from 'vitest';
import {
  formatDuration,
  formatNgn,
  formatPct,
  formatSol,
  formatUsd,
  formatUsdCompact,
} from '../src/format';
import { clamp, toNumber } from '../src/math';

describe('format', () => {
  it('keeps stat-tile money short', () => {
    expect(formatUsdCompact(206_626)).toBe('$206.6K');
    expect(formatUsdCompact(6200)).toBe('$6.2K');
    expect(formatUsdCompact(1000)).toBe('$1K');
    expect(formatUsdCompact(999_960)).toBe('$1M');
    expect(formatUsdCompact(14_200_000)).toBe('$14.2M');
    expect(formatUsdCompact(950)).toBe('$950');
    expect(formatUsdCompact(0)).toBe('$0');
    expect(formatUsdCompact(-2500)).toBe('-$2.5K');
  });

  it('formats money and time in plain words', () => {
    expect(formatUsd(6200)).toBe('$6,200');
    expect(formatUsd(14_200_000)).toBe('$14.2M');
    expect(formatUsd(0.0042)).toBe('$0.0042');
    expect(formatNgn(4089.67)).toBe('₦4,090');
    expect(formatSol(0.0016279)).toBe('0.0016 SOL');
    expect(formatSol(2.5)).toBe('2.5 SOL');
    expect(formatPct(-42.3)).toBe('-42%');
    expect(formatPct(16.9)).toBe('+17%');
    expect(formatDuration(3 * 3_600_000)).toBe('3 hours');
    expect(formatDuration(20_000)).toBe('1 minute');
    expect(formatDuration(4 * 86_400_000)).toBe('4 days');
  });
  it('parses CoinGecko number strings', () => {
    expect(toNumber('6838.7966')).toBe(6838.7966);
    expect(toNumber(null)).toBeNull();
    expect(toNumber('')).toBeNull();
    expect(toNumber('abc')).toBeNull();
    expect(clamp(NaN, 0, 1)).toBe(0);
  });
});
