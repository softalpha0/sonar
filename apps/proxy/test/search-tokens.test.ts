import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cache } from '../src/cache';
import { app } from '../src/index';
import { resetRateLimits } from '../src/ratelimit';
import * as fx from './fixtures/coingecko';
import { MemoryKV, mockFetch, TEST_KEY } from './helpers';

const env = () => ({ COINGECKO_API_KEY: TEST_KEY, ALERTS: new MemoryKV() });

async function get(path: string) {
  const res = await app.request(path, {}, env());
  return { status: res.status, body: (await res.json()) as Record<string, any> };
}

const json = (body: unknown) => new Response(JSON.stringify(body));

beforeEach(() => {
  cache.clear();
  resetRateLimits();
});
afterEach(() => vi.unstubAllGlobals());

describe('GET /search', () => {
  const pool = (address: string, mint: string, reserve: number) => ({
    id: `solana_${address}`,
    type: 'pool',
    attributes: { address, name: `${mint} / SOL`, reserve_in_usd: String(reserve) },
    relationships: { base_token: { data: { id: `solana_${mint}`, type: 'token' } } },
  });

  it('searches Solana pools and keeps the deepest pool per token', async () => {
    const { calls } = mockFetch((url) =>
      url.pathname.endsWith('/onchain/search/pools')
        ? json({ data: [pool('P1', 'WIF', 1_000), pool('P2', 'WIF', 9_000), pool('P3', 'X', 5)] })
        : undefined,
    );
    const { status, body } = await get('/search?q=%20wif%20');
    expect(status).toBe(200);
    const q = calls[0]!.url.searchParams;
    expect(q.get('query')).toBe('wif');
    expect(q.get('network')).toBe('solana');
    expect(body.source).toBe('coingecko');
    expect(body.pools.map((p: { address: string }) => p.address)).toEqual(['P2', 'P3']);
  });

  it('rejects a query that is too short', async () => {
    mockFetch();
    expect((await get('/search?q=a')).status).toBe(400);
    expect((await get('/search')).status).toBe(400);
  });
});

describe('GET /tokens', () => {
  it('batches mints into one tokens/multi call', async () => {
    const { calls } = mockFetch((url) =>
      url.pathname.includes('/tokens/multi/')
        ? json({
            data: [
              {
                id: `solana_${fx.MINT}`,
                type: 'token',
                attributes: {
                  address: fx.MINT,
                  name: 'dogwifhat',
                  symbol: '$WIF',
                  image_url: 'missing.png',
                  decimals: 6,
                  price_usd: '0.12',
                },
              },
            ],
          })
        : undefined,
    );
    const { status, body } = await get(`/tokens?mints=${fx.MINT},${fx.SOL},${fx.MINT}`);
    expect(status).toBe(200);
    expect(calls).toHaveLength(1);
    // De-duplicated and sorted, so the same set always hits the same cache entry.
    expect(calls[0]!.url.pathname).toContain(`/tokens/multi/${[fx.MINT, fx.SOL].sort().join(',')}`);
    expect(body.tokens).toEqual([
      {
        mint: fx.MINT,
        name: 'dogwifhat',
        symbol: '$WIF',
        imageUrl: null,
        decimals: 6,
        priceUsd: 0.12,
      },
    ]);
  });

  it('rejects bad or too many mints', async () => {
    mockFetch();
    expect((await get('/tokens')).status).toBe(400);
    expect((await get('/tokens?mints=nope')).status).toBe(400);
    const many = Array.from({ length: 51 }, () => fx.MINT).join(',');
    expect((await get(`/tokens?mints=${many}`)).status).toBe(400);
  });
});
