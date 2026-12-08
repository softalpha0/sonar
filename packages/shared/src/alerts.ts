import { formatUsd } from './format';

/** AGENTS.md section 6.5 */
export const ALERT_TYPES = [
  'priceAbove',
  'priceBelow',
  'liquidityBelow',
  'top10HoldersAbove',
] as const;
export type AlertType = (typeof ALERT_TYPES)[number];

export const ALERT_DEBOUNCE_MS = 30 * 60_000;

export interface ThresholdAlert {
  id: string;
  /** Wallet address of the signed-in user who owns the alert. */
  wallet: string;
  mint: string;
  /** Token symbol for the push text, if known. */
  symbol?: string;
  type: AlertType;
  /** USD for price/liquidity, percent (0..100) for top10HoldersAbove. */
  value: number;
  createdAt: number;
  lastFiredAt?: number | null;
}

export interface AlertSnapshot {
  priceUsd: number | null;
  liquidityUsd: number | null;
  top10Pct: number | null;
}

export interface AlertResult {
  /** The condition is true right now. */
  crossed: boolean;
  /** Crossed and not inside the debounce window: send a push. */
  shouldNotify: boolean;
  /** Push body, set when crossed. */
  message: string | null;
}

export function isAlertType(value: unknown): value is AlertType {
  return typeof value === 'string' && (ALERT_TYPES as readonly string[]).includes(value);
}

/** Returns an error message, or null if the alert input is valid. */
export function validateAlertInput(input: {
  mint?: unknown;
  type?: unknown;
  value?: unknown;
}): string | null {
  if (typeof input.mint !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(input.mint)) {
    return 'mint must be a Solana address';
  }
  if (!isAlertType(input.type)) return `type must be one of ${ALERT_TYPES.join(', ')}`;
  if (typeof input.value !== 'number' || !Number.isFinite(input.value) || input.value <= 0) {
    return 'value must be a positive number';
  }
  if (input.type === 'top10HoldersAbove' && input.value > 100) {
    return 'top10HoldersAbove value is a percent between 0 and 100';
  }
  return null;
}

function priceText(n: number): string {
  return n >= 1 ? formatUsd(n) : `$${Number(n.toPrecision(3))}`;
}

export function evaluateAlert(
  alert: ThresholdAlert,
  snap: AlertSnapshot,
  nowMs: number,
  debounceMs = ALERT_DEBOUNCE_MS,
): AlertResult {
  const name = alert.symbol ?? `${alert.mint.slice(0, 4)}…${alert.mint.slice(-4)}`;
  let crossed = false;
  let message: string | null = null;
  switch (alert.type) {
    case 'priceAbove':
      if (snap.priceUsd != null && snap.priceUsd > alert.value) {
        crossed = true;
        message = `${name} is above ${priceText(alert.value)}: now ${priceText(snap.priceUsd)}.`;
      }
      break;
    case 'priceBelow':
      if (snap.priceUsd != null && snap.priceUsd < alert.value) {
        crossed = true;
        message = `${name} is below ${priceText(alert.value)}: now ${priceText(snap.priceUsd)}.`;
      }
      break;
    case 'liquidityBelow':
      if (snap.liquidityUsd != null && snap.liquidityUsd < alert.value) {
        crossed = true;
        message = `${name} liquidity fell below ${formatUsd(alert.value)}: now ${formatUsd(snap.liquidityUsd)}.`;
      }
      break;
    case 'top10HoldersAbove':
      if (snap.top10Pct != null && snap.top10Pct > alert.value) {
        crossed = true;
        message = `10 wallets now hold ${Math.round(snap.top10Pct)}% of ${name} (your limit: ${alert.value}%).`;
      }
      break;
  }
  const debounced = alert.lastFiredAt != null && nowMs - alert.lastFiredAt < debounceMs;
  return { crossed, shouldNotify: crossed && !debounced, message };
}
