import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cache } from '../src/cache';
import { app } from '../src/index';
import { resetRateLimits } from '../src/ratelimit';
import * as fx from './fixtures/coingecko';
import { MemoryKV, mockFetch, TEST_KEY } from './helpers';

const env = () => ({ COINGECKO_API_KEY: TEST_KEY, ALERTS: new MemoryKV() });

async function get(path: string, e: object = env()) {
  const res = await app.request(path, {}, e);
  return { status: res.status, body: (await res.json()) as Record<string, any>, text: '' };
}

beforeEach(() => {
  cache.clear();
  resetRateLimits();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(fx.NOW);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('GET /health', () => {
  it('reports config without revealing the key', async () => {
    mockFetch();
    const res = await app.request('/health', {}, env());
    const text = await res.text();
    expect(res.status).toBe(200);
    expect(JSON.parse(text)).toMatchObject({ ok: true, coingeckoKey: true, alertsKv: true });
    expect(text).not.toContain(TEST_KEY);
  });
});

describe('GET /token/:mint', () => {
  it('combines price, info and main pool, sending the key only as a header', async () => {
    const { calls } = mockFetch();
    const { status, body } = await get(`/token/${fx.MINT}`);
    expect(status).toBe(200);
    expect(body).toMatchObject({
      source: 'coingecko',
      mint: fx.MINT,
      name: 'dogwifhat',
      symbol: '$WIF',
      priceUsd: 0.91204,
      priceChange24hPct: -3.412,
      safety: {
        mintAuthority: 'renounced',
        freezeAuthority: 'renounced',
        isHoneypot: 'no',
        gtScore: 87.15,
        top10Pct: 28.6612,
        holdersCount: 221904,
      },
    });
    // Highest reserve wins.
    expect(body.mainPool).toMatchObject({
      address: fx.MAIN_POOL,
      reserveUsd: 6838796.5521,
      dex: 'raydium',
      priceUsd: 0.9118,
    });
    expect(typeof body.asOf).toBe('string');
    expect(calls).toHaveLength(3);
    for (const c of calls) {
      expect(c.url.origin).toBe('https://pro-api.coingecko.com');
      expect(c.url.toString()).not.toContain(TEST_KEY);
      expect((c.init?.headers as Record<string, string>)['x-cg-pro-api-key']).toBe(TEST_KEY);
    }
    expect(JSON.stringify(body)).not.toContain(TEST_KEY);
  });

  it('caches for 30 s', async () => {
    const { calls } = mockFetch();
    await get(`/token/${fx.MINT}`);
    await get(`/token/${fx.MINT}`);
    expect(calls).toHaveLength(3);
  });

  it('returns 404 for an unknown token and 400 for a bad address', async () => {
    mockFetch((url) =>
      url.pathname.includes('/tokens/') || url.pathname.includes('token_price')
        ? new Response('{}', { status: 404 })
        : undefined,
    );
    expect((await get(`/token/${fx.SOL}`)).status).toBe(404);
    expect((await get('/token/not-a-mint')).status).toBe(400);
  });

  it('returns 503 when the key is not configured', async () => {
    mockFetch();
    const { status, body } = await get(`/token/${fx.MINT}`, {});
    expect(status).toBe(503);
    expect(body.error).toBe('not_configured');
  });

  it('maps a CoinGecko 429 to 429', async () => {
    mockFetch(() => new Response('{}', { status: 429 }));
    expect((await get(`/token/${fx.MINT}`)).status).toBe(429);
  });
});

describe('GET /token/:mint/holders', () => {
  it('sums the top holders', async () => {
    const { calls } = mockFetch();
    const { body } = await get(`/token/${fx.MINT}/holders`);
    expect(body.top10Pct).toBe(15.76);
    expect(body.holders[0]).toEqual({
      rank: 1,
      address: 'u6PJ8DtQuPFnfmwHbGFULQ4u4EgjDiyYKjVEsynXq2w',
      label: 'Raydium',
      pct: 11.0041,
    });
    expect(calls[0]!.url.searchParams.get('holders')).toBe('10');
  });
});

describe('GET /token/:mint/report', () => {
  it('builds the safety report from info, pools and last-hour trades', async () => {
    const { calls } = mockFetch();
    const { status, body } = await get(`/token/${fx.MINT}/report`);
    expect(status).toBe(200);
    expect(body.lastHour).toEqual({ buyVolumeUsd: 3666.25, sellVolumeUsd: 2016.5, tradeCount: 5 });
    expect(body.report.verdict).toBe('looksOk');
    expect(body.report.checks).toHaveLength(7);
    expect(body.report.disclaimer).toBe('This is data, not advice.');
    const tradesCall = calls.find((c) => c.url.pathname.endsWith('/trades'))!;
    expect(tradesCall.url.pathname).toContain(fx.MAIN_POOL);
    expect(tradesCall.url.searchParams.get('token')).toBe(fx.MINT);
  });
});

describe('GET /pool/:address/trades', () => {
  it('returns normalised trades oldest → newest, filtered by after', async () => {
    const { calls } = mockFetch();
    const after = fx.NOW - 30_000;
    const { body } = await get(`/pool/${fx.MAIN_POOL}/trades?after=${after}&token=${fx.MINT}`);
    expect(body.trades.map((t: { volumeUsd: number }) => t.volumeUsd)).toEqual([
      57.33, 1204.1, 218.92,
    ]);
    expect(body.trades[2]).toMatchObject({
      kind: 'buy',
      timestamp: fx.NOW - 4_000,
      priceUsd: 0.9122,
    });
    expect(body.trades[1]).toMatchObject({ kind: 'sell', priceUsd: 0.9121 });
    expect(calls[0]!.url.searchParams.get('token')).toBe(fx.MINT);
  });

  it('rejects a bad after value', async () => {
    mockFetch();
    expect((await get(`/pool/${fx.MAIN_POOL}/trades?after=yesterday`)).status).toBe(400);
  });
});

describe('GET /pool/:address/liquidity and /ohlcv', () => {
  it('returns reserve_in_usd', async () => {
    mockFetch();
    const { body } = await get(`/pool/${fx.MAIN_POOL}/liquidity`);
    expect(body).toMatchObject({ reserveUsd: 6838796.5521, baseTokenPriceUsd: 0.9118 });
  });

  it('returns sorted candles', async () => {
    const { calls } = mockFetch();
    const { body } = await get(`/pool/${fx.MAIN_POOL}/ohlcv`);
    expect(body.timeframe).toBe('minute');
    expect(body.candles[0][0]).toBeLessThan(body.candles[1][0]);
    expect(calls[0]!.url.searchParams.get('limit')).toBe('60');
    expect((await get(`/pool/${fx.MAIN_POOL}/ohlcv?timeframe=hour`)).status).toBe(400);
  });
});

describe('GET /hot', () => {
  it('asks megafilter for trending Solana pools without honeypots', async () => {
    const { calls } = mockFetch();
    const { body } = await get('/hot');
    const q = calls[0]!.url.searchParams;
    expect(q.get('networks')).toBe('solana');
    expect(q.get('checks')).toBe('no_honeypot');
    expect(q.get('sort')).toBe('h1_trending');
    expect(body.pools[0]).toEqual({
      address: fx.MAIN_POOL,
      name: '$WIF / SOL',
      mint: fx.MINT,
      reserveUsd: 6838796.5521,
      priceUsd: 0.9118,
      priceChangeH1Pct: 2.91,
      volumeH1Usd: 1203877.4,
    });
  });
});

describe('GET /fx', () => {
  it('returns SOL/NGN today and on a past date (DD-MM-YYYY in, YYYY-MM-DD upstream)', async () => {
    const { calls } = mockFetch();
    const { status, body } = await get('/fx/sol-ngn?date=08-12-2025');
    expect(status).toBe(200);
    expect(body).toMatchObject({
      source: 'coingecko',
      today: { ngn: 268410.55, usd: 182.41 },
      date: '2025-12-08',
      onDate: { ngn: 351920.12, usd: 228.7 },
    });
    const hist = calls.find((c) => c.url.pathname.endsWith('/history'))!;
    expect(hist.url.searchParams.get('date')).toBe('2025-12-08');
  });

  it('works without a date and rejects bad dates', async () => {
    mockFetch();
    expect((await get('/fx/sol-ngn')).body.onDate).toBeNull();
    expect((await get('/fx/sol-ngn?date=31-02-2025')).status).toBe(400);
    expect((await get('/fx/sol-ngn?date=01-01-2099')).status).toBe(400);
  });

  it('returns USDC/NGN', async () => {
    mockFetch();
    expect((await get('/fx/usdc-ngn')).body.ngn).toBe(1471.3);
  });
});

describe('routing and limits', () => {
  it('has no generic pass-through', async () => {
    const { calls } = mockFetch();
    expect((await get('/coins/markets')).status).toBe(404);
    expect((await get('/onchain/networks/solana/pools')).status).toBe(404);
    expect(calls).toHaveLength(0);
  });

  it('rate limits per IP', async () => {
    mockFetch();
    const e = { ...env(), RATE_LIMIT_PER_MIN: '2' };
    const hit = () => app.request('/health', { headers: { 'cf-connecting-ip': '1.2.3.4' } }, e);
    expect((await hit()).status).toBe(200);
    expect((await hit()).status).toBe(200);
    expect((await hit()).status).toBe(429);
  });
});
