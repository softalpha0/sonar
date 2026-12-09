import { useStore } from '@nanostores/react'
import {
  CURRENCIES,
  describeFiatInSol,
  fiatInSol,
  formatFiat,
  parsePriceAmounts,
  type PriceAmount,
  USDC_MINT,
} from '@sonar/shared'
import { useQuery } from '@tanstack/react-query'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { Button } from 'heroui-native/button'
import { Input } from 'heroui-native/input'
import { useRef, useState } from 'react'
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, View } from 'react-native'

import { proxy } from '@/features/sonar/proxy'
import { $priceCurrency, setPriceCurrency } from '@/features/sonar/settings'
import { SwapSheet } from '@/features/swap/swap-sheet'
import { ocrAvailable, recognizeText } from '@/modules/sonar-ocr'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const PRESETS = [
  { id: '1m', label: '1 month ago', months: 1 },
  { id: '6m', label: '6 months ago', months: 6 },
  { id: '1y', label: '1 year ago', months: 12 },
  { id: '3y', label: '3 years ago', months: 36 },
] as const
type PresetId = (typeof PRESETS)[number]['id']

/** A past date as YYYY-MM-DD (for CoinGecko) and "8 Dec 2025" (for people). */
function pastDate(today: Date, months: number) {
  const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - months, today.getUTCDate()))
  return {
    iso: d.toISOString().slice(0, 10),
    label: `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`,
  }
}

/** Distinct amounts, best first, at most six chips. */
function chipsFrom(found: PriceAmount[]): PriceAmount[] {
  const seen = new Set<string>()
  return found
    .filter((a) => {
      const key = `${a.currency ?? ''}${a.amount}`
      return seen.has(key) ? false : (seen.add(key), true)
    })
    .slice(0, 6)
}

/** What was typed, as a number: "3,500" → 3500, "12,50" → 12.5, "$4.99" → 4.99. */
function parseTyped(text: string): number {
  let t = text.replace(/[^\d.,]/g, '')
  // A lone comma with 1–2 digits after it is a decimal comma; any other comma groups thousands.
  t = !t.includes('.') && /,\d{1,2}$/.test(t) ? t.replace(/,(?=\d{1,2}$)/, '.').replace(/,/g, '') : t.replace(/,/g, '')
  return Number(t)
}

/**
 * See → Price mode: photograph a price in any common currency, read it on the phone (ML Kit), and see
 * it in SOL today and what it would be worth now if that money had gone into SOL on a past date.
 * The currency comes from the sign in the photo ($, €, £, ₦, ₹ …) and can always be changed by hand.
 */
export function SeePriceMode({ active }: { active: boolean }) {
  const [permission, requestPermission] = useCameraPermissions()
  const camera = useRef<CameraView>(null)
  const [today] = useState(() => new Date())
  const [reading, setReading] = useState(false)
  const [chips, setChips] = useState<PriceAmount[]>([])
  const currency = useStore($priceCurrency)
  const [amountText, setAmountText] = useState('')
  const [preset, setPreset] = useState<PresetId>('1y')
  const [note, setNote] = useState<string | null>(
    ocrAvailable ? null : 'Photo reading is not in this build. Type the amount below.',
  )
  const [buying, setBuying] = useState(false)

  const date = pastDate(today, PRESETS.find((p) => p.id === preset)!.months)
  const amount = parseTyped(amountText)
  const validAmount = Number.isFinite(amount) && amount > 0

  const fx = useQuery({
    queryKey: ['fx-sol', currency, date.iso],
    queryFn: () => proxy.fxSol(currency, date.iso),
    staleTime: 60_000,
  })

  const pick = (a: PriceAmount) => {
    setAmountText(String(a.amount))
    if (a.currency) setPriceCurrency(a.currency)
  }

  async function capture() {
    if (!camera.current || reading) return
    setReading(true)
    setNote(null)
    try {
      const photo = await camera.current.takePictureAsync({ quality: 0.8 })
      if (!photo?.uri) throw new Error('The camera did not return a photo.')
      const found = chipsFrom(parsePriceAmounts(await recognizeText(photo.uri)))
      setChips(found)
      if (found[0]) pick(found[0])
      else setNote('No price found in that photo. Try closer, or type it below.')
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not read the photo.')
    } finally {
      setReading(false)
    }
  }

  // Only use rates for the currency on screen (a quick switch can briefly leave the old answer cached).
  const rates = fx.data?.currency === currency ? fx.data : null
  const result = validAmount && rates?.onDate ? fiatInSol(amount, rates.today.price, rates.onDate.price) : null
  const solUsd = rates?.today.usd ?? null
  // USDC to spend for this much SOL (USDC ≈ $1), rounded up to the cent.
  const usdc = result && solUsd ? Math.ceil(result.solToday * solUsd * 100) / 100 : null

  return (
    <View className="gap-4">
      <View className="aspect-[4/3] w-full overflow-hidden rounded-3xl bg-neutral-900">
        {!permission ? null : permission.granted ? (
          <>
            <CameraView active={active} facing="back" ref={camera} style={{ flex: 1 }} />
            <View pointerEvents="none" className="absolute inset-0 items-center justify-center">
              <View className="h-1/2 w-4/5 rounded-2xl border-4 border-white/70" />
            </View>
            {reading ? (
              <View className="absolute inset-0 items-center justify-center bg-black/50">
                <ActivityIndicator color="#fff" />
                <Text className="mt-2 text-white">Reading the price…</Text>
              </View>
            ) : null}
          </>
        ) : (
          <View className="flex-1 items-center justify-center gap-4 p-6">
            <Text className="text-center text-base text-neutral-300">
              Point your camera at a price ($4.99 coffee, ₦3,500 suya, €20 fuel) to see it in SOL.
            </Text>
            {permission.canAskAgain ? (
              <Button onPress={() => void requestPermission()}>
                <Button.Label>Allow camera</Button.Label>
              </Button>
            ) : (
              <Button variant="outline" onPress={() => void Linking.openSettings()}>
                <Button.Label>Open settings to allow the camera</Button.Label>
              </Button>
            )}
          </View>
        )}
      </View>

      {permission?.granted && ocrAvailable ? (
        <Button isDisabled={reading} size="lg" onPress={() => void capture()}>
          <Button.Label>{reading ? 'Reading…' : 'Read the price'}</Button.Label>
        </Button>
      ) : null}

      {chips.length > 1 ? (
        <View className="gap-2">
          <Text className="text-xs font-semibold uppercase tracking-wider text-neutral-400">Found in the photo</Text>
          <View className="flex-row flex-wrap gap-2">
            {chips.map((c) => (
              <Pressable
                key={`${c.currency ?? ''}${c.amount}`}
                accessibilityRole="button"
                className={`rounded-full px-4 py-2 ${String(c.amount) === amountText ? 'bg-sky-600' : 'bg-neutral-800'}`}
                onPress={() => pick(c)}
              >
                <Text className="text-white">{formatFiat(c.amount, c.currency ?? currency)}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      <View className="gap-2">
        <Text className="text-xs font-semibold uppercase tracking-wider text-neutral-400">Currency</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
          {CURRENCIES.map((c) => (
            <Pressable
              key={c.code}
              accessibilityLabel={c.name}
              accessibilityRole="button"
              className={`rounded-full px-4 py-2 ${currency === c.code ? 'bg-sky-600' : 'bg-neutral-800'}`}
              onPress={() => setPriceCurrency(c.code)}
            >
              <Text className="text-sm text-white">
                {c.symbol} {c.code.toUpperCase()}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      <View className="gap-2">
        <Text className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
          Amount in {currency.toUpperCase()}
        </Text>
        <Input keyboardType="decimal-pad" onChangeText={setAmountText} placeholder="25" value={amountText} />
      </View>

      <View className="gap-2">
        <Text className="text-xs font-semibold uppercase tracking-wider text-neutral-400">Compare with</Text>
        <View className="flex-row flex-wrap gap-2">
          {PRESETS.map((p) => (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              className={`rounded-full px-4 py-2 ${preset === p.id ? 'bg-sky-600' : 'bg-neutral-800'}`}
              onPress={() => setPreset(p.id)}
            >
              <Text className="text-sm text-white">{p.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {note ? <Text className="text-sm text-amber-300">{note}</Text> : null}

      {validAmount ? (
        <View className="gap-3 rounded-2xl bg-neutral-900 p-4">
          {fx.isPending || (fx.data && !rates) ? (
            <Text className="text-neutral-400">Getting SOL prices…</Text>
          ) : fx.isError ? (
            <Text className="text-amber-400">Could not get SOL prices: {fx.error.message}</Text>
          ) : result ? (
            <>
              <Text className="text-lg text-white">{describeFiatInSol(result, currency, date.label)}</Text>
              <Text className="text-xs text-neutral-500">
                1 SOL = {formatFiat(rates!.today.price, currency)} today, {formatFiat(rates!.onDate!.price, currency)}{' '}
                on {date.label}. Past prices don&apos;t predict future ones.
              </Text>
              {usdc ? (
                <>
                  <Button onPress={() => setBuying(true)}>
                    <Button.Label>Buy {formatFiat(amount, currency)} of SOL</Button.Label>
                  </Button>
                  <Text className="text-xs text-neutral-500">
                    Pays about ${usdc.toFixed(2)} in USDC from your wallet. You confirm it in your wallet.
                  </Text>
                </>
              ) : null}
            </>
          ) : null}
        </View>
      ) : null}

      {usdc ? (
        <SwapSheet
          key={`usdc-${usdc}`}
          initialAmount={usdc.toFixed(2)}
          onClose={() => setBuying(false)}
          side="sell"
          token={{ mint: USDC_MINT, symbol: 'USDC', decimals: 6 }}
          visible={buying}
        />
      ) : null}
    </View>
  )
}
