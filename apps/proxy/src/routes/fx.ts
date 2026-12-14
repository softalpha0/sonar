import {
  isSupportedCurrency,
  type SolFxResponse,
  type SolNgnResponse,
  type UsdcFxResponse,
  type UsdcNgnResponse,
} from '@sonar/shared';
import { Hono } from 'hono';
import { cg } from '../coingecko';
import { TTL } from '../data';
import type { Env } from '../env';
import { HttpError } from '../errors';
import { parseDateParam } from '../validate';

export const fxRoutes = new Hono<{ Bindings: Env }>();

type SimplePrice = Record<string, Record<string, number | undefined> | undefined>;

interface CoinHistory {
  market_data?: { current_price?: Record<string, number | undefined> };
}

/**
 * SOL in one currency today and (optionally) on a past date. The history call returns every currency
 * at once, so it is cached per date, not per currency.
 */
async function solIn(
  env: Env,
  currency: string,
  dateParam: string | undefined,
): Promise<SolFxResponse> {
  const date = dateParam ? parseDateParam(dateParam) : null;
  const vs = currency === 'usd' ? 'usd' : `${currency},usd`;
  const [today, history] = await Promise.all([
    cg<SimplePrice>(env, '/simple/price', { ids: 'solana', vs_currencies: vs }, TTL.fxToday),
    date
      ? cg<CoinHistory>(env, '/coins/solana/history', { date, localization: false }, TTL.fxHistory)
      : Promise.resolve(null),
  ]);
  const price = today.solana?.[currency];
  const code = currency.toUpperCase();
  if (typeof price !== 'number') throw new HttpError(502, `No SOL/${code} price from CoinGecko`);
  const past = history?.market_data?.current_price;
  const pastPrice = past?.[currency];
  if (date && typeof pastPrice !== 'number') {
    throw new HttpError(404, `No SOL/${code} price on ${date}`, 'not_found');
  }
  return {
    source: 'coingecko',
    asOf: new Date().toISOString(),
    currency,
    today: { price, usd: today.solana?.usd ?? null },
    date,
    onDate: typeof pastPrice === 'number' ? { price: pastPrice, usd: past?.usd ?? null } : null,
  };
}

/** Any currency on the shared allow-list: /fx/sol?vs=eur&date=YYYY-MM-DD */
fxRoutes.get('/sol', async (c) => {
  const vs = (c.req.query('vs') ?? 'usd').toLowerCase();
  if (!isSupportedCurrency(vs))
    throw new HttpError(400, `Currency "${vs}" is not supported`, 'bad_request');
  return c.json(await solIn(c.env, vs, c.req.query('date')));
});

/** Naira only, kept for older app builds (1.0.0). Same data as /fx/sol?vs=ngn in the old shape. */
fxRoutes.get('/sol-ngn', async (c) => {
  const r = await solIn(c.env, 'ngn', c.req.query('date'));
  const body: SolNgnResponse = {
    source: r.source,
    asOf: r.asOf,
    today: { ngn: r.today.price, usd: r.today.usd },
    date: r.date,
    onDate: r.onDate ? { ngn: r.onDate.price, usd: r.onDate.usd } : null,
  };
  return c.json(body);
});

/** USDC in any currency on the allow-list, for Pay: /fx/usdc?vs=eur */
fxRoutes.get('/usdc', async (c) => {
  const vs = (c.req.query('vs') ?? 'usd').toLowerCase();
  if (!isSupportedCurrency(vs))
    throw new HttpError(400, `Currency "${vs}" is not supported`, 'bad_request');
  const res = await cg<SimplePrice>(
    c.env,
    '/simple/price',
    { ids: 'usd-coin', vs_currencies: vs },
    TTL.fxToday,
  );
  const price = res['usd-coin']?.[vs];
  if (typeof price !== 'number')
    throw new HttpError(502, `No USDC/${vs.toUpperCase()} price from CoinGecko`);
  const body: UsdcFxResponse = {
    source: 'coingecko',
    asOf: new Date().toISOString(),
    currency: vs,
    price,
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
