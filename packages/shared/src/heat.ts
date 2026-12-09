import { clamp } from './math';
import type { Trade } from './types';

/** Feel engine tuning. AGENTS.md section 6.1. */
export const HEAT_CONFIG = {
  /** Rolling window the heat is computed over. */
  windowMs: 10_000,
  /** Reference volume = this share of pool liquidity (1%). */
  refLiquidityShare: 0.01,
  minClicksPerSecond: 1,
  maxClicksPerSecond: 12,
  /** A single buy at or above this share of liquidity gets a sharp ping. */
  pingBuyShare: 0.0025,
  /** A single sell at or above this share of liquidity gets a deep thud. */
  thudSellShare: 0.005,
  /** Pitch multiplier range: sells dominate → minPitch, buys dominate → maxPitch. */
  minPitch: 0.5,
  maxPitch: 2,
} as const;

export type HeatConfig = typeof HEAT_CONFIG;

export interface HeatState {
  buyUsd: number;
  sellUsd: number;
  buyCount: number;
  sellCount: number;
  /** 0..1 */
  heat: number;
  /** Clicks per second: 0 when the window has no trades (silence), otherwise 1..12. */
  clickRate: number;
  /** Share of window volume that was buying, 0..1. 0.5 when there were no trades. */
  buyShare: number;
  /** Playback rate multiplier for the click sample, 0.5..2. */
  pitch: number;
}

export type TradeCue = 'ping' | 'thud' | null;

/** Keep only trades inside the rolling window ending at `nowMs`. */
export function tradesInWindow(trades: readonly Trade[], nowMs: number, windowMs: number): Trade[] {
  const start = nowMs - windowMs;
  return trades.filter((t) => t.timestamp > start && t.timestamp <= nowMs);
}

export function computeHeat(
  trades: readonly Trade[],
  liquidityUsd: number,
  nowMs: number,
  config: HeatConfig = HEAT_CONFIG,
): HeatState {
  const window = tradesInWindow(trades, nowMs, config.windowMs);
  let buyUsd = 0;
  let sellUsd = 0;
  let buyCount = 0;
  let sellCount = 0;
  for (const t of window) {
    if (t.kind === 'buy') {
      buyUsd += t.volumeUsd;
      buyCount += 1;
    } else {
      sellUsd += t.volumeUsd;
      sellCount += 1;
    }
  }

  // Reference volume is relative to the pool size so tiny and big pools both "heat up".
  // Floor at $10 so a pool with missing/zero liquidity can't divide by log10(1) = 0.
  const refUsd = Math.max(10, liquidityUsd * config.refLiquidityShare);
  const heat = clamp(Math.log10(1 + buyUsd) / Math.log10(1 + refUsd), 0, 1);

  // Nothing traded in the window: no clicks at all, so silence really means "nobody is trading".
  const clickRate =
    buyCount + sellCount === 0
      ? 0
      : config.minClicksPerSecond + heat * (config.maxClicksPerSecond - config.minClicksPerSecond);

  const total = buyUsd + sellUsd;
  const buyShare = total > 0 ? buyUsd / total : 0.5;
  // Geometric mapping so 0.5 → 1x, 1 → maxPitch, 0 → minPitch.
  const pitch =
    buyShare >= 0.5
      ? Math.pow(config.maxPitch, (buyShare - 0.5) * 2)
      : Math.pow(config.minPitch, (0.5 - buyShare) * 2);

  return { buyUsd, sellUsd, buyCount, sellCount, heat, clickRate, buyShare, pitch };
}

/** Which extra sound/vibration a single trade deserves. */
export function tradeCue(
  trade: Trade,
  liquidityUsd: number,
  config: HeatConfig = HEAT_CONFIG,
): TradeCue {
  if (liquidityUsd <= 0) return null;
  const share = trade.volumeUsd / liquidityUsd;
  if (trade.kind === 'buy' && share >= config.pingBuyShare) return 'ping';
  if (trade.kind === 'sell' && share >= config.thudSellShare) return 'thud';
  return null;
}

/**
 * Merge freshly polled trades into the known list, dropping duplicates by trade id,
 * sorted oldest → newest, and keeping at most `maxKeep` of the newest.
 * Returns the merged list and the trades that were genuinely new.
 */
export function mergeTrades(
  known: readonly Trade[],
  incoming: readonly Trade[],
  maxKeep = 500,
): { trades: Trade[]; added: Trade[] } {
  const seen = new Set(known.map((t) => t.id));
  const added: Trade[] = [];
  for (const t of incoming) {
    if (!seen.has(t.id)) {
      seen.add(t.id);
      added.push(t);
    }
  }
  added.sort((a, b) => a.timestamp - b.timestamp);
  const trades = [...known, ...added].sort((a, b) => a.timestamp - b.timestamp).slice(-maxKeep);
  return { trades, added };
}

/** How far behind real time the trade feed runs, and when a token counts as quiet. */
export const FEED_CONFIG = {
  /** Used until we have measured the feed. */
  defaultDelayMs: 20_000,
  minDelayMs: 4_000,
  maxDelayMs: 120_000,
  /** Number of recent delay samples kept. */
  samples: 7,
  /** No trades for this long → "this token is quiet", clicks stop. */
  quietAfterMs: 60_000,
} as const;

export type FeedConfig = typeof FEED_CONFIG;

/**
 * One delay sample per poll that brought new trades: the time we received them minus
 * the newest new trade's own timestamp. That is the feed latency plus the poll gap.
 */
export function delaySample(receivedAtMs: number, added: readonly Trade[]): number | null {
  if (added.length === 0) return null;
  const newest = Math.max(...added.map((t) => t.timestamp));
  return Math.max(0, receivedAtMs - newest);
}

/**
 * Playback delay: the median of recent samples, clamped. Trades are replayed this far
 * behind real time so they keep their real spacing instead of arriving in bursts.
 */
export function feedDelayMs(samples: readonly number[], config: FeedConfig = FEED_CONFIG): number {
  const recent = samples.slice(-config.samples);
  if (recent.length === 0) return config.defaultDelayMs;
  const sorted = [...recent].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
  return clamp(median, config.minDelayMs, config.maxDelayMs);
}

/** True when the newest trade at or before `nowMs` is older than the quiet threshold (or there is none). */
export function isQuiet(
  trades: readonly Trade[],
  nowMs: number,
  config: FeedConfig = FEED_CONFIG,
): boolean {
  let newest = -Infinity;
  for (const t of trades) if (t.timestamp <= nowMs && t.timestamp > newest) newest = t.timestamp;
  return nowMs - newest > config.quietAfterMs;
}
