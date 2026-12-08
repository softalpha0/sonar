export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
export const WSOL_MINT = 'So11111111111111111111111111111111111111112';
export const USDC_DECIMALS = 6;
export const SOL_DECIMALS = 9;

const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/** Shape check only (base58, 32–44 chars). Does not prove the account exists. */
export function isSolanaAddress(value: string): boolean {
  return BASE58_RE.test(value);
}

/** Decimal string → integer base units as a string, without floating point drift. "1.5", 6 → "1500000" */
export function toBaseUnits(amount: string | number, decimals: number): string {
  const s = typeof amount === 'number' ? amount.toFixed(decimals) : amount.trim();
  if (!/^\d+(\.\d+)?$/.test(s)) throw new Error(`Not a positive decimal amount: ${s}`);
  const [whole = '0', frac = ''] = s.split('.');
  if (frac.length > decimals && /[1-9]/.test(frac.slice(decimals))) {
    throw new Error(`Amount ${s} has more than ${decimals} decimals`);
  }
  const units = (whole + frac.padEnd(decimals, '0').slice(0, decimals)).replace(/^0+(?=\d)/, '');
  return units;
}

/** Integer base units → decimal string. "1500000", 6 → "1.5" */
export function fromBaseUnits(units: string, decimals: number): string {
  if (!/^\d+$/.test(units)) throw new Error(`Not an integer amount: ${units}`);
  const padded = units.padStart(decimals + 1, '0');
  const whole = padded.slice(0, padded.length - decimals);
  const frac = padded.slice(padded.length - decimals).replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : whole;
}
