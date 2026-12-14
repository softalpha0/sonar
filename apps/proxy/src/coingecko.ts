import { toNumber, type PoolSummary, type Trade } from '@sonar/shared';
import { cache } from './cache';
import { DEFAULTS, type Env } from './env';
import { HttpError } from './errors';

export const NETWORK = 'solana';

/** Fetch JSON from the CoinGecko Pro API with the key from env, cached by URL. */
export async function cg<T>(
  env: Env,
  path: string,
  params: Record<string, string | number | boolean | undefined>,
  ttlMs: number,
): Promise<T> {
  const key = env.COINGECKO_API_KEY;
  if (!key) throw new HttpError(503, 'COINGECKO_API_KEY is not set on the proxy', 'not_configured');
  const base = env.COINGECKO_BASE_URL ?? DEFAULTS.coingeckoBaseUrl;
  const url = new URL(base + path);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined) url.searchParams.set(k, String(v));
  }
  const cacheKey = url.toString();
  return cache.getOrLoad(cacheKey, ttlMs, async () => {
    const res = await fetch(cacheKey, {
      headers: { accept: 'application/json', 'x-cg-pro-api-key': key },
    });
    if (res.status === 404) throw new HttpError(404, 'Not found on CoinGecko', 'not_found');
    if (res.status === 429) throw new HttpError(429, 'CoinGecko rate limit hit', 'rate_limited');
    if (!res.ok) throw new HttpError(502, `CoinGecko error ${res.status}`, 'upstream_error');
    return (await res.json()) as T;
  });
}

// ---------- Raw CoinGecko shapes (only the fields we read) ----------

export interface CgResource<A> {
  id: string;
  type: string;
  attributes: A;
  relationships?: Record<string, { data?: { id: string; type: string } | null }>;
}

export interface CgPoolAttributes {
  address: string;
  name?: string | null;
  pool_created_at?: string | null;
  reserve_in_usd?: string | null;
  base_token_price_usd?: string | null;
  quote_token_price_usd?: string | null;
  price_change_percentage?: Record<string, string | null> | null;
  volume_usd?: Record<string, string | null> | null;
}

export interface CgTradeAttributes {
  block_number: number;
  tx_hash: string;
  tx_from_address?: string;
  from_token_amount?: string;
  to_token_amount?: string;
  price_from_in_usd?: string;
  price_to_in_usd?: string;
  block_timestamp: string;
  kind: 'buy' | 'sell';
  volume_in_usd: string;
  from_token_address?: string;
  to_token_address?: string;
  is_anomalous?: boolean;
}

export interface CgTokenInfoAttributes {
  address: string;
  name?: string | null;
  symbol?: string | null;
  decimals?: number | null;
  image_url?: string | null;
  gt_score?: number | null;
  holders?: {
    count?: number | null;
    distribution_percentage?: Record<string, string | null> | null;
  } | null;
  mint_authority?: string | null;
  freeze_authority?: string | null;
  is_honeypot?: string | boolean | null;
  websites?: string[] | null;
  twitter_handle?: string | null;
  telegram_handle?: string | null;
  discord_url?: string | null;
}

/** /onchain/networks/{network}/tokens/{address} — market data for one token. */
export interface CgTokenDataAttributes {
  address: string;
  price_usd?: string | null;
  fdv_usd?: string | null;
  market_cap_usd?: string | null;
  total_reserve_in_usd?: string | null;
  volume_usd?: { h24?: string | null } | null;
}

export interface CgSimpleTokenPrice {
  data: {
    attributes: {
      token_prices?: Record<string, string | null>;
      h24_price_change_percentage?: Record<string, string | null>;
      total_reserve_in_usd?: Record<string, string | null>;
    };
  };
}

export interface CgTopHolders {
  data: {
    attributes: {
      holders: { rank: number; address: string; label: string | null; percentage: string }[];
    };
  };
}

// ---------- Normalisers ----------

/** "solana_EPjF..." → "EPjF..." */
export function idToAddress(id: string | undefined | null): string | null {
  if (!id) return null;
  const i = id.indexOf('_');
  return i === -1 ? id : id.slice(i + 1);
}

export function normalizePool(pool: CgResource<CgPoolAttributes>, forMint?: string): PoolSummary {
  const a = pool.attributes;
  const baseTokenMint = idToAddress(pool.relationships?.base_token?.data?.id);
  const quoteTokenMint = idToAddress(pool.relationships?.quote_token?.data?.id);
  const priceUsd =
    forMint && quoteTokenMint === forMint
      ? toNumber(a.quote_token_price_usd)
      : toNumber(a.base_token_price_usd);
  return {
    address: a.address,
    name: a.name ?? null,
    dex: pool.relationships?.dex?.data?.id ?? null,
    reserveUsd: toNumber(a.reserve_in_usd),
    createdAt: a.pool_created_at ?? null,
    baseTokenMint,
    quoteTokenMint,
    priceUsd,
  };
}

/** Pick the pool with the highest reserve_in_usd. */
export function pickMainPool(
  pools: CgResource<CgPoolAttributes>[],
  forMint: string,
): PoolSummary | null {
  let best: PoolSummary | null = null;
  for (const p of pools) {
    const s = normalizePool(p, forMint);
    if (!best || (s.reserveUsd ?? -1) > (best.reserveUsd ?? -1)) best = s;
  }
  return best;
}

/**
 * Normalise one trade. CoinGecko reports `kind` relative to the token passed as `token`
 * (default: base), so callers pass the watched mint upstream.
 */
export function normalizeTrade(t: CgResource<CgTradeAttributes>): Trade | null {
  const a = t.attributes;
  const timestamp = Date.parse(a.block_timestamp);
  const volumeUsd = toNumber(a.volume_in_usd);
  if (!Number.isFinite(timestamp) || volumeUsd == null) return null;
  if (a.kind !== 'buy' && a.kind !== 'sell') return null;
  // On a buy the watched token is received (to_token); on a sell it is given (from_token).
  const price = toNumber(a.kind === 'buy' ? a.price_to_in_usd : a.price_from_in_usd);
  return {
    id: t.id || a.tx_hash,
    txHash: a.tx_hash,
    kind: a.kind,
    volumeUsd,
    timestamp,
    ...(price != null ? { priceUsd: price } : {}),
  };
}

export function top10FromInfo(info: CgTokenInfoAttributes | null | undefined): number | null {
  return toNumber(info?.holders?.distribution_percentage?.top_10);
}
