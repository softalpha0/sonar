import { isSolanaAddress } from '@sonar/shared'
import { useQuery } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useFocusEffect, useIsFocused, useLocalSearchParams } from 'expo-router'
import { Button } from 'heroui-native/button'
import { useCallback, useState } from 'react'
import { ActivityIndicator, BackHandler, Pressable, Text, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'

import { useFeelEngine } from '@/features/feel/data-access/use-feel-engine'
import { FeelLive } from '@/features/feel/ui/feel-live'
import { FeelPicker } from '@/features/feel/ui/feel-picker'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { proxy } from '@/features/sonar/proxy'
import { CoinGeckoAttribution } from '@/features/sonar/ui/coingecko-attribution'

/**
 * Feel: pick a Solana token, then hear and feel its live trades.
 * Open with /feel?mint=<address> to jump straight to a token (used by See → "Feel it first").
 */
export function FeelFeatureEntry() {
  const params = useLocalSearchParams<{ mint?: string }>()
  const paramMint = params.mint && isSolanaAddress(params.mint) ? params.mint : null
  // undefined = nothing picked on this screen yet, so follow the route param.
  const [picked, setPicked] = useState<string | null | undefined>(undefined)
  const mint = picked === undefined ? paramMint : picked

  const { account } = useMobileWallet()
  const focused = useIsFocused()

  const token = useQuery({
    queryKey: ['token', mint],
    queryFn: () => proxy.token(mint!),
    enabled: Boolean(mint),
    refetchInterval: 30_000,
  })
  const pool = token.data?.mainPool?.address ?? null

  const ohlcv = useQuery({
    queryKey: ['ohlcv', pool, mint],
    queryFn: () => proxy.ohlcv(pool!, mint!),
    enabled: Boolean(pool && mint),
    refetchInterval: 60_000,
  })

  const engine = useFeelEngine({
    pool,
    mint,
    initialLiquidityUsd: token.data?.mainPool?.reserveUsd ?? null,
    active: focused,
  })

  // Back to the picker. Clearing the mint also stops the engine (no pool → not running), which
  // cancels the clicks, vibration and polling for the old token.
  const pickAnother = useCallback(() => setPicked(null), [])

  // Android back button / gesture on a token goes back to the picker instead of leaving the app.
  useFocusEffect(
    useCallback(() => {
      if (!mint) return
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        pickAnother()
        return true
      })
      return () => sub.remove()
    }, [mint, pickAnother]),
  )

  return (
    <ShellUiPage>
      {!mint ? <FeelPicker owner={account?.address} onPick={setPicked} /> : <BackToTokens onPress={pickAnother} />}
      {!mint ? null : token.isLoading ? (
        <View className="items-center gap-3 py-16">
          <ActivityIndicator />
          <Text className="text-neutral-400">Loading token…</Text>
        </View>
      ) : token.error ? (
        <Problem
          text={
            (token.error as Error).message === 'Not found on CoinGecko'
              ? "CoinGecko doesn't know this token on Solana."
              : (token.error as Error).message
          }
          onPress={pickAnother}
        />
      ) : token.data && !token.data.mainPool ? (
        <Problem text="This token has no trading pool on Solana, so there is nothing to feel." onPress={pickAnother} />
      ) : token.data ? (
        <FeelLive candles={ohlcv.data?.candles ?? []} engine={engine} onChange={pickAnother} token={token.data} />
      ) : null}
      <CoinGeckoAttribution />
    </ShellUiPage>
  )
}

function BackToTokens({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityLabel="Back to tokens"
      accessibilityRole="button"
      className="-ml-1 flex-row items-center self-start py-2 pr-4"
      hitSlop={8}
      onPress={onPress}
    >
      <Ionicons color="#38BDF8" name="chevron-back" size={22} />
      <Text className="text-base font-semibold text-sky-400">Tokens</Text>
    </Pressable>
  )
}

function Problem({ text, onPress }: { text: string; onPress: () => void }) {
  return (
    <View className="items-center gap-4 py-16">
      <Text className="text-center text-base text-neutral-300">{text}</Text>
      <Button variant="outline" onPress={onPress}>
        <Button.Label>Pick another token</Button.Label>
      </Button>
    </View>
  )
}
