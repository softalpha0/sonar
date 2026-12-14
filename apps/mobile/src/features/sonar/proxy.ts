import type {
  HotResponse,
  JupiterQuote,
  JupiterSwapTx,
  LiquidityResponse,
  OhlcvResponse,
  ReportResponse,
  SearchResponse,
  StocksResponse,
  SolFxResponse,
  SolNgnResponse,
  UsdcFxResponse,
  TokenResponse,
  TokensResponse,
  TradesResponse,
} from '@sonar/shared'

/**
 * Typed client for our proxy (apps/proxy). The app never talks to CoinGecko or Jupiter directly:
 * the proxy holds the keys. EXPO_PUBLIC_PROXY_URL comes from apps/mobile/.env.
 */
export const PROXY_URL = (process.env.EXPO_PUBLIC_PROXY_URL ?? '').replace(/\/+$/, '')

export class ProxyError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message)
  }
}

const TIMEOUT_MS = 15_000

export async function proxyFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!PROXY_URL) {
    throw new ProxyError('EXPO_PUBLIC_PROXY_URL is not set. Add it to apps/mobile/.env and rebuild.', 0, 'no_proxy')
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  let res: Response
  try {
    res = await fetch(`${PROXY_URL}${path}`, {
      ...init,
      headers: {
        accept: 'application/json',
        ...(init.body ? { 'content-type': 'application/json' } : {}),
        ...(init.headers as Record<string, string> | undefined),
      },
      signal: controller.signal,
    })
  } catch {
    throw new ProxyError("Can't reach Sonar's server. Check your connection.", 0, 'network')
  } finally {
    clearTimeout(timer)
  }
  const text = await res.text()
  let body: unknown = null
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    // Non-JSON error page; handled below.
  }
  if (!res.ok) {
    const b = (body ?? {}) as { message?: string; error?: string; errorCode?: string }
    throw new ProxyError(
      b.message ?? b.error ?? `Request failed (${res.status})`,
      res.status,
      b.error ?? b.errorCode ?? 'http',
    )
  }
  return body as T
}

const q = (params: Record<string, string | number | undefined>) => {
  const s = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join('&')
  return s ? `?${s}` : ''
}

export const proxy = {
  hot: () => proxyFetch<HotResponse>('/hot'),
  stocks: () => proxyFetch<StocksResponse>('/stocks'),
  search: (query: string) => proxyFetch<SearchResponse>(`/search${q({ q: query })}`),
  token: (mint: string) => proxyFetch<TokenResponse>(`/token/${mint}`),
  report: (mint: string) => proxyFetch<ReportResponse>(`/token/${mint}/report`),
  tokens: (mints: string[]) => proxyFetch<TokensResponse>(`/tokens${q({ mints: mints.join(',') })}`),
  trades: (pool: string, token: string, after?: number) =>
    proxyFetch<TradesResponse>(`/pool/${pool}/trades${q({ token, after })}`),
  liquidity: (pool: string) => proxyFetch<LiquidityResponse>(`/pool/${pool}/liquidity`),
  /** SOL in any supported currency today, and on a past date (YYYY-MM-DD) if given. */
  fxSol: (vs: string, date?: string) => proxyFetch<SolFxResponse>(`/fx/sol${q({ vs, date })}`),
  /** SOL in naira today, and on a past date (YYYY-MM-DD) if given. */
  fxSolNgn: (date?: string) => proxyFetch<SolNgnResponse>(`/fx/sol-ngn${q({ date })}`),
  ohlcv: (pool: string, token: string) =>
    proxyFetch<OhlcvResponse>(`/pool/${pool}/ohlcv${q({ token, timeframe: 'minute' })}`),
  swapQuote: (p: {
    inputMint: string
    outputMint: string
    amount: string
    slippageBps: number
    swapMode?: 'ExactIn' | 'ExactOut'
  }) => proxyFetch<JupiterQuote>(`/swap/quote${q(p)}`),
  swapTx: (quoteResponse: JupiterQuote, userPublicKey: string, destinationTokenAccount?: string) =>
    proxyFetch<JupiterSwapTx>('/swap/tx', {
      method: 'POST',
      body: JSON.stringify({ quoteResponse, userPublicKey, destinationTokenAccount }),
    }),
  /** Price of 1 USDC in a supported currency (Pay). */
  fxUsdc: (vs: string) => proxyFetch<UsdcFxResponse>(`/fx/usdc${q({ vs })}`),
}
