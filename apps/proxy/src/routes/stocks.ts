import type { StocksResponse } from '@sonar/shared';
import { Hono } from 'hono';
import type { Env } from '../env';
import { getStockIndex, STOCKS_LISTED } from '../stocks';

export const stocksRoutes = new Hono<{ Bindings: Env }>();

/** The largest tokenized stocks that have a Solana token (Feel's "Stocks" list). */
stocksRoutes.get('/', async (c) => {
  const index = await getStockIndex(c.env);
  const body: StocksResponse = {
    source: 'coingecko',
    asOf: index.builtAt,
    stocks: index.stocks.slice(0, STOCKS_LISTED),
  };
  return c.json(body);
});
