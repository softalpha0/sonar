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

const PRICE_CURRENCY_KEY = 'price-currency'

/** Currency See → Price mode starts in: the last one used (or found in a photo). */
export const $priceCurrency = atom<string>(storage.getString(PRICE_CURRENCY_KEY) ?? 'usd')
$priceCurrency.listen((value) => storage.set(PRICE_CURRENCY_KEY, value))

export function setPriceCurrency(value: string) {
  $priceCurrency.set(value)
}

const ONBOARDED_KEY = 'onboarded'

/** Whether the first-run cards (and connect + sign in) have been done or skipped. */
export const $onboarded = atom<boolean>(storage.getBoolean(ONBOARDED_KEY) ?? false)
$onboarded.listen((value) => storage.set(ONBOARDED_KEY, value))

export function setOnboarded(value: boolean) {
  $onboarded.set(value)
}

export function useMuted() {
  return useStore($muted)
}
