import { formatDuration, formatUsd } from './format';

/** AGENTS.md section 6.4. All thresholds in one place. */
export const SAFETY_CONFIG = {
  liquidityDangerUsd: 10_000,
  liquidityWatchUsd: 50_000,
  poolAgeDangerMs: 24 * 60 * 60_000,
  poolAgeWatchMs: 7 * 24 * 60 * 60_000,
  top10DangerPct: 50,
  top10WatchPct: 30,
  /** Sell share of last-hour volume. */
  sellShareDanger: 0.65,
  sellShareWatch: 0.55,
  /** GeckoTerminal score (0..100) below this is a Watch. */
  gtScoreWatch: 30,
} as const;

export type SafetyConfig = typeof SAFETY_CONFIG;

export type CheckStatus = 'pass' | 'watch' | 'danger';
export type CheckId =
  | 'liquidity'
  | 'poolAge'
  | 'mintAuthority'
  | 'freezeAuthority'
  | 'top10Holders'
  | 'sellPressure'
  | 'coingeckoFlags';

export interface SafetyCheck {
  id: CheckId;
  label: string;
  status: CheckStatus;
  sentence: string;
}

export type AuthorityState = 'active' | 'renounced' | 'unknown';
export type HoneypotState = 'yes' | 'no' | 'unknown';

export interface SafetyInput {
  liquidityUsd: number | null;
  /** Unix ms when the main pool was created. */
  poolCreatedAtMs: number | null;
  mintAuthority: AuthorityState;
  freezeAuthority: AuthorityState;
  /** Percent of supply (0..100) held by the 10 largest holders. */
  top10Pct: number | null;
  /** Last hour volumes from recent trades. */
  buyVolumeUsd: number | null;
  sellVolumeUsd: number | null;
  isHoneypot: HoneypotState;
  /** GeckoTerminal score 0..100. */
  gtScore: number | null;
  nowMs: number;
}

export type Verdict = 'risky' | 'careful' | 'looksOk';

export interface SafetyReport {
  verdict: Verdict;
  verdictLabel: 'Risky' | 'Careful' | 'Looks OK';
  verdictColor: 'red' | 'amber' | 'green';
  checks: SafetyCheck[];
  disclaimer: string;
}

export const DISCLAIMER = 'This is data, not advice.';

/**
 * CoinGecko returns mint/freeze authority as "no" when renounced, or an address / "yes" when
 * still active. null/undefined means unknown.
 */
export function parseAuthority(value: unknown): AuthorityState {
  if (typeof value !== 'string' || value.trim() === '') return 'unknown';
  const v = value.trim().toLowerCase();
  if (v === 'no' || v === 'none' || v === 'null' || v === 'false') return 'renounced';
  if (v === 'unknown') return 'unknown';
  return 'active';
}

export function parseHoneypot(value: unknown): HoneypotState {
  if (value === true || value === 'yes' || value === 'true') return 'yes';
  if (value === false || value === 'no' || value === 'false') return 'no';
  return 'unknown';
}

/** A round number near 8% of liquidity, used to make thin pools concrete. */
function exampleSellUsd(liquidityUsd: number): number {
  const raw = liquidityUsd * 0.08;
  if (raw < 10) return Math.max(1, Math.round(raw));
  const magnitude = Math.pow(10, Math.floor(Math.log10(raw)));
  return Math.round(raw / magnitude) * magnitude;
}

function checkLiquidity(input: SafetyInput, c: SafetyConfig): SafetyCheck {
  const base = { id: 'liquidity' as const, label: 'Liquidity' };
  const liq = input.liquidityUsd;
  if (liq == null) {
    return { ...base, status: 'watch', sentence: "We couldn't find a pool with liquidity data." };
  }
  if (liq < c.liquidityDangerUsd) {
    return {
      ...base,
      status: 'danger',
      sentence: `Only ${formatUsd(liq)} in the pool. A ${formatUsd(exampleSellUsd(liq))} sell moves the price a lot.`,
    };
  }
  if (liq < c.liquidityWatchUsd) {
    return {
      ...base,
      status: 'watch',
      sentence: `${formatUsd(liq)} in the pool. Bigger trades will move the price.`,
    };
  }
  return { ...base, status: 'pass', sentence: `${formatUsd(liq)} in the main pool.` };
}

function checkPoolAge(input: SafetyInput, c: SafetyConfig): SafetyCheck {
  const base = { id: 'poolAge' as const, label: 'Pool age' };
  if (input.poolCreatedAtMs == null) {
    return { ...base, status: 'watch', sentence: "We don't know when this pool was created." };
  }
  const age = Math.max(0, input.nowMs - input.poolCreatedAtMs);
  const sentence = `This pool is ${formatDuration(age)} old.`;
  if (age < c.poolAgeDangerMs) return { ...base, status: 'danger', sentence };
  if (age < c.poolAgeWatchMs) return { ...base, status: 'watch', sentence };
  return { ...base, status: 'pass', sentence };
}

function checkMint(input: SafetyInput): SafetyCheck {
  const base = { id: 'mintAuthority' as const, label: 'Mint authority' };
  switch (input.mintAuthority) {
    case 'active':
      return { ...base, status: 'danger', sentence: 'The creator can still print more tokens.' };
    case 'renounced':
      return { ...base, status: 'pass', sentence: 'Nobody can print more of this token.' };
    default:
      return { ...base, status: 'watch', sentence: "We couldn't check who can print more tokens." };
  }
}

function checkFreeze(input: SafetyInput): SafetyCheck {
  const base = { id: 'freezeAuthority' as const, label: 'Freeze authority' };
  switch (input.freezeAuthority) {
    case 'active':
      return { ...base, status: 'danger', sentence: 'The creator can freeze your tokens.' };
    case 'renounced':
      return { ...base, status: 'pass', sentence: 'Nobody can freeze your tokens.' };
    default:
      return { ...base, status: 'watch', sentence: "We couldn't check if tokens can be frozen." };
  }
}

function checkTop10(input: SafetyInput, c: SafetyConfig): SafetyCheck {
  const base = { id: 'top10Holders' as const, label: 'Top 10 holders' };
  const pct = input.top10Pct;
  if (pct == null) {
    return { ...base, status: 'watch', sentence: "We couldn't load the holder list." };
  }
  const sentence = `10 wallets hold ${Math.round(pct)}% of all tokens.`;
  if (pct > c.top10DangerPct) return { ...base, status: 'danger', sentence };
  if (pct > c.top10WatchPct) return { ...base, status: 'watch', sentence };
  return { ...base, status: 'pass', sentence };
}

function checkSellPressure(input: SafetyInput, c: SafetyConfig): SafetyCheck {
  const base = { id: 'sellPressure' as const, label: 'Sell pressure' };
  const buy = input.buyVolumeUsd;
  const sell = input.sellVolumeUsd;
  if (buy == null || sell == null) {
    return { ...base, status: 'watch', sentence: "We couldn't load recent trades." };
  }
  const total = buy + sell;
  if (total <= 0) {
    return {
      ...base,
      status: 'watch',
      sentence: 'No trades in the last hour. This token is quiet.',
    };
  }
  const sellShare = sell / total;
  const ratio = buy > 0 ? sell / buy : Infinity;
  let sentence: string;
  if (sellShare > 0.5 && ratio >= 1.5) {
    sentence = Number.isFinite(ratio)
      ? `Sellers outnumber buyers ${Math.round(ratio)} to 1 in the last hour.`
      : 'Only sells in the last hour, no buys.';
  } else if (sellShare > 0.5) {
    sentence = `Sells are ${Math.round(sellShare * 100)}% of volume in the last hour.`;
  } else {
    sentence = `Buys are ${Math.round((1 - sellShare) * 100)}% of volume in the last hour.`;
  }
  if (sellShare > c.sellShareDanger) return { ...base, status: 'danger', sentence };
  if (sellShare > c.sellShareWatch) return { ...base, status: 'watch', sentence };
  return { ...base, status: 'pass', sentence };
}

function checkFlags(input: SafetyInput, c: SafetyConfig): SafetyCheck {
  const base = { id: 'coingeckoFlags' as const, label: 'CoinGecko flags' };
  if (input.isHoneypot === 'yes') {
    return {
      ...base,
      status: 'danger',
      sentence: 'CoinGecko flags this token as risky: you may not be able to sell it.',
    };
  }
  if (input.gtScore != null && input.gtScore < c.gtScoreWatch) {
    return {
      ...base,
      status: 'watch',
      sentence: `CoinGecko gives this token a low trust score (${Math.round(input.gtScore)}/100).`,
    };
  }
  if (input.gtScore == null && input.isHoneypot === 'unknown') {
    return {
      ...base,
      status: 'watch',
      sentence: 'CoinGecko has no risk score for this token yet.',
    };
  }
  const score = input.gtScore != null ? ` Trust score ${Math.round(input.gtScore)}/100.` : '';
  return { ...base, status: 'pass', sentence: `CoinGecko doesn't flag this token.${score}` };
}

export function verdictFor(checks: readonly SafetyCheck[]): Verdict {
  if (checks.some((c) => c.status === 'danger')) return 'risky';
  if (checks.some((c) => c.status === 'watch')) return 'careful';
  return 'looksOk';
}

export function buildSafetyReport(
  input: SafetyInput,
  config: SafetyConfig = SAFETY_CONFIG,
): SafetyReport {
  const checks = [
    checkLiquidity(input, config),
    checkPoolAge(input, config),
    checkMint(input),
    checkFreeze(input),
    checkTop10(input, config),
    checkSellPressure(input, config),
    checkFlags(input, config),
  ];
  const verdict = verdictFor(checks);
  const meta = {
    risky: { verdictLabel: 'Risky', verdictColor: 'red' },
    careful: { verdictLabel: 'Careful', verdictColor: 'amber' },
    looksOk: { verdictLabel: 'Looks OK', verdictColor: 'green' },
  } as const;
  return { verdict, ...meta[verdict], checks, disclaimer: DISCLAIMER };
}

/** Sum buy and sell USD volume for trades in the last `windowMs`. */
export function volumeSplit(
  trades: readonly { kind: 'buy' | 'sell'; volumeUsd: number; timestamp: number }[],
  nowMs: number,
  windowMs = 60 * 60_000,
): { buyVolumeUsd: number; sellVolumeUsd: number; tradeCount: number } {
  let buyVolumeUsd = 0;
  let sellVolumeUsd = 0;
  let tradeCount = 0;
  for (const t of trades) {
    if (t.timestamp < nowMs - windowMs || t.timestamp > nowMs) continue;
    tradeCount += 1;
    if (t.kind === 'buy') buyVolumeUsd += t.volumeUsd;
    else sellVolumeUsd += t.volumeUsd;
  }
  return { buyVolumeUsd, sellVolumeUsd, tradeCount };
}
