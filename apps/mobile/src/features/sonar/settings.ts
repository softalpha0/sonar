import { useStore } from '@nanostores/react'
import { atom } from 'nanostores'
import { createMMKV } from 'react-native-mmkv'

/**
 * App-wide Sonar settings, saved on the phone (MMKV, already used by the template).
 * `muted` silences every sound AND every vibration Sonar makes (AGENTS.md: haptics respect a global mute).
 */
const storage = createMMKV({ id: 'sonar-settings' })
const MUTED_KEY = 'muted'

export const $muted = atom<boolean>(storage.getBoolean(MUTED_KEY) ?? false)
$muted.listen((value) => storage.set(MUTED_KEY, value))

export function setMuted(value: boolean) {
  $muted.set(value)
}

export function useMuted() {
  return useStore($muted)
}
