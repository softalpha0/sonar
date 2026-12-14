import { vi } from 'vitest';
import * as fx from './fixtures/coingecko';

export const TEST_KEY = 'test-key-not-real';

/** Minimal in-memory KVNamespace for tests. */
export class MemoryKV {
  store = new Map<string, string>();
  async get(key: string, type?: 'json' | 'text'): Promise<unknown> {
    const v = this.store.get(key);
    if (v === undefined) return null;
    return type === 'json' ? JSON.parse(v) : v;
  }
  async put(key: string, value: string): Promise<void> {
    this.store.set(key, value);
  }
  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }
  async list(opts: { prefix?: string; cursor?: string } = {}) {
    const names = [...this.store.keys()].filter((k) => k.startsWith(opts.prefix ?? '')).sort();
    // Two-item pages so pagination is exercised.
    const start = opts.cursor ? Number(opts.cursor) : 0;
    const page = names.slice(start, start + 2);
    const done = start + 2 >= names.length;
    return {
      keys: page.map((name) => ({ name })),
      list_complete: done,
      cursor: done ? '' : String(start + 2),
    };
  }
}

export interface Call {
  url: URL;
  init: RequestInit | undefined;
}

type Responder = (url: URL, init?: RequestInit) => Response | undefined;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** Route CoinGecko paths to the fixtures. Extra responders run first. */
export function mockFetch(...extra: Responder[]) {
  const calls: Call[] = [];
  const fn = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' ? input : input.toString());
    calls.push({ url, init });
    for (const r of extra) {
      const res = r(url, init);
      if (res) return res;
    }
    const p = url.pathname.replace('/api/v3', '');
    const routes: [RegExp, unknown][] = [
      [/^\/onchain\/networks\/solana\/tokens\/[^/]+\/info$/, fx.tokenInfo],
      [/^\/onchain\/networks\/solana\/tokens\/[^/]+\/pools$/, fx.tokenPools],
      [/^\/onchain\/networks\/solana\/tokens\/[^/]+\/top_holders$/, fx.topHolders],
      [/^\/onchain\/simple\/networks\/solana\/token_price\/.+$/, fx.simpleTokenPrice],
      [/^\/onchain\/networks\/solana\/pools\/[^/]+\/trades$/, fx.poolTrades],
      [/^\/onchain\/networks\/solana\/tokens\/[^/]+$/, fx.tokenData],
      [/^\/onchain\/networks\/solana\/pools\/[^/]+\/ohlcv\/(minute|second|hour)$/, fx.ohlcv],
      [/^\/onchain\/networks\/solana\/pools\/[^/]+$/, fx.pool],
      [/^\/onchain\/pools\/megafilter$/, fx.megafilter],
      [/^\/coins\/solana\/history$/, fx.solHistory],
    ];
    if (p === '/simple/price') {
      return json(
        url.searchParams.get('ids') === 'usd-coin' ? fx.usdcSimplePrice : fx.solSimplePrice,
      );
    }
    for (const [re, body] of routes) if (re.test(p)) return json(body);
    return json({ status: { error_code: 404, error_message: 'not found' } }, 404);
  });
  vi.stubGlobal('fetch', fn);
  return { calls, fn, json };
}

export { json };
