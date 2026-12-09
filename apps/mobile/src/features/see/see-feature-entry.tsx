import { useIsFocused } from 'expo-router'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'

import { SeePriceMode } from '@/features/see/ui/see-price-mode'
import { SeeTokenMode } from '@/features/see/ui/see-token-mode'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { CoinGeckoAttribution } from '@/features/sonar/ui/coingecko-attribution'

type Mode = 'token' | 'price'

const MODES: { id: Mode; label: string; title: string; hint: string }[] = [
  {
    id: 'token',
    label: 'Token',
    title: 'Scan before you buy',
    hint: 'Scan a token QR code or paste its address to get a safety report.',
  },
  {
    id: 'price',
    label: 'Price',
    title: 'See prices in SOL',
    hint: 'Photograph a price in any currency to see it in SOL, and what it would be worth if it had gone into SOL earlier.',
  },
]

/** See: point the camera at things. Token mode checks a token; Price mode turns a price in any currency into SOL. */
export function SeeFeatureEntry() {
  const focused = useIsFocused()
  const [mode, setMode] = useState<Mode>('token')
  const m = MODES.find((x) => x.id === mode)!
  return (
    <ShellUiPage>
      <View className="flex-row rounded-full bg-neutral-900 p-1">
        {MODES.map((x) => (
          <Pressable
            key={x.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === x.id }}
            className={`flex-1 items-center rounded-full py-2 ${mode === x.id ? 'bg-sky-600' : ''}`}
            onPress={() => setMode(x.id)}
          >
            <Text className="font-semibold text-white">{x.label}</Text>
          </Pressable>
        ))}
      </View>
      <View className="gap-1">
        <Text className="text-lg font-semibold text-white">{m.title}</Text>
        <Text className="text-sm text-neutral-400">{m.hint}</Text>
      </View>
      {mode === 'token' ? <SeeTokenMode active={focused} /> : <SeePriceMode active={focused} />}
      <CoinGeckoAttribution />
    </ShellUiPage>
  )
}
