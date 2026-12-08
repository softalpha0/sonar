import { fromBaseUnits, SOL_DECIMALS } from './solana';

/** Swap sheet tuning, in one place. */
export const SWAP_CONFIG = {
  /** Slippage choices offered in the sheet, in basis points (0.5%, 1%, 3%). */
  slippageOptionsBps: [50, 100, 300],
  defaultSlippageBps: 100,
  /** Price impact (percent) at which the sheet warns, and at which it asks twice. */
  highImpactPct: 1,
  veryHighImpactPct: 5,
  /** SOL kept back for network fees and token account rent when buying with "Max". */
  solFeeReserve: 0.01,
} as const;

/** The fields of a Jupiter Swap API v1 quote that Sonar reads. The full object is sent back to /swap/tx. */
export interface JupiterQuote {
  inputMint: string;
  inAmount: string;
  outputMint: string;
  outAmount: string;
  /** Minimum received (ExactIn) after slippage. */
  otherAmountThreshold: string;
  swapMode: 'ExactIn' | 'ExactOut';
  slippageBps: number;
  /** A fraction as a string: "0.012" means 1.2%. */
  priceImpactPct: string;
  routePlan: { swapInfo: { ammKey: string; label?: string | null }; percent: number }[];
  swapUsdValue?: string | null;
}

export interface JupiterSwapTx {
  /** Base64 versioned transaction, ready for the wallet to sign. */
  swapTransaction: string;
  lastValidBlockHeight: number;
  simulationError?: unknown;
}

export type ImpactLevel = 'ok' | 'high' | 'veryHigh';

export interface QuoteSummary {
  inAmount: number;
  outAmount: number;
  minOutAmount: number;
  /** Percent, e.g. 1.2 */
  priceImpactPct: number;
  impactLevel: ImpactLevel;
  slippagePct: number;
  /** "Raydium" or "Orca → Meteora" */
  route: string;
  usdValue: number | null;
}

export function impactLevel(pct: number, config = SWAP_CONFIG): ImpactLevel {
  if (pct >= config.veryHighImpactPct) return 'veryHigh';
  if (pct >= config.highImpactPct) return 'high';
  return 'ok';
}

/** Turn a Jupiter quote into the numbers the swap sheet shows. */
export function summarizeQuote(
  quote: JupiterQuote,
  inDecimals: number,
  outDecimals: number,
): QuoteSummary {
  const impact = Math.abs(Number(quote.priceImpactPct) || 0) * 100;
  const labels: string[] = [];
  for (const step of quote.routePlan) {
    const label = step.swapInfo.label || 'Unknown pool';
    if (labels[labels.length - 1] !== label) labels.push(label);
  }
  const usd = quote.swapUsdValue != null ? Number(quote.swapUsdValue) : NaN;
  return {
    inAmount: Number(fromBaseUnits(quote.inAmount, inDecimals)),
    outAmount: Number(fromBaseUnits(quote.outAmount, outDecimals)),
    minOutAmount: Number(fromBaseUnits(quote.otherAmountThreshold, outDecimals)),
    priceImpactPct: impact,
    impactLevel: impactLevel(impact),
    slippagePct: quote.slippageBps / 100,
    route: labels.join(' → ') || 'Unknown route',
    usdValue: Number.isFinite(usd) ? usd : null,
  };
}

/** How much SOL "Max" may spend: the balance minus a fee reserve, never below zero. */
export function maxSpendableSol(lamports: bigint | number, config = SWAP_CONFIG): number {
  const sol = Number(fromBaseUnits(String(lamports), SOL_DECIMALS));
  return Math.max(0, Math.floor((sol - config.solFeeReserve) * 1e6) / 1e6);
}

export function solscanTxUrl(signature: string): string {
  return `https://solscan.io/tx/${signature}`;
}
