import { toNumber, type HotResponse } from '@sonar/shared';
import { Hono } from 'hono';
import { cg, idToAddress, type CgPoolAttributes, type CgResource } from '../coingecko';
import { TTL } from '../data';
import type { Env } from '../env';

export const hotRoutes = new Hono<{ Bindings: Env }>();

/** Top 10 trending Solana pools in the last hour, honeypots excluded (megafilter). */
hotRoutes.get('/', async (c) => {
  const res = await cg<{ data: CgResource<CgPoolAttributes>[] }>(
    c.env,
    '/onchain/pools/megafilter',
    { networks: 'solana', checks: 'no_honeypot', sort: 'h1_trending', page: 1 },
    TTL.hot,
  );
  const body: HotResponse = {
    source: 'coingecko',
    asOf: new Date().toISOString(),
    pools: res.data.slice(0, 10).map((p) => ({
      address: p.attributes.address,
      name: p.attributes.name ?? null,
      mint: idToAddress(p.relationships?.base_token?.data?.id),
      reserveUsd: toNumber(p.attributes.reserve_in_usd),
      priceUsd: toNumber(p.attributes.base_token_price_usd),
      priceChangeH1Pct: toNumber(p.attributes.price_change_percentage?.h1),
      volumeH1Usd: toNumber(p.attributes.volume_usd?.h1),
    })),
  };
  return c.json(body);
});
