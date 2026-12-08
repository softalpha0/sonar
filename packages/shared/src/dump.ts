import { formatDuration, formatPct, formatUsd } from './format';
import type { Sample, Trade } from './types';

/** AGENTS.md section 6.2. Medium is the default from the brief. */
export interface DumpConfig {
  /** One sell at or above this share of pool liquidity. */
  bigSellShare: number;
  /** Liquidity falls by at least this share inside `windowMs`. */
  liquidityDropShare: number;
  /** Price falls by at least this share inside `windowMs`. */
  priceDropShare: number;
  windowMs: number;
  /** At most one alarm per token per this long. */
  debounceMs: number;
}

export type DumpSensitivity = 'low' | 'medium' | 'high';

const FIVE_MIN = 5 * 60_000;
const TEN_MIN = 10 * 60_000;

/** "High" sensitivity means it fires more easily (smaller moves). */
export const DUMP_SENSITIVITY: Record<DumpSensitivity, DumpConfig> = {
  low: {
    bigSellShare: 0.05,
    liquidityDropShare: 0.4,
    priceDropShare: 0.35,
    windowMs: FIVE_MIN,
    debounceMs: TEN_MIN,
  },
  medium: {
    bigSellShare: 0.03,
    liquidityDropShare: 0.3,
    priceDropShare: 0.25,
    windowMs: FIVE_MIN,
    debounceMs: TEN_MIN,
  },
  high: {
    bigSellShare: 0.02,
    liquidityDropShare: 0.2,
    priceDropShare: 0.15,
    windowMs: FIVE_MIN,
    debounceMs: TEN_MIN,
  },
};

export type DumpKind = 'bigSell' | 'liquidityPull' | 'priceCrash';

export interface DumpEvent {
  kind: DumpKind;
  /** Unix ms of the moment that triggered it. */
  at: number;
  /** Plain-language line for the alarm screen, e.g. "Liquidity -42% in 3 minutes". */
  message: string;
  /** Size of the move: sell share of liquidity, or drop share (0..1). */
  magnitude: number;
  txHash?: string;
}

export interface DumpInput {
  /** Trades seen so far (any order). */
  trades: readonly Trade[];
  /** reserve_in_usd samples (any order). */
  liquidity: readonly Sample[];
  /** Price samples in USD (any order). */
  price: readonly Sample[];
  /** Current pool liquidity used to size single sells. */
  liquidityUsd: number;
  nowMs: number;
}

/**
 * Biggest drop from a peak to the latest sample within the window.
 * Returns the drop share (0..1) and how long it took.
 */
export function dropInWindow(
  samples: readonly Sample[],
  nowMs: number,
  windowMs: number,
): { drop: number; durationMs: number } | null {
  const inWindow = samples
    .filter((s) => s.t >= nowMs - windowMs && s.t <= nowMs && s.value > 0)
    .sort((a, b) => a.t - b.t);
  const latest = inWindow[inWindow.length - 1];
  if (!latest || inWindow.length < 2) return null;
  let peak = inWindow[0]!;
  for (const s of inWindow) if (s.value > peak.value) peak = s;
  if (peak.t >= latest.t) return { drop: 0, durationMs: 0 };
  return { drop: (peak.value - latest.value) / peak.value, durationMs: latest.t - peak.t };
}

/** Every dump signal present right now. The caller applies the debounce. */
export function detectDumps(
  input: DumpInput,
  config: DumpConfig = DUMP_SENSITIVITY.medium,
): DumpEvent[] {
  const events: DumpEvent[] = [];
  const { nowMs } = input;

  if (input.liquidityUsd > 0) {
    const recentSells = input.trades.filter(
      (t) => t.kind === 'sell' && t.timestamp >= nowMs - config.windowMs && t.timestamp <= nowMs,
    );
    let biggest: Trade | null = null;
    for (const t of recentSells) if (!biggest || t.volumeUsd > biggest.volumeUsd) biggest = t;
    if (biggest) {
      const share = biggest.volumeUsd / input.liquidityUsd;
      if (share >= config.bigSellShare) {
        events.push({
          kind: 'bigSell',
          at: biggest.timestamp,
          magnitude: share,
          txHash: biggest.txHash,
          message: `One sell of ${formatUsd(biggest.volumeUsd)}, ${formatPct(share * 100).replace('+', '')} of the pool`,
        });
      }
    }
  }

  const liq = dropInWindow(input.liquidity, nowMs, config.windowMs);
  if (liq && liq.drop >= config.liquidityDropShare) {
    events.push({
      kind: 'liquidityPull',
      at: nowMs,
      magnitude: liq.drop,
      message: `Liquidity ${formatPct(-liq.drop * 100)} in ${formatDuration(liq.durationMs)}`,
    });
  }

  const px = dropInWindow(input.price, nowMs, config.windowMs);
  if (px && px.drop >= config.priceDropShare) {
    events.push({
      kind: 'priceCrash',
      at: nowMs,
      magnitude: px.drop,
      message: `Price ${formatPct(-px.drop * 100)} in ${formatDuration(px.durationMs)}`,
    });
  }

  return events;
}

/** True when enough time has passed since the last alarm for this token. */
export function canFireAlarm(
  lastFiredAt: number | null | undefined,
  nowMs: number,
  config: DumpConfig = DUMP_SENSITIVITY.medium,
): boolean {
  return lastFiredAt == null || nowMs - lastFiredAt >= config.debounceMs;
}

/**
 * Price samples for dump detection, taken from trades. Dust trades (a few cents or $0) carry
 * meaningless prices and would fake a -100% "crash", so trades under `minUsd` are ignored.
 */
export function priceSamplesFromTrades(trades: readonly Trade[], minUsd = 1): Sample[] {
  return trades
    .filter((t) => t.volumeUsd >= minUsd && t.priceUsd != null && t.priceUsd > 0)
    .map((t) => ({ t: t.timestamp, value: t.priceUsd! }))
    .sort((a, b) => a.t - b.t);
}
