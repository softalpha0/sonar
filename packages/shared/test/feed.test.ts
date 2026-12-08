import { describe, expect, it } from 'vitest';
import { delaySample, FEED_CONFIG, feedDelayMs, isQuiet } from '../src/heat';
import type { Trade } from '../src/types';

const trade = (timestamp: number, kind: Trade['kind'] = 'buy'): Trade => ({
  id: `t${timestamp}`,
  txHash: `h${timestamp}`,
  kind,
  volumeUsd: 100,
  timestamp,
});

describe('delaySample', () => {
  it('measures from the newest new trade', () => {
    expect(delaySample(100_000, [trade(70_000), trade(88_000), trade(80_000)])).toBe(12_000);
  });
  it('is null when nothing new arrived', () => {
    expect(delaySample(100_000, [])).toBeNull();
  });
  it('never goes negative when clocks disagree', () => {
    expect(delaySample(100_000, [trade(101_000)])).toBe(0);
  });
});

describe('feedDelayMs', () => {
  it('uses the default before any sample', () => {
    expect(feedDelayMs([])).toBe(FEED_CONFIG.defaultDelayMs);
  });
  it('takes the median so one slow poll does not drag playback', () => {
    expect(feedDelayMs([10_000, 12_000, 90_000])).toBe(12_000);
    expect(feedDelayMs([10_000, 14_000])).toBe(12_000);
  });
  it('only looks at the most recent samples', () => {
    const old = [100_000, 100_000, 100_000];
    const recent = Array.from({ length: FEED_CONFIG.samples }, () => 8_000);
    expect(feedDelayMs([...old, ...recent])).toBe(8_000);
  });
  it('clamps to the allowed range', () => {
    expect(feedDelayMs([500])).toBe(FEED_CONFIG.minDelayMs);
    expect(feedDelayMs([10 * 60_000])).toBe(FEED_CONFIG.maxDelayMs);
  });
});

describe('isQuiet', () => {
  it('is quiet with no trades', () => {
    expect(isQuiet([], 1_000_000)).toBe(true);
  });
  it('is not quiet right after a trade', () => {
    expect(isQuiet([trade(990_000)], 1_000_000)).toBe(false);
  });
  it('turns quiet once the newest trade is over a minute old', () => {
    expect(isQuiet([trade(1_000_000 - 61_000)], 1_000_000)).toBe(true);
  });
  it('ignores trades that are not due yet in playback', () => {
    expect(isQuiet([trade(500_000), trade(1_005_000)], 1_000_000)).toBe(true);
  });
});
