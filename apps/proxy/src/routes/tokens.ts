import { toNumber, type TokensResponse } from '@sonar/shared';
import { Hono } from 'hono';
import { cg, NETWORK, type CgResource } from '../coingecko';
import { TTL } from '../data';
import type { Env } from '../env';
import { badRequest } from '../errors';
import { requireAddress } from '../validate';

export const tokensRoutes = new Hono<{ Bindings: Env }>();

/** CoinGecko documents up to 50 addresses per call on the Analyst plan. */
export const MAX_MINTS = 50;

interface CgTokenAttributes {
  address: string;
  name?: string | null;
  symbol?: string | null;
  image_url?: string | null;
  decimals?: number | null;
  price_usd?: string | null;
}

/** Name, symbol and price for several mints in one call. Unknown mints are left out. */
tokensRoutes.get('/', async (c) => {
  const raw = (c.req.query('mints') ?? '').split(',').filter(Boolean);
  if (raw.length === 0) throw badRequest('mints must be a comma-separated list of addresses');
  if (raw.length > MAX_MINTS) throw badRequest(`at most ${MAX_MINTS} mints per call`);
  const mints = [...new Set(raw.map((m) => requireAddress(m, 'mints')))].sort();
  const res = await cg<{ data: CgResource<CgTokenAttributes>[] }>(
    c.env,
    `/onchain/networks/${NETWORK}/tokens/multi/${mints.join(',')}`,
    {},
    TTL.token,
  );
  const body: TokensResponse = {
    source: 'coingecko',
    asOf: new Date().toISOString(),
    tokens: res.data.map((t) => ({
      mint: t.attributes.address,
      name: t.attributes.name ?? null,
      symbol: t.attributes.symbol ?? null,
      imageUrl:
        t.attributes.image_url && t.attributes.image_url !== 'missing.png'
          ? t.attributes.image_url
          : null,
      decimals: t.attributes.decimals ?? null,
      priceUsd: toNumber(t.attributes.price_usd),
    })),
  };
  return c.json(body);
});
