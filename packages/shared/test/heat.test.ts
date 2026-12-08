import { describe, expect, it } from 'vitest';
import { computeHeat, HEAT_CONFIG, mergeTrades, tradeCue } from '../src/heat';
import { BUSY_BUYING, NOW, POOL_LIQUIDITY_USD, QUIET, SELLING } from './fixtures/trades';

describe('computeHeat', () => {
  it('sums buys and sells inside the 10 s window only', () => {
    const h = computeHeat(BUSY_BUYING, POOL_LIQUIDITY_USD, NOW);
    expect(h.buyCount).toBe(8);
    expect(h.sellCount).toBe(2);
    expect(h.buyUsd).toBeCloseTo(1038.05, 2);
    expect(h.sellUsd).toBeCloseTo(86.4, 2);
  });

  it('heat follows log10(1 + buyUsd) / log10(1 + 1% of liquidity)', () => {
    const h = computeHeat(BUSY_BUYING, POOL_LIQUIDITY_USD, NOW);
    const expected = Math.log10(1 + 1038.05) / Math.log10(1 + 824);
    expect(h.heat).toBeCloseTo(Math.min(1, expected), 6);
    expect(h.heat).toBe(1); // more than 1% of the pool bought in 10 s: maxed out
    expect(h.clickRate).toBe(12);
  });

  it('is relative to pool size: the same buys barely warm a big pool', () => {
    const small = computeHeat(QUIET, 5_000, NOW);
    const big = computeHeat(QUIET, 50_000_000, NOW);
    expect(small.heat).toBeGreaterThan(big.heat);
    expect(big.clickRate).toBeGreaterThanOrEqual(HEAT_CONFIG.minClicksPerSecond);
  });

  it('click rate is linear between 1 and 12', () => {
    const h = computeHeat(QUIET, POOL_LIQUIDITY_USD, NOW);
    expect(h.clickRate).toBeCloseTo(1 + h.heat * 11, 10);
    expect(h.clickRate).toBeGreaterThan(1);
    expect(h.clickRate).toBeLessThan(12);
  });

  it('pitch rises when buys dominate and falls when sells dominate', () => {
    expect(computeHeat(BUSY_BUYING, POOL_LIQUIDITY_USD, NOW).pitch).toBeGreaterThan(1.5);
    expect(computeHeat(SELLING, POOL_LIQUIDITY_USD, NOW).pitch).toBeLessThan(0.6);
  });

  it('handles no trades and zero liquidity without NaN', () => {
    const h = computeHeat([], 0, NOW);
    expect(h).toMatchObject({ heat: 0, clickRate: 1, buyShare: 0.5, pitch: 1 });
  });
});

describe('tradeCue', () => {
  it('pings on buys ≥ 0.25% of liquidity and thuds on sells ≥ 0.5%', () => {
    const bigBuy = BUSY_BUYING[7]!; // $410.60 = 0.498% of $82.4k
    const smallBuy = BUSY_BUYING[0]!;
    const bigSell = SELLING[3]!; // $910 = 1.1%
    const smallSell = BUSY_BUYING[6]!; // $55
    expect(tradeCue(bigBuy, POOL_LIQUIDITY_USD)).toBe('ping');
    expect(tradeCue(smallBuy, POOL_LIQUIDITY_USD)).toBeNull();
    expect(tradeCue(bigSell, POOL_LIQUIDITY_USD)).toBe('thud');
    expect(tradeCue(smallSell, POOL_LIQUIDITY_USD)).toBeNull();
    expect(tradeCue(bigBuy, 0)).toBeNull();
  });
});

describe('mergeTrades', () => {
  it('dedupes by trade id and returns only new trades', () => {
    const first = mergeTrades([], BUSY_BUYING.slice(0, 5));
    expect(first.added).toHaveLength(5);
    const second = mergeTrades(first.trades, BUSY_BUYING.slice(3, 8));
    expect(second.added.map((t) => t.id)).toEqual(BUSY_BUYING.slice(5, 8).map((t) => t.id));
    expect(second.trades).toHaveLength(8);
    expect(second.trades[0]!.timestamp).toBeLessThan(second.trades[7]!.timestamp);
  });

  it('keeps only the newest maxKeep trades', () => {
    const r = mergeTrades([], BUSY_BUYING, 3);
    expect(r.trades).toHaveLength(3);
    expect(r.trades[2]!.timestamp).toBe(Math.max(...BUSY_BUYING.map((t) => t.timestamp)));
  });
});
