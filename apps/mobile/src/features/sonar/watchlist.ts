import { useStore } from '@nanostores/react'
import type { DumpSensitivity } from '@sonar/shared'
import { atom } from 'nanostores'
import { createMMKV } from 'react-native-mmkv'

/**
 * Tokens the user watches for dumps (Wake). Saved on the phone. Added from the Report screen
 * ("Watch") or from Wake itself.
 */
export interface WatchedToken {
  mint: string
  symbol: string
  /** Main pool at the time it was added; Wake refreshes it if it disappears. */
  pool: string
  sensitivity: DumpSensitivity
  addedAt: number
}

/** Free limit; Seeker holders may get more later (AGENTS.md phase 7). */
export const MAX_WATCHED = 5

const storage = createMMKV({ id: 'sonar-watchlist' })
const KEY = 'tokens'

function load(): WatchedToken[] {
  try {
    const raw = storage.getString(KEY)
    const parsed = raw ? (JSON.parse(raw) as WatchedToken[]) : []
    return Array.isArray(parsed) ? parsed.filter((t) => t && t.mint && t.pool) : []
  } catch {
    return []
  }
}

export const $watchlist = atom<WatchedToken[]>(load())
$watchlist.listen((list) => storage.set(KEY, JSON.stringify(list)))

export function isWatched(mint: string): boolean {
  return $watchlist.get().some((t) => t.mint === mint)
}

/** Returns false when the list is full. Re-adding a token updates its pool and symbol. */
export function watchToken(token: Omit<WatchedToken, 'addedAt' | 'sensitivity'> & { sensitivity?: DumpSensitivity }) {
  const list = $watchlist.get()
  const existing = list.find((t) => t.mint === token.mint)
  if (existing) {
    $watchlist.set(list.map((t) => (t.mint === token.mint ? { ...t, symbol: token.symbol, pool: token.pool } : t)))
    return true
  }
  if (list.length >= MAX_WATCHED) return false
  $watchlist.set([...list, { ...token, sensitivity: token.sensitivity ?? 'medium', addedAt: Date.now() }])
  return true
}

export function unwatchToken(mint: string) {
  $watchlist.set($watchlist.get().filter((t) => t.mint !== mint))
}

export function setSensitivity(mint: string, sensitivity: DumpSensitivity) {
  $watchlist.set($watchlist.get().map((t) => (t.mint === mint ? { ...t, sensitivity } : t)))
}

export function useWatchlist() {
  return useStore($watchlist)
}
