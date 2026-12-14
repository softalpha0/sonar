import Ionicons from '@expo/vector-icons/Ionicons'
import { formatPct, formatUsd, formatUsdCompact } from '@sonar/shared'
import { useQuery } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useRouter, type Href } from 'expo-router'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { proxy } from '@/features/sonar/proxy'
import { CoinGeckoAttribution } from '@/features/sonar/ui/coingecko-attribution'
import { ellipsify } from '@/features/wallet/util/ellipsify'

const SENSES: { href: Href; icon: keyof typeof Ionicons.glyphMap; title: string; text: string; color: string }[] = [
  {
    href: '/feel',
    icon: 'pulse',
    title: 'Feel',
    text: 'Hear and feel live trades on a token.',
    color: '#0EA5E9',
  },
  {
    href: '/see',
    icon: 'scan',
    title: 'See',
    text: 'Scan a token before you buy, or any price to see it in SOL.',
    color: '#22C55E',
  },
  {
    href: '/wake',
    icon: 'alarm',
    title: 'Wake',
    text: 'Get woken up when a token dumps.',
    color: '#F97316',
  },
]

/** Home: the three senses and what is hot on Solana right now. */
export function HomeFeature() {
  const router = useRouter()
  const { account } = useMobileWallet()
  const hot = useQuery({ queryKey: ['hot'], queryFn: proxy.hot, staleTime: 60_000 })
  // Uniwind only styles React Native's own components, so the safe-area spacing comes from this hook
  // on a plain View (a SafeAreaView ignored className and Home collapsed to a blank screen).
  const insets = useSafeAreaInsets()

  return (
    <View className="flex-1 bg-black" style={{ paddingTop: insets.top }}>
      <ShellUiPage>
        <View className="gap-1 pt-2">
          <Text className="text-3xl font-bold text-white">Sonar</Text>
          <Text className="text-base text-neutral-400">Your phone pings back what the market is doing.</Text>
        </View>

        <Pressable
          accessibilityRole="button"
          className="flex-row items-center gap-2 self-start rounded-full bg-neutral-900 px-3 py-2"
          onPress={() => router.navigate('/wallet')}
        >
          <View className={`h-2 w-2 rounded-full ${account ? 'bg-green-500' : 'bg-neutral-500'}`} />
          <Text className="text-sm text-neutral-200">
            {account ? `Wallet ${ellipsify(account.address)}` : 'No wallet connected'}
          </Text>
        </Pressable>

        <View className="gap-3">
          {SENSES.map((s) => (
            <Pressable
              accessibilityRole="button"
              className="flex-row items-center gap-4 rounded-3xl bg-neutral-900 p-5 active:opacity-80"
              key={s.title}
              onPress={() => router.navigate(s.href)}
            >
              <View
                className="h-14 w-14 items-center justify-center rounded-2xl"
                style={{ backgroundColor: `${s.color}26` }}
              >
                <Ionicons color={s.color} name={s.icon} size={30} />
              </View>
              <View className="flex-1">
                <Text className="text-xl font-bold text-white">{s.title}</Text>
                <Text className="text-sm text-neutral-400">{s.text}</Text>
              </View>
              <Ionicons color="#525252" name="chevron-forward" size={20} />
            </Pressable>
          ))}
        </View>

        <View className="gap-2">
          <Text className="text-lg font-bold text-white">Hot now on Solana</Text>
          <Text className="text-xs text-neutral-400">
            Tap a token for its page. Press and hold for its safety report.
          </Text>
          {hot.isLoading ? (
            <ActivityIndicator className="py-6" />
          ) : hot.error ? (
            <Text className="py-4 text-neutral-400">{"Can't load hot tokens right now. Check your connection."}</Text>
          ) : (
            <View className="overflow-hidden rounded-2xl bg-neutral-900">
              {hot.data?.pools.slice(0, 5).map((p) =>
                p.mint ? (
                  <Pressable
                    accessibilityRole="button"
                    className="flex-row items-center gap-3 border-b border-neutral-800 px-4 py-3 active:bg-neutral-800"
                    key={p.address}
                    onLongPress={() => router.navigate({ pathname: '/feel/report', params: { mint: p.mint! } })}
                    onPress={() => router.navigate({ pathname: '/feel/token', params: { mint: p.mint! } })}
                  >
                    <View className="flex-1">
                      <Text className="font-semibold text-white" numberOfLines={1}>
                        {p.name ?? p.mint}
                      </Text>
                      <Text className="text-xs text-neutral-400" numberOfLines={1}>
                        1 h volume {p.volumeH1Usd != null ? formatUsdCompact(p.volumeH1Usd) : 'unknown'}
                      </Text>
                    </View>
                    <View className="items-end">
                      <Text className="text-white">{p.priceUsd != null ? formatUsd(p.priceUsd) : '—'}</Text>
                      {p.priceChangeH1Pct != null ? (
                        <Text className={`text-xs ${p.priceChangeH1Pct >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                          {formatPct(p.priceChangeH1Pct, 1)} 1 h
                        </Text>
                      ) : null}
                    </View>
                    <Ionicons color="#0EA5E9" name="pulse" size={18} />
                  </Pressable>
                ) : null,
              )}
            </View>
          )}
          <Text className="text-xs text-neutral-500">Tap one to feel it. Honeypots are filtered out.</Text>
        </View>

        <CoinGeckoAttribution />
      </ShellUiPage>
    </View>
  )
}
