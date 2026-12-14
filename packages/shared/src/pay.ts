import { formatFiat } from './price';
import { isSolanaAddress, USDC_MINT, WSOL_MINT } from './solana';

/** AGENTS.md section 6.6 (stretch). */

/**
 * A local-currency price → USDC, always rounded UP to the cent so the merchant is never short.
 * `usdcPrice` is the price of 1 USDC in that currency (₦1,471, €0.92, $1.00).
 */
export function fiatToUsdc(amount: number, usdcPrice: number): number {
  if (!(amount > 0) || !(usdcPrice > 0)) throw new Error('amount and usdcPrice must be positive');
  const cents = (amount / usdcPrice) * 100;
  // Subtract a tiny epsilon so exact values like 2.00 don't round up to 2.01 from float noise.
  return Math.ceil(cents - 1e-9) / 100;
}

/** Naira → USDC (kept for the original brief's wording). */
export function ngnToUsdc(ngn: number, usdcNgn: number): number {
  return fiatToUsdc(ngn, usdcNgn);
}

export interface SolanaPayRequest {
  recipient: string;
  /** Decimal string in token units, e.g. "2.35". */
  amount?: string;
  splToken?: string;
  reference?: string[];
  label?: string;
  message?: string;
  memo?: string;
}

/** Build a Solana Pay transfer request URL. */
export function buildSolanaPayUrl(req: SolanaPayRequest): string {
  if (!isSolanaAddress(req.recipient)) throw new Error('recipient must be a Solana address');
  const params: string[] = [];
  if (req.amount != null) {
    if (!/^\d+(\.\d+)?$/.test(req.amount)) throw new Error('amount must be a decimal string');
    params.push(`amount=${req.amount}`);
  }
  if (req.splToken) params.push(`spl-token=${req.splToken}`);
  for (const r of req.reference ?? []) params.push(`reference=${r}`);
  if (req.label) params.push(`label=${encodeURIComponent(req.label)}`);
  if (req.message) params.push(`message=${encodeURIComponent(req.message)}`);
  if (req.memo) params.push(`memo=${encodeURIComponent(req.memo)}`);
  return `solana:${req.recipient}${params.length ? `?${params.join('&')}` : ''}`;
}

/** Parse a Solana Pay transfer request URL. Returns null for anything else. */
export function parseSolanaPayUrl(url: string): SolanaPayRequest | null {
  const trimmed = url.trim();
  if (!trimmed.toLowerCase().startsWith('solana:')) return null;
  const rest = trimmed.slice('solana:'.length);
  const [recipient = '', query = ''] = rest.split('?', 2);
  // Transaction requests (solana:https://...) are not supported.
  if (!isSolanaAddress(recipient)) return null;
  const out: SolanaPayRequest = { recipient };
  for (const part of query.split('&')) {
    if (!part) continue;
    const eq = part.indexOf('=');
    const key = eq === -1 ? part : part.slice(0, eq);
    let value: string;
    try {
      value = decodeURIComponent((eq === -1 ? '' : part.slice(eq + 1)).replace(/\+/g, ' '));
    } catch {
      return null;
    }
    switch (key) {
      case 'amount':
        if (!/^\d+(\.\d+)?$/.test(value)) return null;
        out.amount = value;
        break;
      case 'spl-token':
        if (!isSolanaAddress(value)) return null;
        out.splToken = value;
        break;
      case 'reference':
        out.reference = [...(out.reference ?? []), value];
        break;
      case 'label':
        out.label = value;
        break;
      case 'message':
        out.message = value;
        break;
      case 'memo':
        out.memo = value;
        break;
    }
  }
  return out;
}

/** The QR a merchant shows for a price in any supported currency, paid in USDC. */
export function buildFiatPayUrl(opts: {
  merchantWallet: string;
  amount: number;
  currency: string;
  usdcPrice: number;
  label?: string;
}): { url: string; usdcAmount: number } {
  const usdcAmount = fiatToUsdc(opts.amount, opts.usdcPrice);
  const url = buildSolanaPayUrl({
    recipient: opts.merchantWallet,
    amount: usdcAmount.toFixed(2),
    splToken: USDC_MINT,
    label: opts.label ?? 'Sonar Pay',
    message: formatFiat(opts.amount, opts.currency),
  });
  return { url, usdcAmount };
}

/** What a scanned payment request asks for, or why Sonar can't pay it. */
export type PayableRequest =
  | {
      ok: true;
      kind: 'usdc' | 'sol';
      recipient: string;
      amount: string;
      mint: string;
      decimals: number;
    }
  | { ok: false; reason: string };

/**
 * Sonar pays two kinds of Solana Pay transfer requests: USDC (from any token, through a Jupiter
 * ExactOut swap) and SOL (paid in SOL). Everything else gets a plain reason.
 */
export function payableRequest(req: SolanaPayRequest): PayableRequest {
  if (!req.amount || Number(req.amount) <= 0) {
    return {
      ok: false,
      reason: 'This payment code has no amount. Ask for a code with the price in it.',
    };
  }
  if (!req.splToken) {
    return {
      ok: true,
      kind: 'sol',
      recipient: req.recipient,
      amount: req.amount,
      mint: WSOL_MINT,
      decimals: 9,
    };
  }
  if (req.splToken === USDC_MINT) {
    return {
      ok: true,
      kind: 'usdc',
      recipient: req.recipient,
      amount: req.amount,
      mint: USDC_MINT,
      decimals: 6,
    };
  }
  return {
    ok: false,
    reason: 'Sonar can pay requests in USDC or SOL. This one asks for a different token.',
  };
}

/** The QR a merchant shows for a naira price, paid in USDC. */
export function buildNairaPayUrl(opts: {
  merchantWallet: string;
  ngn: number;
  usdcNgn: number;
  label?: string;
}): { url: string; usdcAmount: number } {
  const usdcAmount = ngnToUsdc(opts.ngn, opts.usdcNgn);
  const url = buildSolanaPayUrl({
    recipient: opts.merchantWallet,
    amount: usdcAmount.toFixed(2),
    splToken: USDC_MINT,
    label: opts.label ?? 'Sonar Pay',
    message: `₦${Math.round(opts.ngn).toLocaleString('en-US')}`,
  });
  return { url, usdcAmount };
}
