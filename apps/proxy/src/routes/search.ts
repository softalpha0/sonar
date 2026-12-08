import type { SearchResponse } from '@sonar/shared';
import { Hono } from 'hono';
import { cg, NETWORK, type CgPoolAttributes, type CgResource } from '../coingecko';
import { TTL } from '../data';
import type { Env } from '../env';
import { badRequest } from '../errors';
import { onePoolPerToken, toHotPool } from './hot';

export const searchRoutes = new Hono<{ Bindings: Env }>();

/** Find Solana tokens by name, symbol or address (CoinGecko pool search), one pool per token. */
searchRoutes.get('/', async (c) => {
  const query = (c.req.query('q') ?? '').trim();
  if (query.length < 2 || query.length > 64) throw badRequest('q must be 2–64 characters');
  const res = await cg<{ data: CgResource<CgPoolAttributes>[] }>(
    c.env,
    '/onchain/search/pools',
    { query, network: NETWORK, page: 1 },
    TTL.search,
  );
  const body: SearchResponse = {
    source: 'coingecko',
    asOf: new Date().toISOString(),
    query,
    pools: onePoolPerToken(res.data.map(toHotPool)).slice(0, 10),
  };
  return c.json(body);
});
