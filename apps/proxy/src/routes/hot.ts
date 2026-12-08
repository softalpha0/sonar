import { toNumber, type HotResponse } from '@sonar/shared';
import { Hono } from 'hono';
import { cg, idToAddress, type CgPoolAttributes, type CgResource } from '../coingecko';
import { TTL } from '../data';
import type { Env } from '../env';

export const hotRoutes = new Hono<{ Bindings: Env }>();

type HotPool = HotResponse['pools'][number];

/** Pools below these are too thin or too quiet to be worth feeling. */
export const HOT_MIN_RESERVE_USD = 50_000;
export const HOT_MIN_VOLUME_H1_USD = 5_000;
const HOT_LIMIT = 10;
const HOT_MAX_PAGES = 2;

export function toHotPool(p: CgResource<CgPoolAttributes>): HotPool {
  return {
    address: p.attributes.address,
    name: p.attributes.name ?? null,
    mint: idToAddress(p.relationships?.base_token?.data?.id),
    reserveUsd: toNumber(p.attributes.reserve_in_usd),
    priceUsd: toNumber(p.attributes.base_token_price_usd),
    priceChangeH1Pct: toNumber(p.attributes.price_change_percentage?.h1),
    volumeH1Usd: toNumber(p.attributes.volume_usd?.h1),
  };
}

/**
 * Drop dead pools (low reserve or low last-hour volume) and keep only the deepest
 * pool per token, so the same token never shows up twice. Keeps the trending order
 * of the first time each token appears.
 */
export function pickHotPools(pools: HotPool[]): HotPool[] {
  return onePoolPerToken(
    pools.filter(
      (p) =>
        (p.reserveUsd ?? 0) >= HOT_MIN_RESERVE_USD && (p.volumeH1Usd ?? 0) >= HOT_MIN_VOLUME_H1_USD,
    ),
  );
}

/** Keep the deepest pool per token, in the order each token first appears. */
export function onePoolPerToken(pools: HotPool[]): HotPool[] {
  const order: string[] = [];
  const best = new Map<string, HotPool>();
  for (const p of pools) {
    const key = p.mint ?? p.address;
    const prev = best.get(key);
    if (!prev) order.push(key);
    if (!prev || (p.reserveUsd ?? 0) > (prev.reserveUsd ?? 0)) best.set(key, p);
  }
  return order.map((k) => best.get(k)!);
}

/** Top 10 trending Solana pools in the last hour: honeypots, dead pools and duplicate tokens removed. */
hotRoutes.get('/', async (c) => {
  const raw: HotPool[] = [];
  let picked: HotPool[] = [];
  for (let page = 1; page <= HOT_MAX_PAGES; page++) {
    const res = await cg<{ data: CgResource<CgPoolAttributes>[] }>(
      c.env,
      '/onchain/pools/megafilter',
      {
        networks: 'solana',
        checks: 'no_honeypot',
        // Without this, megafilter drops every token whose honeypot status is "unknown",
        // which is most Solana tokens ($WIF included), and /hot comes back empty.
        include_unknown_honeypot_tokens: 'true',
        // Server-side pre-filters. Megafilter has no 1-hour volume filter, only 24h:
        // a pool with $5k in the last hour has at least $5k in 24h, so this is safe,
        // and the exact 1-hour check happens in pickHotPools.
        reserve_in_usd_min: HOT_MIN_RESERVE_USD,
        h24_volume_usd_min: HOT_MIN_VOLUME_H1_USD,
        sort: 'h1_trending',
        page,
      },
      TTL.hot,
    );
    raw.push(...res.data.map(toHotPool));
    picked = pickHotPools(raw);
    if (picked.length >= HOT_LIMIT || res.data.length === 0) break;
  }
  const body: HotResponse = {
    source: 'coingecko',
    asOf: new Date().toISOString(),
    pools: picked.slice(0, HOT_LIMIT),
  };
  return c.json(body);
});
