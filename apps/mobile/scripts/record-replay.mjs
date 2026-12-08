// Records a REAL dump for Wake's "Replay a real dump" button. Nothing here is invented:
// candidate pools come from GeckoTerminal's public API (CoinGecko's free onchain API, no key), and
// trades come from CoinGecko through our proxy, exactly as the app sees them.
//
// The trades endpoint only returns the latest ~300 trades (about 2 minutes on a busy pool), so the
// recorder keeps listening: it polls falling pools, accumulates their trades, and saves a clip once
// a crash has really happened.
//
// Run from apps/mobile:  node scripts/record-replay.mjs [minutes=30]
// Output: assets/replays/<symbol>-<date>.json
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PROXY = process.env.EXPO_PUBLIC_PROXY_URL || 'https://sonar-proxy.softalpha.workers.dev'
const GT = 'https://api.geckoterminal.com/api/v2'
const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'replays')

const RUN_MS = Number(process.argv[2] || 30) * 60_000
const POLL_MS = 20_000
const REFRESH_CANDIDATES_MS = 5 * 60_000
const MAX_POOLS = 6

const WINDOW_MS = 5 * 60_000
const CRASH_SHARE = 0.25 // Medium sensitivity price crash (AGENTS.md 6.2)
const MEDIAN_OF = 5 // typical price = median of the last 5 real trades
const MIN_LEAD_MS = 2 * 60_000 // clip must show at least 2 minutes before the crash
const SUSTAIN_MS = 30_000 // price must stay down this long after the crash
const DUST_USD = 1 // same rule as priceSamplesFromTrades in @sonar/shared
const BEFORE_MS = 4 * 60_000
const AFTER_MS = 90_000

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)

async function getJson(url) {
  const res = await fetch(url, { headers: { accept: 'application/json' } })
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  return res.json()
}

/** Busy Solana pools that are already falling right now. */
async function candidates() {
  const found = new Map()
  const paths = [
    '/networks/solana/trending_pools?duration=5m',
    '/networks/solana/trending_pools?duration=1h',
    '/networks/solana/new_pools',
  ]
  for (const path of paths) {
    for (const page of [1, 2]) {
      const sep = path.includes('?') ? '&' : '?'
      const res = await getJson(`${GT}${path}${sep}page=${page}`).catch(() => ({ data: [] }))
      for (const p of res.data) {
        const a = p.attributes
        const ch = a.price_change_percentage ?? {}
        const recent = Math.min(...['m5', 'm15', 'm30'].map((k) => Number(ch[k])).filter(Number.isFinite))
        const reserve = Number(a.reserve_in_usd)
        const tx5m = (a.transactions?.m5?.buys ?? 0) + (a.transactions?.m5?.sells ?? 0)
        if (reserve >= 5_000 && tx5m >= 20 && recent <= -10) {
          found.set(a.address, {
            pool: a.address,
            name: a.name,
            mint: p.relationships.base_token.data.id.replace(/^solana_/, ''),
            reserveUsd: reserve,
            recent,
          })
        }
      }
      await sleep(2_100) // public API: ~30 calls/min
    }
  }
  return [...found.values()].sort((a, b) => a.recent - b.recent).slice(0, MAX_POOLS)
}

function median(values) {
  const s = [...values].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/** Typical price over time: median of the last MEDIAN_OF real (non-dust) trades. */
function typicalPrices(trades) {
  const real = trades.filter((t) => t.priceUsd > 0 && t.volumeUsd >= DUST_USD).sort((a, b) => a.timestamp - b.timestamp)
  return real.slice(MEDIAN_OF - 1).map((t, i) => ({
    t: t.timestamp,
    p: median(real.slice(i, i + MEDIAN_OF).map((x) => x.priceUsd)),
  }))
}

/** A crash that has really happened: -25% within 5 min, enough lead-up, and still down 30 s later. */
function findCrash(trades) {
  const series = typicalPrices(trades)
  if (series.length < 10) return null
  const first = series[0].t
  const last = series[series.length - 1]
  for (let i = 0; i < series.length; i++) {
    const now = series[i]
    if (now.t - first < MIN_LEAD_MS) continue
    let peak = now
    for (let j = i; j >= 0 && series[j].t >= now.t - WINDOW_MS; j--) if (series[j].p > peak.p) peak = series[j]
    const drop = (peak.p - now.p) / peak.p
    if (drop < CRASH_SHARE) continue
    if (last.t < now.t + SUSTAIN_MS) return null // not enough "after" yet: keep listening
    const after = series.filter((s) => s.t > now.t && s.t <= now.t + SUSTAIN_MS)
    const stayedDown = after.length > 0 && after.every((s) => (peak.p - s.p) / peak.p >= CRASH_SHARE * 0.8)
    if (stayedDown) return { at: now.t, drop, peakAt: peak.t, peak: peak.p, low: now.p }
  }
  return null
}

function save(c, trades, crash) {
  const clip = trades
    .filter((t) => t.timestamp >= crash.at - BEFORE_MS && t.timestamp <= crash.at + AFTER_MS)
    .sort((a, b) => a.timestamp - b.timestamp)
  const symbol = c.name.split('/')[0].trim()
  const day = new Date(crash.at).toISOString().slice(0, 10)
  const replay = {
    label: 'Replay',
    description: `Real trades from ${c.name} on ${day}, recorded from CoinGecko.`,
    source: 'CoinGecko onchain trades via the Sonar proxy',
    recordedAt: new Date().toISOString(),
    pool: c.pool,
    mint: c.mint,
    symbol,
    // Liquidity when recorded (CoinGecko has no liquidity history), used to size single sells.
    liquidityUsd: c.reserveUsd,
    crashAt: crash.at,
    crash: { drop: crash.drop, peakAt: crash.peakAt, peakUsd: crash.peak, lowUsd: crash.low },
    trades: clip.map(({ id, txHash, kind, volumeUsd, timestamp, priceUsd }) => ({
      id,
      txHash,
      kind,
      volumeUsd,
      timestamp,
      priceUsd,
    })),
  }
  mkdirSync(outDir, { recursive: true })
  const file = join(outDir, `${symbol.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${day}.json`)
  writeFileSync(file, JSON.stringify(replay, null, 2) + '\n')
  log(`Saved ${clip.length} trades (${Math.round(crash.drop * 100)}% crash) to ${file}`)
}

async function main() {
  const end = Date.now() + RUN_MS
  const tradesByPool = new Map() // pool -> Map(trade id -> trade)
  let pools = []
  let refreshedAt = 0
  while (Date.now() < end) {
    if (Date.now() - refreshedAt > REFRESH_CANDIDATES_MS) {
      const fresh = await candidates()
      const keep = pools.filter((p) => (tradesByPool.get(p.pool)?.size ?? 0) > 0)
      pools = [...new Map([...keep, ...fresh].map((p) => [p.pool, p])).values()].slice(0, MAX_POOLS * 2)
      refreshedAt = Date.now()
      log(`watching ${pools.length} pools: ${pools.map((p) => `${p.name} (${Math.round(p.recent)}%)`).join(', ')}`)
    }
    for (const c of pools) {
      const res = await getJson(`${PROXY}/pool/${c.pool}/trades?token=${c.mint}`).catch(() => null)
      if (!res) continue
      const known = tradesByPool.get(c.pool) ?? new Map()
      for (const t of res.trades) known.set(t.id, t)
      tradesByPool.set(c.pool, known)
      const crash = findCrash([...known.values()])
      if (crash) {
        save(c, [...known.values()], crash)
        return
      }
    }
    await sleep(POLL_MS)
  }
  log('No dump met the bar in this run. Run it again later.')
  process.exitCode = 1
}

main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
