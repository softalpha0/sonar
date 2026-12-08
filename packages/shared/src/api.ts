/**
 * Response shapes of the Sonar proxy (apps/proxy). Shared so the app and the proxy agree.
 * Every response that carries CoinGecko data has `source: "coingecko"` and `asOf` (ISO time).
 */
import type { AuthorityState, HoneypotState, SafetyReport } from './safety';
import type { Trade } from './types';

export interface CoinGeckoStamp {
  source: 'coingecko';
  asOf: string;
}

export interface PoolSummary {
  address: string;
  name: string | null;
  dex: string | null;
  reserveUsd: number | null;
  /** ISO time the pool was created. */
  createdAt: string | null;
  baseTokenMint: string | null;
  quoteTokenMint: string | null;
  /** Price of the requested token in USD, from this pool. */
  priceUsd: number | null;
}

export interface TokenSafetySummary {
  mintAuthority: AuthorityState;
  freezeAuthority: AuthorityState;
  isHoneypot: HoneypotState;
  gtScore: number | null;
  top10Pct: number | null;
  holdersCount: number | null;
}

export interface TokenResponse extends CoinGeckoStamp {
  mint: string;
  name: string | null;
  symbol: string | null;
  imageUrl: string | null;
  decimals: number | null;
  priceUsd: number | null;
  priceChange24hPct: number | null;
  mainPool: PoolSummary | null;
  safety: TokenSafetySummary;
}

export interface HolderRow {
  rank: number;
  address: string;
  label: string | null;
  pct: number;
}

export interface HoldersResponse extends CoinGeckoStamp {
  mint: string;
  top10Pct: number | null;
  holders: HolderRow[];
}

export interface TradesResponse extends CoinGeckoStamp {
  pool: string;
  trades: Trade[];
}

export interface LiquidityResponse extends CoinGeckoStamp {
  pool: string;
  reserveUsd: number | null;
  baseTokenPriceUsd: number | null;
}

/** [unix seconds, open, high, low, close, volume] */
export type Candle = [number, number, number, number, number, number];

export interface OhlcvResponse extends CoinGeckoStamp {
  pool: string;
  timeframe: 'minute' | 'second';
  candles: Candle[];
}

export interface HotPool {
  address: string;
  name: string | null;
  /** Base token mint (the "interesting" token in the pool). */
  mint: string | null;
  reserveUsd: number | null;
  priceUsd: number | null;
  priceChangeH1Pct: number | null;
  volumeH1Usd: number | null;
}

export interface HotResponse extends CoinGeckoStamp {
  pools: HotPool[];
}

export interface ReportResponse extends CoinGeckoStamp {
  mint: string;
  name: string | null;
  symbol: string | null;
  imageUrl: string | null;
  decimals: number | null;
  priceUsd: number | null;
  mainPool: PoolSummary | null;
  top10Pct: number | null;
  lastHour: { buyVolumeUsd: number; sellVolumeUsd: number; tradeCount: number } | null;
  report: SafetyReport;
}

export interface SolNgnResponse extends CoinGeckoStamp {
  today: { ngn: number; usd: number | null };
  /** Requested date as YYYY-MM-DD, if a date was asked for. */
  date: string | null;
  onDate: { ngn: number; usd: number | null } | null;
}

export interface UsdcNgnResponse extends CoinGeckoStamp {
  ngn: number;
}

/** Token search by name, symbol or address: one pool per token, deepest first. */
export interface SearchResponse extends CoinGeckoStamp {
  query: string;
  pools: HotPool[];
}

export interface TokenListing {
  mint: string;
  name: string | null;
  symbol: string | null;
  imageUrl: string | null;
  decimals: number | null;
  priceUsd: number | null;
}

/** Name, symbol and price for several mints in one call (wallet holdings quick-pick). */
export interface TokensResponse extends CoinGeckoStamp {
  tokens: TokenListing[];
}
