import type { SolNgnResponse, UsdcNgnResponse } from '@sonar/shared';
import { Hono } from 'hono';
import { cg } from '../coingecko';
import { TTL } from '../data';
import type { Env } from '../env';
import { HttpError } from '../errors';
import { parseDateParam } from '../validate';

export const fxRoutes = new Hono<{ Bindings: Env }>();

type SimplePrice = Record<string, { ngn?: number; usd?: number } | undefined>;

interface CoinHistory {
  market_data?: { current_price?: { ngn?: number; usd?: number } };
}

fxRoutes.get('/sol-ngn', async (c) => {
  const dateParam = c.req.query('date');
  const date = dateParam ? parseDateParam(dateParam) : null;
  const [today, history] = await Promise.all([
    cg<SimplePrice>(
      c.env,
      '/simple/price',
      { ids: 'solana', vs_currencies: 'ngn,usd' },
      TTL.fxToday,
    ),
    date
      ? cg<CoinHistory>(
          c.env,
          '/coins/solana/history',
          { date, localization: false },
          TTL.fxHistory,
        )
      : Promise.resolve(null),
  ]);
  const ngn = today.solana?.ngn;
  if (typeof ngn !== 'number') throw new HttpError(502, 'No SOL/NGN price from CoinGecko');
  const past = history?.market_data?.current_price;
  if (date && typeof past?.ngn !== 'number') {
    throw new HttpError(404, `No SOL/NGN price on ${date}`, 'not_found');
  }
  const body: SolNgnResponse = {
    source: 'coingecko',
    asOf: new Date().toISOString(),
    today: { ngn, usd: today.solana?.usd ?? null },
    date,
    onDate: past && typeof past.ngn === 'number' ? { ngn: past.ngn, usd: past.usd ?? null } : null,
  };
  return c.json(body);
});

fxRoutes.get('/usdc-ngn', async (c) => {
  const res = await cg<SimplePrice>(
    c.env,
    '/simple/price',
    { ids: 'usd-coin', vs_currencies: 'ngn' },
    TTL.fxToday,
  );
  const ngn = res['usd-coin']?.ngn;
  if (typeof ngn !== 'number') throw new HttpError(502, 'No USDC/NGN price from CoinGecko');
  const body: UsdcNgnResponse = { source: 'coingecko', asOf: new Date().toISOString(), ngn };
  return c.json(body);
});
