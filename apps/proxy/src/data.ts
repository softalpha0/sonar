import {
  buildSafetyReport,
  parseAuthority,
  parseHoneypot,
  tokenLinks,
  toNumber,
  volumeSplit,
  type HoldersResponse,
  type ReportResponse,
  type TokenPageResponse,
  type TokenResponse,
  type Trade,
} from '@sonar/shared';
import {
  cg,
  NETWORK,
  normalizeTrade,
  pickMainPool,
  top10FromInfo,
  type CgPoolAttributes,
  type CgResource,
  type CgSimpleTokenPrice,
  type CgTokenDataAttributes,
  type CgTokenInfoAttributes,
  type CgTopHolders,
  type CgTradeAttributes,
} from './coingecko';
import { rwaInfoFor } from './stocks';
import type { Env } from './env';
import { HttpError, notFound } from './errors';

export const TTL = {
  token: 30_000,
  holders: 5 * 60_000,
  trades: 3_000,
  liquidity: 15_000,
  ohlcv: 60_000,
  hot: 60_000,
  search: 60_000,
  report: 30_000,
  fxToday: 60_000,
  fxHistory: 24 * 60 * 60_000,
} as const;

const asOf = () => new Date().toISOString();

/** Run a CoinGecko call but turn a 404 into null so one missing piece doesn't sink the response. */
async function optional<T>(p: Promise<T>): Promise<T | null> {
  try {
    return await p;
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) return null;
    throw e;
  }
}

export function getTokenInfo(env: Env, mint: string) {
  return optional(
    cg<{ data: CgResource<CgTokenInfoAttributes> }>(
      env,
      `/onchain/networks/${NETWORK}/tokens/${mint}/info`,
      {},
      TTL.token,
    ),
  );
}

export function getTokenPools(env: Env, mint: string) {
  return optional(
    cg<{ data: CgResource<CgPoolAttributes>[] }>(
      env,
      `/onchain/networks/${NETWORK}/tokens/${mint}/pools`,
      { include: 'base_token,quote_token,dex' },
      TTL.token,
    ),
  );
}

export function getSimpleTokenPrice(env: Env, mints: string[]) {
  return optional(
    cg<CgSimpleTokenPrice>(
      env,
      `/onchain/simple/networks/${NETWORK}/token_price/${mints.join(',')}`,
      { include_24hr_price_change: true, include_total_reserve_in_usd: true },
      TTL.token,
    ),
  );
}

export function getTokenData(env: Env, mint: string) {
  return optional(
    cg<{ data: CgResource<CgTokenDataAttributes> }>(
      env,
      `/onchain/networks/${NETWORK}/tokens/${mint}`,
      {},
      TTL.token,
    ),
  );
}

export async function getPoolTrades(env: Env, pool: string, token?: string): Promise<Trade[]> {
  const res = await cg<{ data: CgResource<CgTradeAttributes>[] }>(
    env,
    `/onchain/networks/${NETWORK}/pools/${pool}/trades`,
    { token, per_page: 300 },
    TTL.trades,
  );
  return res.data
    .map(normalizeTrade)
    .filter((t): t is Trade => t !== null)
    .sort((a, b) => a.timestamp - b.timestamp);
}

/** /token/:mint — price + info + safety + main pool (3 CoinGecko calls in parallel). */
export async function loadToken(env: Env, mint: string): Promise<TokenResponse> {
  const [price, info, pools] = await Promise.all([
    getSimpleTokenPrice(env, [mint]),
    getTokenInfo(env, mint),
    getTokenPools(env, mint),
  ]);
  if (!price && !info && !pools?.data.length) throw notFound('Token not found on CoinGecko');
  const a = info?.data.attributes;
  const mainPool = pools ? pickMainPool(pools.data, mint) : null;
  const attrs = price?.data.attributes;
  return {
    source: 'coingecko',
    asOf: asOf(),
    mint,
    name: a?.name ?? null,
    symbol: a?.symbol ?? null,
    imageUrl: a?.image_url ?? null,
    decimals: a?.decimals ?? null,
    priceUsd: toNumber(attrs?.token_prices?.[mint]) ?? mainPool?.priceUsd ?? null,
    priceChange24hPct: toNumber(attrs?.h24_price_change_percentage?.[mint]),
    mainPool,
    safety: {
      mintAuthority: parseAuthority(a?.mint_authority),
      freezeAuthority: parseAuthority(a?.freeze_authority),
      isHoneypot: parseHoneypot(a?.is_honeypot),
      gtScore: toNumber(a?.gt_score),
      top10Pct: top10FromInfo(a),
      holdersCount: toNumber(a?.holders?.count),
    },
  };
}

/** /token/:mint/holders — top 10 holders summary. */
export async function loadHolders(env: Env, mint: string): Promise<HoldersResponse> {
  const res = await cg<CgTopHolders>(
    env,
    `/onchain/networks/${NETWORK}/tokens/${mint}/top_holders`,
    { holders: 10 },
    TTL.holders,
  );
  const holders = res.data.attributes.holders.slice(0, 10).map((h) => ({
    rank: h.rank,
    address: h.address,
    label: h.label,
    pct: toNumber(h.percentage) ?? 0,
  }));
  const top10Pct = holders.length
    ? Math.round(holders.reduce((s, h) => s + h.pct, 0) * 100) / 100
    : null;
  return { source: 'coingecko', asOf: asOf(), mint, top10Pct, holders };
}

/** /token/:mint/report — scan-before-you-buy report. */
export async function loadReport(
  env: Env,
  mint: string,
  nowMs = Date.now(),
): Promise<ReportResponse> {
  const [info, pools, rwa] = await Promise.all([
    getTokenInfo(env, mint),
    getTokenPools(env, mint),
    rwaInfoFor(env, mint),
  ]);
  if (!info && !pools?.data.length) throw notFound('Token not found on CoinGecko');
  const a = info?.data.attributes;
  const mainPool = pools ? pickMainPool(pools.data, mint) : null;

  // Top-10 share: token info carries it; fall back to the top_holders endpoint.
  let top10Pct = top10FromInfo(a);
  if (top10Pct == null) {
    top10Pct = await loadHolders(env, mint)
      .then((h) => h.top10Pct)
      .catch(() => null);
  }

  let lastHour: ReportResponse['lastHour'] = null;
  if (mainPool) {
    const trades = await getPoolTrades(env, mainPool.address, mint).catch(() => null);
    if (trades) lastHour = volumeSplit(trades, nowMs);
  }

  const report = buildSafetyReport({
    liquidityUsd: mainPool?.reserveUsd ?? null,
    poolCreatedAtMs: mainPool?.createdAt ? Date.parse(mainPool.createdAt) : null,
    mintAuthority: parseAuthority(a?.mint_authority),
    freezeAuthority: parseAuthority(a?.freeze_authority),
    top10Pct,
    buyVolumeUsd: lastHour?.buyVolumeUsd ?? null,
    sellVolumeUsd: lastHour?.sellVolumeUsd ?? null,
    isHoneypot: parseHoneypot(a?.is_honeypot),
    gtScore: toNumber(a?.gt_score),
    nowMs,
  });

  return {
    source: 'coingecko',
    asOf: asOf(),
    mint,
    name: a?.name ?? null,
    symbol: a?.symbol ?? null,
    imageUrl: a?.image_url ?? null,
    decimals: a?.decimals ?? null,
    priceUsd: mainPool?.priceUsd ?? null,
    mainPool,
    top10Pct,
    lastHour,
    report,
    rwa,
  };
}

/**
 * /token/:mint/page — the token page in one call: the safety report (info, pools, trades,
 * stock issuer) plus market data (market cap, FDV, 24 h volume, liquidity), 24 h change and
 * socials. Info and pools come from the same cached CoinGecko calls the report uses.
 */
export async function loadTokenPage(
  env: Env,
  mint: string,
  nowMs = Date.now(),
): Promise<TokenPageResponse> {
  const [report, market, price, info] = await Promise.all([
    loadReport(env, mint, nowMs),
    getTokenData(env, mint),
    getSimpleTokenPrice(env, [mint]),
    getTokenInfo(env, mint),
  ]);
  const m = market?.data.attributes;
  const a = info?.data.attributes;
  const p = price?.data.attributes;
  return {
    source: 'coingecko',
    asOf: asOf(),
    mint,
    name: report.name,
    symbol: report.symbol,
    imageUrl: report.imageUrl,
    decimals: report.decimals,
    priceUsd: toNumber(m?.price_usd) ?? toNumber(p?.token_prices?.[mint]) ?? report.priceUsd,
    priceChange24hPct: toNumber(p?.h24_price_change_percentage?.[mint]),
    marketCapUsd: toNumber(m?.market_cap_usd),
    fdvUsd: toNumber(m?.fdv_usd),
    volume24hUsd: toNumber(m?.volume_usd?.h24),
    liquidityUsd: toNumber(m?.total_reserve_in_usd) ?? report.mainPool?.reserveUsd ?? null,
    holdersCount: toNumber(a?.holders?.count),
    mainPool: report.mainPool,
    links: tokenLinks(a),
    report: report.report,
    rwa: report.rwa,
  };
}
