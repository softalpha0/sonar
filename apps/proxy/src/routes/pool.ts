import {
  toNumber,
  type Candle,
  type ChartRange,
  type LiquidityResponse,
  type OhlcvResponse,
} from '@sonar/shared';
import { Hono } from 'hono';
import { cg, NETWORK, type CgPoolAttributes, type CgResource } from '../coingecko';
import { getPoolTrades, TTL } from '../data';
import type { Env } from '../env';
import { badRequest } from '../errors';
import { optionalAddress, requireAddress } from '../validate';

const RANGES: Record<
  ChartRange,
  { timeframe: 'minute' | 'hour'; aggregate: number; limit: number }
> = {
  '1h': { timeframe: 'minute', aggregate: 1, limit: 60 },
  '24h': { timeframe: 'minute', aggregate: 15, limit: 96 },
  '7d': { timeframe: 'hour', aggregate: 1, limit: 168 },
};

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
  const rangeParam = c.req.query('range');
  let timeframe: OhlcvResponse['timeframe'];
  let aggregate: number;
  let limit = 60;
  let range: ChartRange | undefined;
  if (rangeParam !== undefined) {
    // Token page tabs. Aggregates are the values CoinGecko documents for each timeframe.
    const r = RANGES[rangeParam as ChartRange];
    if (!r) throw badRequest('range must be 1h, 24h or 7d');
    range = rangeParam as ChartRange;
    ({ timeframe, aggregate, limit } = r);
  } else {
    const tf = c.req.query('timeframe') ?? 'minute';
    if (tf !== 'minute' && tf !== 'second') throw badRequest('timeframe must be minute or second');
    timeframe = tf;
    aggregate = tf === 'minute' ? 1 : 15;
  }
  const res = await cg<{ data: { attributes: { ohlcv_list: number[][] } } }>(
    c.env,
    `/onchain/networks/${NETWORK}/pools/${pool}/ohlcv/${timeframe}`,
    // Ranges pad quiet intervals (previous close, zero volume) so 60 one-minute candles span one hour.
    {
      aggregate,
      limit,
      token,
      currency: 'usd',
      ...(range ? { include_empty_intervals: true } : {}),
    },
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
    ...(range ? { range } : {}),
    candles,
  };
  return c.json(body);
});
