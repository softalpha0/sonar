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

const B58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const B58_MAP: Record<string, number> = Object.fromEntries(
  [...B58_ALPHABET].map((ch, i) => [ch, i]),
);

/** Base58 (Bitcoin alphabet, as used by Solana) → bytes. Throws on invalid characters. */
export function base58Decode(input: string): Uint8Array {
  const bytes: number[] = [0];
  for (const ch of input) {
    const value = B58_MAP[ch];
    if (value === undefined) throw new Error(`Invalid base58 character: ${ch}`);
    let carry = value;
    for (let i = 0; i < bytes.length; i++) {
      carry += bytes[i]! * 58;
      bytes[i] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  let leadingZeros = 0;
  while (leadingZeros < input.length && input[leadingZeros] === '1') leadingZeros++;
  const body = bytes.reverse();
  // Strip the single placeholder zero if the input had no value bits.
  while (body.length > 0 && body[0] === 0) body.shift();
  return Uint8Array.from([...new Array<number>(leadingZeros).fill(0), ...body]);
}

/** Bytes → base58. */
export function base58Encode(bytes: Uint8Array): string {
  const digits: number[] = [];
  for (const byte of bytes) {
    let carry = byte;
    for (let i = 0; i < digits.length; i++) {
      carry += digits[i]! << 8;
      digits[i] = carry % 58;
      carry = (carry / 58) | 0;
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = (carry / 58) | 0;
    }
  }
  let out = '';
  for (let i = 0; i < bytes.length && bytes[i] === 0; i++) out += '1';
  for (let i = digits.length - 1; i >= 0; i--) out += B58_ALPHABET[digits[i]!];
  return out;
}
