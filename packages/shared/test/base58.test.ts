import { describe, expect, it } from 'vitest';
import { base58Decode, base58Encode, USDC_MINT, WSOL_MINT } from '../src/solana';

const ascii = (s: string) => Uint8Array.from(s, (ch) => ch.charCodeAt(0));

describe('base58', () => {
  it('decodes Solana addresses to 32 bytes and back', () => {
    for (const addr of [USDC_MINT, WSOL_MINT, '11111111111111111111111111111111']) {
      const bytes = base58Decode(addr);
      expect(bytes).toHaveLength(32);
      expect(base58Encode(bytes)).toBe(addr);
    }
  });

  it('matches known vectors', () => {
    expect(base58Encode(ascii('hello world'))).toBe('StV1DL6CwTryKyV');
    expect(base58Decode('StV1DL6CwTryKyV')).toEqual(ascii('hello world'));
    expect(base58Encode(Uint8Array.from([0, 0, 1]))).toBe('112');
    expect(base58Decode('112')).toEqual(Uint8Array.from([0, 0, 1]));
    expect(base58Encode(new Uint8Array())).toBe('');
  });

  it('round-trips random bytes', () => {
    for (let n = 0; n < 50; n++) {
      const bytes = Uint8Array.from({ length: 64 }, (_, i) => (i * 37 + n * 11) % 256);
      expect(base58Decode(base58Encode(bytes))).toEqual(bytes);
    }
  });

  it('rejects invalid characters', () => {
    expect(() => base58Decode('0OIl')).toThrow();
  });
});
