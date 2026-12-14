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
    expect(body.decimals).toBe(6);
    expect(body.report.checks).toHaveLength(7);
    expect(body.report.disclaimer).toBe('This is data, not advice.');
    const tradesCall = calls.find((c) => c.url.pathname.endsWith('/trades'))!;
    expect(tradesCall.url.pathname).toContain(fx.MAIN_POOL);
    expect(tradesCall.url.searchParams.get('token')).toBe(fx.MINT);
  });
});

describe('GET /token/:mint/page', () => {
  it('combines market data, 24 h change, socials, the safety verdict and the main pool', async () => {
    const { calls } = mockFetch();
    const { status, body } = await get(`/token/${fx.MINT}/page`);
    expect(status).toBe(200);
    expect(body).toMatchObject({
      source: 'coingecko',
      mint: fx.MINT,
      name: 'dogwifhat',
      symbol: '$WIF',
      priceUsd: 0.9121,
      priceChange24hPct: -3.412,
      marketCapUsd: 910870000.5,
      fdvUsd: 911033456.12,
      volume24hUsd: 48211907.33,
      liquidityUsd: 7421337.91,
      holdersCount: 221904,
      links: {
        websites: ['https://dogwifcoin.org/'],
        twitter: 'https://x.com/dogwifcoin',
        telegram: null,
        discord: null,
      },
      rwa: null,
    });
    expect(body.mainPool.address).toBe(fx.MAIN_POOL);
    expect(body.report.verdict).toBe('looksOk');
    expect(calls.some((c) => c.url.pathname.endsWith(`/tokens/${fx.MINT}`))).toBe(true);
  });

  it('rejects a bad address', async () => {
    mockFetch();
    expect((await get('/token/not-a-mint/page')).status).toBe(400);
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
    expect(calls[0]!.url.searchParams.get('include_empty_intervals')).toBeNull();
    expect((await get(`/pool/${fx.MAIN_POOL}/ohlcv?timeframe=hour`)).status).toBe(400);
  });

  it('maps chart ranges to documented timeframes and aggregates', async () => {
    const { calls } = mockFetch();
    const cases = [
      ['1h', 'minute', '1', '60'],
      ['24h', 'minute', '15', '96'],
      ['7d', 'hour', '1', '168'],
    ] as const;
    for (const [range, timeframe, aggregate, limit] of cases) {
      cache.clear();
      const { status, body } = await get(
        `/pool/${fx.MAIN_POOL}/ohlcv?range=${range}&token=${fx.MINT}`,
      );
      expect(status).toBe(200);
      expect(body).toMatchObject({ range, timeframe });
      const call = calls.at(-1)!;
      expect(call.url.pathname.endsWith(`/ohlcv/${timeframe}`)).toBe(true);
      expect(call.url.searchParams.get('aggregate')).toBe(aggregate);
      expect(call.url.searchParams.get('limit')).toBe(limit);
      expect(call.url.searchParams.get('include_empty_intervals')).toBe('true');
    }
    expect((await get(`/pool/${fx.MAIN_POOL}/ohlcv?range=30d`)).status).toBe(400);
  });
});

describe('GET /hot', () => {
  it('asks megafilter for trending Solana pools without honeypots', async () => {
    const { calls } = mockFetch();
    const { body } = await get('/hot');
    const q = calls[0]!.url.searchParams;
    expect(q.get('networks')).toBe('solana');
    expect(q.get('checks')).toBe('no_honeypot');
    expect(q.get('include_unknown_honeypot_tokens')).toBe('true');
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

describe('GET /hot filtering', () => {
  const pool = (address: string, mint: string, reserve: number, volH1: number) => ({
    id: `solana_${address}`,
    type: 'pool',
    attributes: {
      address,
      name: `${mint} / SOL`,
      reserve_in_usd: String(reserve),
      base_token_price_usd: '1',
      price_change_percentage: { h1: '1' },
      volume_usd: { h1: String(volH1) },
    },
    relationships: { base_token: { data: { id: `solana_${mint}`, type: 'token' } } },
  });
  const megafilterPages = (pages: Record<string, unknown[]>) => (url: URL) =>
    url.pathname.endsWith('/onchain/pools/megafilter')
      ? new Response(JSON.stringify({ data: pages[url.searchParams.get('page')!] ?? [] }))
      : undefined;

  it('sends server-side reserve and volume minimums', async () => {
    const { calls } = mockFetch();
    await get('/hot');
    const q = calls[0]!.url.searchParams;
    expect(q.get('reserve_in_usd_min')).toBe('50000');
    expect(q.get('h24_volume_usd_min')).toBe('5000');
  });

  it('keeps the deepest pool per token and drops dead pools', async () => {
    const page1 = [
      pool('P1', 'STONK', 80_000, 9_000),
      pool('P2', 'STONK', 400_000, 20_000), // same token, deeper: wins
      pool('P3', 'THIN', 20_000, 50_000), // reserve too low
      pool('P4', 'QUIET', 900_000, 1_000), // 1h volume too low
      pool('P5', 'GOOD', 60_000, 6_000),
      ...Array.from({ length: 9 }, (_, i) => pool(`F${i}`, `FILL${i}`, 100_000, 10_000)),
    ];
    const { calls } = mockFetch(megafilterPages({ '1': page1 }));
    const { body } = await get('/hot');
    const pools = body.pools as { address: string; mint: string }[];
    expect(pools).toHaveLength(10);
    // STONK keeps its first trending position but uses the deeper pool.
    expect(pools[0]).toMatchObject({ address: 'P2', mint: 'STONK' });
    expect(pools.filter((p) => p.mint === 'STONK')).toHaveLength(1);
    expect(pools.map((p) => p.mint)).not.toContain('THIN');
    expect(pools.map((p) => p.mint)).not.toContain('QUIET');
    expect(pools[1]!.mint).toBe('GOOD');
    // 10 survivors on page 1, so page 2 is never fetched.
    expect(calls).toHaveLength(1);
  });

  it('fetches page 2 when fewer than 10 pools survive page 1', async () => {
    const { calls } = mockFetch(
      megafilterPages({
        '1': [pool('A', 'AAA', 100_000, 10_000), pool('B', 'BBB', 10, 10)],
        '2': [pool('C', 'CCC', 100_000, 10_000), pool('A2', 'AAA', 50_000, 5_000)],
      }),
    );
    const { body } = await get('/hot');
    expect(calls.map((c) => c.url.searchParams.get('page'))).toEqual(['1', '2']);
    expect((body.pools as { address: string }[]).map((p) => p.address)).toEqual(['A', 'C']);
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

  it('returns SOL in any supported currency, today and on a past date', async () => {
    const { calls } = mockFetch();
    const { status, body } = await get('/fx/sol?vs=EUR&date=2025-12-08');
    expect(status).toBe(200);
    expect(body).toMatchObject({
      source: 'coingecko',
      currency: 'eur',
      today: { price: 156.2, usd: 182.41 },
      date: '2025-12-08',
      onDate: { price: 196.4, usd: 228.7 },
    });
    const simple = calls.find((c) => c.url.pathname.endsWith('/simple/price'))!;
    expect(simple.url.searchParams.get('vs_currencies')).toBe('eur,usd');
    expect((await get('/fx/sol')).body).toMatchObject({
      currency: 'usd',
      today: { price: 182.41 },
    });
  });

  it('refuses currencies outside the allow-list', async () => {
    const { calls } = mockFetch();
    expect((await get('/fx/sol?vs=kes')).status).toBe(400);
    expect((await get('/fx/sol?vs=btc')).status).toBe(400);
    expect(calls).toHaveLength(0);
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
