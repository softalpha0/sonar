import { describe, expect, it } from 'vitest';
import { buildNairaPayUrl, buildSolanaPayUrl, ngnToUsdc, parseSolanaPayUrl } from '../src/pay';
import { fromBaseUnits, isSolanaAddress, toBaseUnits, USDC_MINT } from '../src/solana';

const MERCHANT = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU';

describe('ngnToUsdc', () => {
  it('rounds up to the cent', () => {
    expect(ngnToUsdc(3500, 1480.5)).toBe(2.37); // 2.3640...
    expect(ngnToUsdc(2961, 1480.5)).toBe(2); // exactly 2.00, no float bump
    expect(ngnToUsdc(1, 1480.5)).toBe(0.01);
  });
  it('rejects bad input', () => {
    expect(() => ngnToUsdc(0, 1500)).toThrow();
  });
});

describe('Solana Pay URLs', () => {
  it('builds the naira-priced merchant QR', () => {
    const { url, usdcAmount } = buildNairaPayUrl({
      merchantWallet: MERCHANT,
      ngn: 3500,
      usdcNgn: 1480.5,
      label: 'Mama Put',
    });
    expect(usdcAmount).toBe(2.37);
    expect(url).toBe(
      `solana:${MERCHANT}?amount=2.37&spl-token=${USDC_MINT}&label=Mama%20Put&message=%E2%82%A63%2C500`,
    );
  });

  it('round-trips through the parser', () => {
    const url = buildSolanaPayUrl({
      recipient: MERCHANT,
      amount: '2.37',
      splToken: USDC_MINT,
      label: 'Mama Put',
      message: '₦3,500',
      reference: ['82ZJ7nbGpixjeDCmEhUcmwXYfvurzAgGdtSMuHnUgyny'],
    });
    expect(parseSolanaPayUrl(url)).toEqual({
      recipient: MERCHANT,
      amount: '2.37',
      splToken: USDC_MINT,
      label: 'Mama Put',
      message: '₦3,500',
      reference: ['82ZJ7nbGpixjeDCmEhUcmwXYfvurzAgGdtSMuHnUgyny'],
    });
  });

  it('rejects transaction requests and junk', () => {
    expect(parseSolanaPayUrl('solana:https://example.com/pay')).toBeNull();
    expect(parseSolanaPayUrl('bitcoin:abc')).toBeNull();
    expect(parseSolanaPayUrl(`solana:${MERCHANT}?amount=abc`)).toBeNull();
  });
});

describe('base units', () => {
  it('converts without float drift', () => {
    expect(toBaseUnits('2.37', 6)).toBe('2370000');
    expect(toBaseUnits(0.1, 9)).toBe('100000000');
    expect(toBaseUnits('0', 6)).toBe('0');
    expect(fromBaseUnits('2370000', 6)).toBe('2.37');
    expect(fromBaseUnits('5', 6)).toBe('0.000005');
    expect(() => toBaseUnits('1.0000001', 6)).toThrow();
  });
  it('checks address shape', () => {
    expect(isSolanaAddress(USDC_MINT)).toBe(true);
    expect(isSolanaAddress('0xdac17f958d2ee523a2206206994597c13d831ec7')).toBe(false);
  });
});
