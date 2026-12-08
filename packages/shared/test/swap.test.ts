import { describe, expect, it } from 'vitest';
import {
  impactLevel,
  maxSpendableSol,
  solscanTxUrl,
  summarizeQuote,
  type JupiterQuote,
} from '../src/swap';

// Trimmed from a real 0.01 SOL → $WIF quote through the proxy, 8 Dec 2026.
const QUOTE: JupiterQuote = {
  inputMint: 'So11111111111111111111111111111111111111112',
  inAmount: '10000000',
  outputMint: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',
  outAmount: '4998626',
  otherAmountThreshold: '4948640',
  swapMode: 'ExactIn',
  slippageBps: 100,
  priceImpactPct: '0',
  routePlan: [
    {
      swapInfo: { ammKey: 'EP2ib6dYdEeqD8MfE2ezHCxX3kP3K2eLKkirfPm5eyMx', label: 'Raydium' },
      percent: 100,
    },
  ],
  swapUsdValue: '0.606296933531299',
};

describe('summarizeQuote', () => {
  it('converts base units with each side’s decimals', () => {
    const s = summarizeQuote(QUOTE, 9, 6);
    expect(s.inAmount).toBe(0.01);
    expect(s.outAmount).toBe(4.998626);
    expect(s.minOutAmount).toBe(4.94864);
    expect(s.slippagePct).toBe(1);
    expect(s.route).toBe('Raydium');
    expect(s.usdValue).toBeCloseTo(0.6063, 4);
    expect(s.impactLevel).toBe('ok');
  });

  it('reads priceImpactPct as a fraction', () => {
    const s = summarizeQuote({ ...QUOTE, priceImpactPct: '0.0123' }, 9, 6);
    expect(s.priceImpactPct).toBeCloseTo(1.23, 6);
    expect(s.impactLevel).toBe('high');
  });

  it('joins multi-hop routes and collapses repeats', () => {
    const step = (label: string | null) => ({ swapInfo: { ammKey: 'x', label }, percent: 100 });
    const s = summarizeQuote(
      { ...QUOTE, routePlan: [step('Orca'), step('Orca'), step('Meteora'), step(null)] },
      9,
      6,
    );
    expect(s.route).toBe('Orca → Meteora → Unknown pool');
  });

  it('copes with a missing USD value', () => {
    expect(summarizeQuote({ ...QUOTE, swapUsdValue: null }, 9, 6).usdValue).toBeNull();
  });
});

describe('impactLevel', () => {
  it('has three bands', () => {
    expect(impactLevel(0.4)).toBe('ok');
    expect(impactLevel(1)).toBe('high');
    expect(impactLevel(5)).toBe('veryHigh');
  });
});

describe('maxSpendableSol', () => {
  it('keeps a fee reserve', () => {
    expect(maxSpendableSol(1_000_000_000n)).toBe(0.99);
  });
  it('never goes negative', () => {
    expect(maxSpendableSol(5_000_000)).toBe(0);
  });
});

it('links a signature to Solscan', () => {
  expect(solscanTxUrl('abc')).toBe('https://solscan.io/tx/abc');
});
