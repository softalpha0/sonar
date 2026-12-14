/**
 * Response shapes of the Sonar proxy (apps/proxy). Shared so the app and the proxy agree.
 * Every response that carries CoinGecko data has `source: "coingecko"` and `asOf` (ISO time).
 */
import type { AuthorityState, HoneypotState, SafetyReport } from './safety';
import type { TokenLinks } from './links';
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
  timeframe: 'minute' | 'second' | 'hour';
  /** Set when the chart was asked for by range (token page tabs). */
  range?: ChartRange;
  candles: Candle[];
}

/** Token page chart tabs: 1H = 60 one-minute candles, 24H = 96 fifteen-minute, 7D = 168 hourly. */
export type ChartRange = '1h' | '24h' | '7d';

/** /token/:mint/page: everything the token page shows, in one call. */
export interface TokenPageResponse extends CoinGeckoStamp {
  mint: string;
  name: string | null;
  symbol: string | null;
  imageUrl: string | null;
  decimals: number | null;
  priceUsd: number | null;
  priceChange24hPct: number | null;
  marketCapUsd: number | null;
  fdvUsd: number | null;
  volume24hUsd: number | null;
  liquidityUsd: number | null;
  holdersCount: number | null;
  mainPool: PoolSummary | null;
  links: TokenLinks;
  report: SafetyReport;
  rwa: RwaInfo | null;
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
  /** Set when the token is a tokenized stock CoinGecko tracks (one of the largest by market cap). */
  rwa: RwaInfo | null;
}

/** A tokenized stock's Solana token, from CoinGecko's RWA endpoints. */
export interface StockToken {
  /** CoinGecko RWA id, e.g. "tesla". */
  rwaId: string;
  /** The company, e.g. "Tesla". */
  stockName: string;
  /** Stock ticker, e.g. "TSLA". */
  ticker: string;
  /** Token symbol, e.g. "TSLAX". */
  symbol: string;
  /** Token name, e.g. "Tesla xStock". */
  name: string;
  mint: string;
  issuer: { id: string; name: string } | null;
  /** Aggregated price of the tokenized stock across issuers, in USD. */
  priceUsd: number | null;
  change24hPct: number | null;
  imageUrl: string | null;
}

export interface StocksResponse extends CoinGeckoStamp {
  stocks: StockToken[];
}

/** Issuer facts shown on the report for a tokenized stock. */
export interface RwaInfo {
  rwaId: string;
  stockName: string;
  ticker: string;
  issuer: { id: string; name: string } | null;
  /** How many other issuers have a Solana token for the same stock. */
  otherSolanaIssuers: number;
}

export interface SolNgnResponse extends CoinGeckoStamp {
  today: { ngn: number; usd: number | null };
  /** Requested date as YYYY-MM-DD, if a date was asked for. */
  date: string | null;
  onDate: { ngn: number; usd: number | null } | null;
}

/** Price of 1 SOL in a chosen currency today and on a past date (See → Price mode). */
export interface SolFxResponse extends CoinGeckoStamp {
  /** CoinGecko vs_currency id, e.g. "usd", "eur", "ngn". */
  currency: string;
  today: { price: number; usd: number | null };
  /** Requested date as YYYY-MM-DD, if a date was asked for. */
  date: string | null;
  onDate: { price: number; usd: number | null } | null;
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
