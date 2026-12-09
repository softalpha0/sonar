import notifee, { AndroidForegroundServiceType } from '@notifee/react-native'
import {
  canFireAlarm,
  detectDumps,
  DUMP_SENSITIVITY,
  mergeTrades,
  priceSamplesFromTrades,
  type Sample,
  type Trade,
} from '@sonar/shared'
import { atom } from 'nanostores'

import { proxy } from '@/features/sonar/proxy'
import { $watchlist, type WatchedToken } from '@/features/sonar/watchlist'
import { ensureChannels, fireAlarm, SERVICE_CHANNEL } from './wake-alarm'
import { replayDurationMs, type Replay } from './replays'

/**
 * Wake runs inside an Android foreground service (Notifee), so it keeps going with the screen off
 * and the app in the background. Two jobs share it: watching the watchlist for dumps, and playing
 * a Replay. The service stops when neither is running.
 */

const SERVICE_NOTIFICATION_ID = 'wake-service'
const TRADES_MS = 15_000
const LIQUIDITY_MS = 30_000
const REPLAY_TICK_MS = 250
const KEEP_SAMPLES_MS = 15 * 60_000

export interface WakeStatus {
  watching: boolean
  /** Per token: last successful check and last problem, for the Wake screen. */
  tokens: Record<string, { checkedAt?: number; error?: string }>
  replay: { id: string; title: string; elapsedMs: number; durationMs: number } | null
}

export const $wakeStatus = atom<WakeStatus>({ watching: false, tokens: {}, replay: null })

interface TokenState {
  trades: Trade[]
  liquidity: Sample[]
  liquidityUsd: number
  lastTradesAt: number
  lastLiquidityAt: number
}

let watching = false
let replayRun: { replay: Replay; startedAt: number; fed: number } | null = null
let resolveService: (() => void) | null = null
let loopTimer: ReturnType<typeof setTimeout> | null = null
const tokenState = new Map<string, TokenState>()
const lastFired = new Map<string, number>()

/** Call once at app start, outside React (index.js). */
export function registerWakeService() {
  notifee.registerForegroundService(
    () =>
      new Promise<void>((resolve) => {
        resolveService = resolve
        scheduleLoop(0)
      }),
  )
}

function setStatus(patch: Partial<WakeStatus>) {
  $wakeStatus.set({ ...$wakeStatus.get(), ...patch })
}

function setTokenStatus(mint: string, patch: { checkedAt?: number; error?: string }) {
  const s = $wakeStatus.get()
  setStatus({ tokens: { ...s.tokens, [mint]: { ...s.tokens[mint], ...patch } } })
}

async function showServiceNotification() {
  await ensureChannels()
  const list = $watchlist.get()
  const body = replayRun
    ? `Replay: playing recorded trades from ${replayRun.replay.title} (${replayRun.replay.speed}x speed)`
    : `Watching ${list.length} token${list.length === 1 ? '' : 's'} for dumps`
  await notifee.displayNotification({
    id: SERVICE_NOTIFICATION_ID,
    title: replayRun ? 'Sonar Replay' : 'Sonar Wake is on',
    body,
    android: {
      channelId: SERVICE_CHANNEL,
      asForegroundService: true,
      foregroundServiceTypes: [AndroidForegroundServiceType.FOREGROUND_SERVICE_TYPE_SPECIAL_USE],
      ongoing: true,
      pressAction: { id: 'default', launchActivity: 'default' },
    },
  })
}

async function stopIfIdle() {
  if (watching || replayRun) {
    await showServiceNotification()
    return
  }
  if (loopTimer) clearTimeout(loopTimer)
  loopTimer = null
  await notifee.stopForegroundService().catch(() => undefined)
  resolveService?.()
  resolveService = null
}

export async function startWatching() {
  if ($watchlist.get().length === 0) throw new Error('Add a token to watch first (See → Report → Watch).')
  watching = true
  setStatus({ watching: true })
  try {
    await showServiceNotification()
  } catch (e) {
    watching = false
    setStatus({ watching: false })
    throw e
  }
}

export async function stopWatching() {
  watching = false
  tokenState.clear()
  setStatus({ watching: false, tokens: {} })
  await stopIfIdle()
}

/** Play a recorded dump through the same detector as live watching. Ends by ringing the alarm. */
export async function startReplay(replay: Replay) {
  replayRun = { replay, startedAt: Date.now(), fed: 0 }
  setStatus({ replay: { id: replay.id, title: replay.title, elapsedMs: 0, durationMs: replayDurationMs(replay) } })
  try {
    await showServiceNotification()
  } catch (e) {
    replayRun = null
    setStatus({ replay: null })
    throw e
  }
}

export async function stopReplay() {
  replayRun = null
  setStatus({ replay: null })
  await stopIfIdle()
}

function scheduleLoop(ms: number) {
  if (loopTimer) clearTimeout(loopTimer)
  loopTimer = setTimeout(() => {
    loop().catch(() => undefined)
  }, ms)
}

async function loop() {
  if (!watching && !replayRun) return
  if (replayRun) await replayTick()
  if (watching) await watchTick()
  scheduleLoop(REPLAY_TICK_MS)
}

async function watchTick() {
  const now = Date.now()
  for (const token of $watchlist.get()) {
    const st = tokenState.get(token.mint) ?? {
      trades: [],
      liquidity: [],
      liquidityUsd: 0,
      lastTradesAt: 0,
      lastLiquidityAt: 0,
    }
    tokenState.set(token.mint, st)
    try {
      if (now - st.lastLiquidityAt >= LIQUIDITY_MS) {
        st.lastLiquidityAt = now
        const liq = await proxy.liquidity(token.pool)
        if (liq.reserveUsd) {
          st.liquidityUsd = liq.reserveUsd
          st.liquidity = [...st.liquidity, { t: now, value: liq.reserveUsd }].filter(
            (s) => s.t >= now - KEEP_SAMPLES_MS,
          )
        }
      }
      if (now - st.lastTradesAt >= TRADES_MS) {
        st.lastTradesAt = now
        const newest = st.trades.length ? st.trades[st.trades.length - 1]!.timestamp - 60_000 : undefined
        const res = await proxy.trades(token.pool, token.mint, newest)
        st.trades = mergeTrades(st.trades, res.trades, 1_000).trades
        setTokenStatus(token.mint, { checkedAt: now, error: undefined })
        await checkToken(token, st, now)
      }
    } catch (e) {
      setTokenStatus(token.mint, { error: e instanceof Error ? e.message : 'Check failed' })
    }
  }
}

async function checkToken(token: WatchedToken, st: TokenState, now: number) {
  const config = DUMP_SENSITIVITY[token.sensitivity]
  if (!canFireAlarm(lastFired.get(token.mint), now, config)) return
  const events = detectDumps(
    {
      trades: st.trades,
      liquidity: st.liquidity,
      price: priceSamplesFromTrades(st.trades),
      liquidityUsd: st.liquidityUsd,
      nowMs: now,
    },
    config,
  )
  const worst = events.sort((a, b) => b.magnitude - a.magnitude)[0]
  if (!worst) return
  lastFired.set(token.mint, now)
  await fireAlarm({ mint: token.mint, symbol: token.symbol, message: worst.message, at: now, replay: false })
}

async function replayTick() {
  const run = replayRun
  if (!run) return
  const { replay } = run
  const trades = replay.data.trades
  const clipStart = trades[0]!.timestamp
  const elapsed = (Date.now() - run.startedAt) * replay.speed
  const virtualNow = clipStart + elapsed
  const seen = trades.filter((t) => t.timestamp <= virtualNow)
  setStatus({
    replay: {
      id: replay.id,
      title: replay.title,
      elapsedMs: elapsed / replay.speed,
      durationMs: replayDurationMs(replay),
    },
  })
  if (seen.length > run.fed) {
    run.fed = seen.length
    const events = detectDumps(
      {
        trades: seen,
        liquidity: [],
        price: priceSamplesFromTrades(seen),
        liquidityUsd: replay.data.liquidityUsd,
        nowMs: virtualNow,
      },
      DUMP_SENSITIVITY.medium,
    )
    const worst = events.sort((a, b) => b.magnitude - a.magnitude)[0]
    if (worst) {
      replayRun = null
      setStatus({ replay: null })
      await fireAlarm({
        mint: replay.data.mint,
        symbol: replay.data.symbol,
        message: worst.message,
        at: Date.now(),
        replay: true,
      })
      await stopIfIdle()
      return
    }
  }
  if (virtualNow > trades[trades.length - 1]!.timestamp) await stopReplay()
}
