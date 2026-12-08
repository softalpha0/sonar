import { describe, expect, it } from 'vitest';
import {
  canFireAlarm,
  detectDumps,
  dropInWindow,
  DUMP_SENSITIVITY,
  priceSamplesFromTrades,
} from '../src/dump';
import type { Sample, Trade } from '../src/types';

const NOW = Date.parse('2026-12-07T03:12:00Z');
const MIN = 60_000;

/** reserve_in_usd sampled every 30 s: steady ~$120k, then a rug pull 3 minutes ago. */
const RUG_LIQUIDITY: Sample[] = [
  { t: NOW - 6 * MIN, value: 121_300 },
  { t: NOW - 5.5 * MIN, value: 120_900 },
  { t: NOW - 4.5 * MIN, value: 121_050 },
  { t: NOW - 3 * MIN, value: 121_400 },
  { t: NOW - 2.5 * MIN, value: 98_200 },
  { t: NOW - 1.5 * MIN, value: 71_800 },
  { t: NOW - 0.5 * MIN, value: 70_400 },
  { t: NOW, value: 70_150 },
];

const STEADY_PRICE: Sample[] = [
  { t: NOW - 4 * MIN, value: 0.0182 },
  { t: NOW - 2 * MIN, value: 0.0179 },
  { t: NOW, value: 0.0176 },
];

const CRASH_PRICE: Sample[] = [
  { t: NOW - 4 * MIN, value: 0.0182 },
  { t: NOW - 2 * MIN, value: 0.0175 },
  { t: NOW - 1 * MIN, value: 0.0121 },
  { t: NOW, value: 0.0118 },
];

function sell(volumeUsd: number, secondsAgo: number): Trade {
  const txHash = `3Hk${volumeUsd}sellFixture${secondsAgo}`;
  return { id: txHash, txHash, kind: 'sell', volumeUsd, timestamp: NOW - secondsAgo * 1000 };
}

describe('dropInWindow', () => {
  it('measures peak-to-latest drop and duration', () => {
    const d = dropInWindow(RUG_LIQUIDITY, NOW, 5 * MIN)!;
    expect(d.drop).toBeCloseTo((121_400 - 70_150) / 121_400, 6);
    expect(d.durationMs).toBe(3 * MIN);
  });

  it('returns null with fewer than two samples in the window', () => {
    expect(dropInWindow([{ t: NOW, value: 1 }], NOW, 5 * MIN)).toBeNull();
  });

  it('reports no drop when the latest sample is the peak', () => {
    const rising: Sample[] = [
      { t: NOW - MIN, value: 1 },
      { t: NOW, value: 2 },
    ];
    expect(dropInWindow(rising, NOW, 5 * MIN)).toEqual({ drop: 0, durationMs: 0 });
  });
});

describe('detectDumps (medium)', () => {
  it('fires on a liquidity pull of 30%+ within 5 minutes', () => {
    const events = detectDumps({
      trades: [],
      liquidity: RUG_LIQUIDITY,
      price: STEADY_PRICE,
      liquidityUsd: 70_150,
      nowMs: NOW,
    });
    expect(events).toHaveLength(1);
    expect(events[0]!.kind).toBe('liquidityPull');
    expect(events[0]!.message).toBe('Liquidity -42% in 3 minutes');
  });

  it('fires on one sell ≥ 3% of pool liquidity', () => {
    const events = detectDumps({
      trades: [sell(900, 40), sell(4_100, 12)],
      liquidity: [],
      price: [],
      liquidityUsd: 120_000,
      nowMs: NOW,
    });
    expect(events.map((e) => e.kind)).toEqual(['bigSell']);
    expect(events[0]!.magnitude).toBeCloseTo(4_100 / 120_000, 6);
    expect(events[0]!.message).toBe('One sell of $4,100, 3% of the pool');
  });

  it('fires on a 25%+ price crash', () => {
    const events = detectDumps({
      trades: [],
      liquidity: [],
      price: CRASH_PRICE,
      liquidityUsd: 120_000,
      nowMs: NOW,
    });
    expect(events.map((e) => e.kind)).toEqual(['priceCrash']);
    expect(events[0]!.message).toBe('Price -35% in 4 minutes');
  });

  it('stays quiet on normal trading', () => {
    const events = detectDumps({
      trades: [sell(900, 40), sell(1_200, 12)],
      liquidity: RUG_LIQUIDITY.slice(0, 4),
      price: STEADY_PRICE,
      liquidityUsd: 121_400,
      nowMs: NOW,
    });
    expect(events).toEqual([]);
  });
});

describe('sensitivity', () => {
  it('high fires on moves that medium ignores, low ignores what medium fires on', () => {
    const input = {
      trades: [sell(2_600, 10)],
      liquidity: [],
      price: [],
      liquidityUsd: 100_000,
      nowMs: NOW,
    };
    expect(detectDumps(input, DUMP_SENSITIVITY.high)).toHaveLength(1);
    expect(detectDumps(input, DUMP_SENSITIVITY.medium)).toHaveLength(0);
    const rug = { ...input, trades: [], liquidity: RUG_LIQUIDITY };
    expect(detectDumps(rug, DUMP_SENSITIVITY.medium)).toHaveLength(1);
    expect(detectDumps(rug, DUMP_SENSITIVITY.low)).toHaveLength(1); // 42% ≥ 40%
  });
});

describe('canFireAlarm', () => {
  it('allows one alarm per token per 10 minutes', () => {
    expect(canFireAlarm(null, NOW)).toBe(true);
    expect(canFireAlarm(NOW - 9 * MIN, NOW)).toBe(false);
    expect(canFireAlarm(NOW - 10 * MIN, NOW)).toBe(true);
  });
});

describe('priceSamplesFromTrades', () => {
  const t = (timestamp: number, volumeUsd: number, priceUsd?: number) => ({
    id: `x${timestamp}`,
    txHash: `h${timestamp}`,
    kind: 'sell' as const,
    volumeUsd,
    timestamp,
    priceUsd,
  });

  it('ignores dust trades whose price is meaningless', () => {
    // Real case (QRL, 8 Dec 2026): $0.00 trades priced at 8e-8 next to a real price of 2.5e-5.
    const samples = priceSamplesFromTrades([
      t(3, 57, 2.25e-5),
      t(1, 0, 8.4e-8),
      t(2, 0.004, 0.385),
    ]);
    expect(samples).toEqual([{ t: 3, value: 2.25e-5 }]);
  });

  it('skips trades without a price and sorts by time', () => {
    expect(priceSamplesFromTrades([t(5, 10, 2), t(4, 10), t(1, 10, 3)])).toEqual([
      { t: 1, value: 3 },
      { t: 5, value: 2 },
    ]);
  });

  it('does not see a crash in the dust case', () => {
    const trades = [t(0, 50, 2.5e-5), t(60_000, 0, 8.4e-8), t(120_000, 40, 2.4e-5)];
    const events = detectDumps({
      trades,
      liquidity: [],
      price: priceSamplesFromTrades(trades),
      liquidityUsd: 33_000,
      nowMs: 120_000,
    });
    expect(events.filter((e) => e.kind === 'priceCrash')).toHaveLength(0);
  });
});
