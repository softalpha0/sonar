import type { Trade } from '@sonar/shared'

/**
 * Recorded real dumps for "Replay a real dump". Each file is real CoinGecko trade data captured by
 * scripts/record-replay.mjs, and packages/shared/test/replay.test.ts proves the dump engine fires on it.
 */
export interface ReplayFile {
  label: 'Replay'
  description: string
  source: string
  recordedAt: string
  pool: string
  mint: string
  symbol: string
  liquidityUsd: number
  crashAt: number
  trades: Trade[]
}

export interface Replay {
  id: string
  title: string
  /** Playback speed: recorded minutes play this many times faster, so the demo stays short. */
  speed: number
  data: ReplayFile
}

export const REPLAYS: Replay[] = [
  {
    id: 'jim-2026-12-08',
    title: 'jim / SOL, 8 Dec 2026',
    speed: 3,
    data: require('@/assets/replays/jim-2026-12-08.json') as ReplayFile,
  },
]

export function replayDurationMs(replay: Replay): number {
  const t = replay.data.trades
  return t.length ? (t[t.length - 1]!.timestamp - t[0]!.timestamp) / replay.speed : 0
}
