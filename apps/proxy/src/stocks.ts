import type { RwaInfo, StockToken } from '@sonar/shared';
import { cg } from './coingecko';
import type { Env } from './env';

/**
 * Tokenized stocks on Solana, from CoinGecko's RWA endpoints:
 *   /rwas/markets?asset_type=stock  → the largest tokenized stocks with aggregated price data
 *   /rwas/{id}?tokens=true          → each stock's tokens, their chain addresses and issuer
 *
 * The index is stored in KV for 6 hours (it changes rarely) so every Worker instance shares it.
 * Without KV it falls back to the per-instance cache inside cg().
 */
export const STOCKS_TRACKED = 30; // 1 + 30 CoinGecko calls on a cold build, under the Worker's 50-subrequest limit
export const STOCKS_LISTED = 20;
const INDEX_TTL_S = 6 * 60 * 60;
const INDEX_KEY = 'stocks:index:v1';
/** Preferred issuer for the list: xStocks has the deepest Solana DEX pools. */
const PREFERRED_ISSUER = 'xstocks-ecosystem';

interface CgRwaMarket {
  id: string;
  symbol: string;
  name: string;
  image?: string | null;
  tokenized_market_data?: {
    current_price?: number | null;
    price_change_percentage_24h?: number | null;
  } | null;
}

interface CgRwaDetail {
  id: string;
  tokens?: {
    id?: string;
    symbol?: string;
    name?: string;
    platforms?: Record<string, string | null | undefined>;
    issuer_details?: { id?: string; name?: string } | null;
  }[];
}

export interface StockIndex {
  /** One token per stock, in market-cap order: the preferred issuer's when it has a Solana token. */
  stocks: StockToken[];
  /** Every Solana token of every tracked stock, by mint. */
  byMint: Record<string, StockToken>;
  builtAt: string;
}

/** Pure: turn CoinGecko's markets + details into the index. Exported for tests. */
export function buildStockIndex(
  markets: CgRwaMarket[],
  details: (CgRwaDetail | null)[],
): StockIndex {
  const stocks: StockToken[] = [];
  const byMint: Record<string, StockToken> = {};
  markets.forEach((m, i) => {
    const solana = (details[i]?.tokens ?? []).flatMap((t) => {
      const mint = t.platforms?.solana;
      if (!mint) return [];
      const token: StockToken = {
        rwaId: m.id,
        stockName: m.name,
        ticker: m.symbol.toUpperCase(),
        symbol: (t.symbol ?? m.symbol).toUpperCase(),
        name: t.name ?? m.name,
        mint,
        issuer: t.issuer_details?.id
          ? { id: t.issuer_details.id, name: t.issuer_details.name ?? t.issuer_details.id }
          : null,
        priceUsd: m.tokenized_market_data?.current_price ?? null,
        change24hPct: m.tokenized_market_data?.price_change_percentage_24h ?? null,
        imageUrl: m.image ?? null,
      };
      return [token];
    });
    for (const t of solana) byMint[t.mint] = t;
    const pick = solana.find((t) => t.issuer?.id === PREFERRED_ISSUER) ?? solana[0];
    if (pick) stocks.push(pick);
  });
  return { stocks, byMint, builtAt: new Date().toISOString() };
}

async function buildFromCoinGecko(env: Env): Promise<StockIndex> {
  const ttl = INDEX_TTL_S * 1000;
  const markets = await cg<CgRwaMarket[]>(
    env,
    '/rwas/markets',
    { asset_type: 'stock', order: 'market_cap_desc', per_page: STOCKS_TRACKED, page: 1 },
    ttl,
  );
  const details = await Promise.all(
    markets.map((m) =>
      cg<CgRwaDetail>(env, `/rwas/${encodeURIComponent(m.id)}`, { tokens: true }, ttl).catch(
        () => null,
      ),
    ),
  );
  return buildStockIndex(markets, details);
}

export async function getStockIndex(env: Env): Promise<StockIndex> {
  const store = env.ALERTS;
  if (store) {
    const cached = await store.get<StockIndex>(INDEX_KEY, 'json');
    if (cached) return cached;
  }
  const index = await buildFromCoinGecko(env);
  if (store && index.stocks.length > 0) {
    await store.put(INDEX_KEY, JSON.stringify(index), { expirationTtl: INDEX_TTL_S });
  }
  return index;
}

/** Issuer facts for the report, or null when the mint is not a tracked stock token (or the index can't load). */
export async function rwaInfoFor(env: Env, mint: string): Promise<RwaInfo | null> {
  const index = await getStockIndex(env).catch(() => null);
  const token = index?.byMint[mint];
  if (!index || !token) return null;
  const siblings = Object.values(index.byMint).filter((t) => t.rwaId === token.rwaId);
  return {
    rwaId: token.rwaId,
    stockName: token.stockName,
    ticker: token.ticker,
    issuer: token.issuer,
    otherSolanaIssuers: siblings.length - 1,
  };
}
