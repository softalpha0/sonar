import { toNumber, type Candle, type LiquidityResponse, type OhlcvResponse } from '@sonar/shared';
import { Hono } from 'hono';
import { cg, NETWORK, type CgPoolAttributes, type CgResource } from '../coingecko';
import { getPoolTrades, TTL } from '../data';
import type { Env } from '../env';
import { badRequest } from '../errors';
import { optionalAddress, requireAddress } from '../validate';

export const poolRoutes = new Hono<{ Bindings: Env }>();

/** New trades since `after` (unix ms). `token` = the watched mint, so buy/sell is from its side. */
poolRoutes.get('/:address/trades', async (c) => {
  const pool = requireAddress(c.req.param('address'));
  const token = optionalAddress(c.req.query('token'), 'token');
  const afterRaw = c.req.query('after');
  const after = afterRaw === undefined ? 0 : Number(afterRaw);
  if (!Number.isFinite(after) || after < 0) throw badRequest('after must be a unix time in ms');
  const trades = (await getPoolTrades(c.env, pool, token)).filter((t) => t.timestamp > after);
  return c.json({ source: 'coingecko', asOf: new Date().toISOString(), pool, trades });
});

poolRoutes.get('/:address/liquidity', async (c) => {
  const pool = requireAddress(c.req.param('address'));
  const res = await cg<{ data: CgResource<CgPoolAttributes> }>(
    c.env,
    `/onchain/networks/${NETWORK}/pools/${pool}`,
    {},
    TTL.liquidity,
  );
  const body: LiquidityResponse = {
    source: 'coingecko',
    asOf: new Date().toISOString(),
    pool,
    reserveUsd: toNumber(res.data.attributes.reserve_in_usd),
    baseTokenPriceUsd: toNumber(res.data.attributes.base_token_price_usd),
  };
  return c.json(body);
});

poolRoutes.get('/:address/ohlcv', async (c) => {
  const pool = requireAddress(c.req.param('address'));
  const token = optionalAddress(c.req.query('token'), 'token');
  const timeframe = c.req.query('timeframe') ?? 'minute';
  if (timeframe !== 'minute' && timeframe !== 'second') {
    throw badRequest('timeframe must be minute or second');
  }
  const res = await cg<{ data: { attributes: { ohlcv_list: number[][] } } }>(
    c.env,
    `/onchain/networks/${NETWORK}/pools/${pool}/ohlcv/${timeframe}`,
    { aggregate: timeframe === 'minute' ? 1 : 15, limit: 60, token, currency: 'usd' },
    TTL.ohlcv,
  );
  const candles = res.data.attributes.ohlcv_list
    .filter((row): row is Candle => row.length >= 6 && row.every((n) => Number.isFinite(n)))
    .map((row) => row.slice(0, 6) as Candle)
    .sort((a, b) => a[0] - b[0]);
  const body: OhlcvResponse = {
    source: 'coingecko',
    asOf: new Date().toISOString(),
    pool,
    timeframe,
    candles,
  };
  return c.json(body);
});
