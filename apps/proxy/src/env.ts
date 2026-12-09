/** Worker bindings. Secrets are set with `wrangler secret put`, never in files. */
export interface Env {
  /** CoinGecko Pro API key (secret). */
  COINGECKO_API_KEY?: string;
  /** Optional Jupiter API key (secret). Keyless access works at a low rate limit. */
  JUPITER_API_KEY?: string;
  /** KV namespace that stores threshold alerts and Expo push tokens. */
  ALERTS?: KVNamespace;
  /** Overrides, set in wrangler.toml [vars]. */
  COINGECKO_BASE_URL?: string;
  JUPITER_BASE_URL?: string;
  EXPO_PUSH_URL?: string;
  /** Mainnet RPC for the Seeker check. Default: the public mainnet endpoint. */
  SOLANA_RPC_URL?: string;
  /** Requests per minute per IP. Default 120. */
  RATE_LIMIT_PER_MIN?: string;
}

export const DEFAULTS = {
  coingeckoBaseUrl: 'https://pro-api.coingecko.com/api/v3',
  jupiterBaseUrl: 'https://api.jup.ag/swap/v1',
  expoPushUrl: 'https://exp.host/--/api/v2/push/send',
  solanaRpcUrl: 'https://api.mainnet-beta.solana.com',
  rateLimitPerMin: 120,
} as const;
