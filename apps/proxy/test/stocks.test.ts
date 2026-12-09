import type { ReportResponse, StocksResponse } from '@sonar/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cache } from '../src/cache';
import type { Env } from '../src/env';
import { app } from '../src/index';
import { resetRateLimits } from '../src/ratelimit';
import { buildStockIndex } from '../src/stocks';
import * as fx from './fixtures/coingecko';
import { json, MemoryKV, mockFetch, TEST_KEY } from './helpers';

// Shapes follow docs.coingecko.com/reference/rwas-markets and /reference/rwas-id (checked live 9 Dec 2026).
const TSLAX = 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB';
const TSLA_ONDO = 'KeGv7bsfR4MheC1CkmnAVceoApjrkvBhHYjWb67ondo';
const NVDAX = 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh';
const markets = [
  {
    id: 'nvidia',
    symbol: 'nvda',
    name: 'Nvidia',
    image: 'n.png',
    tokenized_market_data: { current_price: 129.2, price_change_percentage_24h: -3.3 },
  },
  {
    id: 'tesla',
    symbol: 'tsla',
    name: 'Tesla',
    image: 't.png',
    tokenized_market_data: { current_price: 357.3, price_change_percentage_24h: -1.1 },
  },
  { id: 'only-on-base', symbol: 'obs', name: 'Only On Base', tokenized_market_data: null },
];
const details: Record<string, unknown> = {
  nvidia: {
    id: 'nvidia',
    tokens: [
      {
        symbol: 'nvdab',
        name: 'Nvidia (bStocks)',
        platforms: { 'binance-smart-chain': '0xabc' },
        issuer_details: { id: 'bstocks-ecosystem', name: 'BTech' },
      },
      {
        symbol: 'nvdax',
        name: 'NVIDIA xStock',
        platforms: { solana: NVDAX },
        issuer_details: { id: 'xstocks-ecosystem', name: 'xStocks' },
      },
    ],
  },
  tesla: {
    id: 'tesla',
    tokens: [
      {
        symbol: 'tslaon',
        name: 'Tesla (Ondo Tokenized Stock)',
        platforms: { solana: TSLA_ONDO },
        issuer_details: { id: 'ondo-tokenized-assets', name: 'Ondo Finance' },
      },
      {
        symbol: 'tslax',
        name: 'Tesla xStock',
        platforms: { solana: TSLAX, ethereum: '0xdef' },
        issuer_details: { id: 'xstocks-ecosystem', name: 'xStocks' },
      },
    ],
  },
  'only-on-base': { id: 'only-on-base', tokens: [{ symbol: 'obsc', platforms: { base: '0x1' } }] },
};

function mockRwa() {
  return mockFetch((url) => {
    const p = url.pathname.replace('/api/v3', '');
    if (p === '/rwas/markets') {
      expect(url.searchParams.get('asset_type')).toBe('stock');
      return json(markets);
    }
    const m = /^\/rwas\/([^/]+)$/.exec(p);
    if (m) {
      expect(url.searchParams.get('tokens')).toBe('true');
      return json(details[m[1]!]);
    }
    return undefined;
  });
}

let kv: MemoryKV;
const env = () => ({ COINGECKO_API_KEY: TEST_KEY, ALERTS: kv }) as unknown as Env;

beforeEach(() => {
  kv = new MemoryKV();
  cache.clear();
  resetRateLimits();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(fx.NOW);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('buildStockIndex', () => {
  it('keeps stocks with a Solana token, prefers xStocks, and indexes every Solana mint', () => {
    const index = buildStockIndex(
      markets,
      markets.map((m) => details[m.id] as never),
    );
    expect(index.stocks.map((s) => [s.ticker, s.symbol, s.issuer?.name])).toEqual([
      ['NVDA', 'NVDAX', 'xStocks'],
      ['TSLA', 'TSLAX', 'xStocks'],
    ]);
    expect(index.stocks[1]).toMatchObject({
      stockName: 'Tesla',
      mint: TSLAX,
      priceUsd: 357.3,
      change24hPct: -1.1,
    });
    expect(Object.keys(index.byMint).sort()).toEqual([NVDAX, TSLA_ONDO, TSLAX].sort());
    expect(index.byMint[TSLA_ONDO]?.issuer?.name).toBe('Ondo Finance');
  });

  it('copes with a stock whose details failed to load', () => {
    expect(buildStockIndex(markets, [null, null, null]).stocks).toEqual([]);
  });
});

describe('GET /stocks', () => {
  it('lists Solana stock tokens and stores the index in KV', async () => {
    const { fn } = mockRwa();
    const res = await app.request('/stocks', {}, env());
    expect(res.status).toBe(200);
    const body = (await res.json()) as StocksResponse;
    expect(body.source).toBe('coingecko');
    expect(body.stocks.map((s) => s.symbol)).toEqual(['NVDAX', 'TSLAX']);
    const calls = fn.mock.calls.length;
    cache.clear(); // a different Worker instance: the KV copy is used, no new CoinGecko calls
    await app.request('/stocks', {}, env());
    expect(fn.mock.calls.length).toBe(calls);
  });
});

describe('report issuer info', () => {
  it('adds the stock and issuer for a tokenized stock, null for anything else', async () => {
    mockRwa();
    const res = await app.request(`/token/${TSLA_ONDO}/report`, {}, env());
    const body = (await res.json()) as ReportResponse;
    expect(body.rwa).toEqual({
      rwaId: 'tesla',
      stockName: 'Tesla',
      ticker: 'TSLA',
      issuer: { id: 'ondo-tokenized-assets', name: 'Ondo Finance' },
      otherSolanaIssuers: 1,
    });
    const wif = (await (
      await app.request(`/token/${fx.MINT}/report`, {}, env())
    ).json()) as ReportResponse;
    expect(wif.rwa).toBeNull();
  });

  it('still returns the report when the RWA endpoints fail', async () => {
    mockFetch(); // /rwas/* → 404 from the default responder
    const body = (await (
      await app.request(`/token/${fx.MINT}/report`, {}, env())
    ).json()) as ReportResponse;
    expect(body.report).toBeDefined();
    expect(body.rwa).toBeNull();
  });
});
