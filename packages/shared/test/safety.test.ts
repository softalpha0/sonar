import { describe, expect, it } from 'vitest';
import {
  buildSafetyReport,
  parseAuthority,
  parseHoneypot,
  volumeSplit,
  type SafetyInput,
} from '../src/safety';
import { RISKY_TOKEN_INFO, SAFE_TOKEN_INFO } from './fixtures/token-info';

const NOW = Date.parse('2026-12-07T12:00:00Z');
const HOUR = 60 * 60_000;

function inputFrom(info: typeof SAFE_TOKEN_INFO, extra: Partial<SafetyInput>): SafetyInput {
  return {
    liquidityUsd: 1_250_000,
    poolCreatedAtMs: Date.parse('2025-11-03T20:41:29Z'),
    mintAuthority: parseAuthority(info.mint_authority),
    freezeAuthority: parseAuthority(info.freeze_authority),
    top10Pct: Number(info.holders.distribution_percentage.top_10),
    buyVolumeUsd: 41_000,
    sellVolumeUsd: 38_500,
    isHoneypot: parseHoneypot(info.is_honeypot),
    gtScore: info.gt_score,
    nowMs: NOW,
    ...extra,
  };
}

describe('parseAuthority / parseHoneypot', () => {
  it('reads CoinGecko strings', () => {
    expect(parseAuthority('no')).toBe('renounced');
    expect(parseAuthority('yes')).toBe('active');
    expect(parseAuthority('BxR7fixtureMintAuthorityAddress1111111111')).toBe('active');
    expect(parseAuthority(null)).toBe('unknown');
    expect(parseHoneypot('unknown')).toBe('unknown');
    expect(parseHoneypot('yes')).toBe('yes');
    expect(parseHoneypot(false)).toBe('no');
  });
});

describe('buildSafetyReport', () => {
  it('a well-established token with spread-out holders is "Careful" only for top-10 at 33%', () => {
    const r = buildSafetyReport(inputFrom(SAFE_TOKEN_INFO, {}));
    const byId = Object.fromEntries(r.checks.map((c) => [c.id, c]));
    expect(byId.liquidity!.status).toBe('pass');
    expect(byId.poolAge!.status).toBe('pass');
    expect(byId.mintAuthority!.sentence).toBe('Nobody can print more of this token.');
    expect(byId.top10Holders!).toMatchObject({
      status: 'watch',
      sentence: '10 wallets hold 33% of all tokens.',
    });
    expect(byId.coingeckoFlags!.status).toBe('pass');
    expect(r.verdict).toBe('careful');
    expect(r.verdictLabel).toBe('Careful');
    expect(r.disclaimer).toBe('This is data, not advice.');
    expect(r.checks).toHaveLength(7);
  });

  it('a fresh rug-shaped token is "Risky" with the sentences from the brief', () => {
    const r = buildSafetyReport(
      inputFrom(RISKY_TOKEN_INFO, {
        liquidityUsd: 6_200,
        poolCreatedAtMs: NOW - 3 * HOUR,
        buyVolumeUsd: 2_100,
        sellVolumeUsd: 4_300,
      }),
    );
    const sentences = Object.fromEntries(r.checks.map((c) => [c.id, c.sentence]));
    expect(sentences.liquidity).toBe('Only $6,200 in the pool. A $500 sell moves the price a lot.');
    expect(sentences.poolAge).toBe('This pool is 3 hours old.');
    expect(sentences.mintAuthority).toBe('The creator can still print more tokens.');
    expect(sentences.freezeAuthority).toBe('The creator can freeze your tokens.');
    expect(sentences.top10Holders).toBe('10 wallets hold 71% of all tokens.');
    expect(sentences.sellPressure).toBe('Sellers outnumber buyers 2 to 1 in the last hour.');
    expect(r.checks.find((c) => c.id === 'sellPressure')!.status).toBe('danger');
    expect(r.checks.find((c) => c.id === 'coingeckoFlags')!.status).toBe('watch');
    expect(r).toMatchObject({ verdict: 'risky', verdictLabel: 'Risky', verdictColor: 'red' });
  });

  it('all green gives "Looks OK"', () => {
    const r = buildSafetyReport(inputFrom(SAFE_TOKEN_INFO, { top10Pct: 18 }));
    expect(r).toMatchObject({
      verdict: 'looksOk',
      verdictLabel: 'Looks OK',
      verdictColor: 'green',
    });
  });

  it('a honeypot flag is a Danger', () => {
    const r = buildSafetyReport(inputFrom(SAFE_TOKEN_INFO, { isHoneypot: 'yes' }));
    expect(r.verdict).toBe('risky');
    expect(r.checks.find((c) => c.id === 'coingeckoFlags')!.sentence).toMatch(/risky/);
  });

  it('missing data never crashes and becomes Watch', () => {
    const r = buildSafetyReport({
      liquidityUsd: null,
      poolCreatedAtMs: null,
      mintAuthority: 'unknown',
      freezeAuthority: 'unknown',
      top10Pct: null,
      buyVolumeUsd: null,
      sellVolumeUsd: null,
      isHoneypot: 'unknown',
      gtScore: null,
      nowMs: NOW,
    });
    expect(r.checks.every((c) => c.status === 'watch')).toBe(true);
    expect(r.verdict).toBe('careful');
  });

  it('a quiet hour is a Watch, not a crash', () => {
    const r = buildSafetyReport(inputFrom(SAFE_TOKEN_INFO, { buyVolumeUsd: 0, sellVolumeUsd: 0 }));
    expect(r.checks.find((c) => c.id === 'sellPressure')!.sentence).toBe(
      'No trades in the last hour. This token is quiet.',
    );
  });
});

describe('volumeSplit', () => {
  it('sums last-hour buys and sells', () => {
    const trades = [
      { kind: 'buy' as const, volumeUsd: 100, timestamp: NOW - 10 * 60_000 },
      { kind: 'sell' as const, volumeUsd: 300, timestamp: NOW - 50 * 60_000 },
      { kind: 'sell' as const, volumeUsd: 999, timestamp: NOW - 2 * HOUR },
    ];
    expect(volumeSplit(trades, NOW)).toEqual({
      buyVolumeUsd: 100,
      sellVolumeUsd: 300,
      tradeCount: 2,
    });
  });
});
