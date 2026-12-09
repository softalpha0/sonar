import {
  computeHeat,
  delaySample,
  feedDelayMs,
  isQuiet,
  mergeTrades,
  tradeCue,
  type HeatState,
  type Trade,
} from '@sonar/shared'
import { useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'

import { proxy } from '@/features/sonar/proxy'
import { feelSound } from './feel-sound'

/** AGENTS.md 6.1: poll every 3–5 s. */
const POLL_MS = 4_000
const POLL_RETRY_MS = 8_000
const LIQUIDITY_MS = 30_000
/** Ask for trades a bit before the newest one we have; duplicates are dropped by id. */
const AFTER_MARGIN_MS = 60_000
const TICK_MS = 100
/** React state is refreshed at this rate; sound runs off refs at full speed. */
const UI_MS = 250
const QUIET_RECHECK_MS = 500

export interface FeelEngineState {
  status: 'idle' | 'loading' | 'live' | 'error'
  heat: HeatState | null
  /** True when there were no trades in the last minute (of playback time). */
  quiet: boolean
  /** How far behind real time playback runs, in ms. */
  delayMs: number
  liquidityUsd: number | null
  /** All known trades, oldest first (for the last-hour safety numbers). */
  trades: Trade[]
  /** Most recent trades already played, newest first. */
  recent: Trade[]
  error: string | null
}

const INITIAL: FeelEngineState = {
  status: 'idle',
  heat: null,
  quiet: true,
  delayMs: feedDelayMs([]),
  liquidityUsd: null,
  trades: [],
  recent: [],
  error: null,
}

/**
 * Drives Feel for one pool: polls trades, replays them `delayMs` behind real time, computes heat,
 * and plays clicks / pings / thuds. Stops when `active` is false or the app goes to the background.
 */
export function useFeelEngine({
  pool,
  mint,
  initialLiquidityUsd,
  active,
}: {
  pool: string | null
  mint: string | null
  initialLiquidityUsd: number | null
  active: boolean
}): FeelEngineState {
  const [state, setState] = useState<FeelEngineState>(INITIAL)
  const [foreground, setForeground] = useState(AppState.currentState === 'active')
  const initialLiquidity = useRef(initialLiquidityUsd)
  useEffect(() => {
    initialLiquidity.current = initialLiquidityUsd
  }, [initialLiquidityUsd])

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setForeground(s === 'active'))
    return () => sub.remove()
  }, [])

  const running = Boolean(pool && mint && active && foreground)

  useEffect(() => {
    // Paused (screen hidden, app in background, no token): keep the last numbers on screen.
    if (!running || !pool || !mint) return

    let cancelled = false
    const timers = new Set<ReturnType<typeof setTimeout>>()
    const later = (fn: () => void, ms: number) => {
      const t = setTimeout(() => {
        timers.delete(t)
        if (!cancelled) fn()
      }, ms)
      timers.add(t)
    }

    // Engine state lives in plain variables: sound needs it every few ms, React doesn't.
    let trades: Trade[] = []
    let pending: Trade[] = [] // new trades waiting for their playback time
    let recent: Trade[] = []
    const samples: number[] = []
    let delay = feedDelayMs(samples)
    let liquidity = initialLiquidity.current ?? 0
    let heat: HeatState | null = null
    let quiet = true
    let first = true
    let error: string | null = null
    let lastUi = 0

    feelSound.acquire()
    setState({ ...INITIAL, status: 'loading', liquidityUsd: initialLiquidity.current })

    const pushUi = (force = false) => {
      const now = Date.now()
      if (!force && now - lastUi < UI_MS) return
      lastUi = now
      setState({
        status: error && trades.length === 0 ? 'error' : first ? 'loading' : 'live',
        heat,
        quiet,
        delayMs: delay,
        liquidityUsd: liquidity || null,
        trades,
        recent,
        error,
      })
    }

    const poll = async () => {
      const newest = trades.length ? trades[trades.length - 1]!.timestamp : undefined
      try {
        const res = await proxy.trades(pool, mint, newest ? Math.max(0, newest - AFTER_MARGIN_MS) : undefined)
        if (cancelled) return
        const receivedAt = Date.now()
        const merged = mergeTrades(trades, res.trades)
        trades = merged.trades
        if (first) {
          // The first answer is the last 24 h of history: no cues for it, everything counts as played.
          first = false
          recent = trades.slice(-20).reverse()
        } else if (merged.added.length) {
          const sample = delaySample(receivedAt, merged.added)
          if (sample !== null) samples.push(sample)
          if (samples.length > 20) samples.shift()
          delay = feedDelayMs(samples)
          pending = [...pending, ...merged.added].sort((a, b) => a.timestamp - b.timestamp)
        }
        error = null
        pushUi(true)
        later(poll, POLL_MS)
      } catch (e) {
        if (cancelled) return
        error = e instanceof Error ? e.message : 'Could not load trades'
        pushUi(true)
        later(poll, POLL_RETRY_MS)
      }
    }

    const refreshLiquidity = async () => {
      try {
        const res = await proxy.liquidity(pool)
        if (!cancelled && res.reserveUsd) liquidity = res.reserveUsd
      } catch {
        // Keep the last known value; trades polling reports connection problems.
      }
      later(refreshLiquidity, LIQUIDITY_MS)
    }

    const tick = () => {
      const playhead = Date.now() - delay
      // Fire cues for trades whose moment has come.
      while (pending.length && pending[0]!.timestamp <= playhead) {
        const t = pending.shift()!
        recent = [t, ...recent].slice(0, 20)
        const cue = tradeCue(t, liquidity)
        if (cue === 'ping') feelSound.ping()
        else if (cue === 'thud') feelSound.thud()
      }
      // Only trades already "played" count toward heat.
      const played = pending.length ? trades.filter((t) => t.timestamp <= playhead) : trades
      heat = computeHeat(played, liquidity, playhead)
      quiet = isQuiet(played, playhead)
      pushUi()
      later(tick, TICK_MS)
    }

    const clickLoop = () => {
      if (first || quiet || !heat || heat.clickRate <= 0) {
        later(clickLoop, QUIET_RECHECK_MS)
        return
      }
      feelSound.click(heat.pitch)
      later(clickLoop, 1000 / heat.clickRate)
    }

    poll()
    refreshLiquidity()
    tick()
    clickLoop()

    return () => {
      cancelled = true
      timers.forEach(clearTimeout)
      feelSound.stop()
      feelSound.release()
    }
  }, [running, pool, mint])

  return state
}
