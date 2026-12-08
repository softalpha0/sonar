import Ionicons from '@expo/vector-icons/Ionicons'
import { useStore } from '@nanostores/react'
import { useQuery } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { Button } from 'heroui-native/button'
import { useEffect, useState } from 'react'
import { Text, Vibration, View } from 'react-native'

import { proxy } from '@/features/sonar/proxy'
import { $muted } from '@/features/sonar/settings'
import { SwapSheet } from '@/features/swap/swap-sheet'
import { $activeAlarm, clearAlarm } from '@/features/wake/data-access/wake-alarm'

/**
 * Full-screen alarm: what happened, and two big choices. Opened over the lock screen by the
 * full-screen intent, or by tapping the alarm notification.
 */
export function AlarmScreen() {
  const router = useRouter()
  const alarm = useStore($activeAlarm)
  const [selling, setSelling] = useState(false)

  const token = useQuery({
    queryKey: ['token', alarm?.mint],
    queryFn: () => proxy.token(alarm!.mint),
    enabled: Boolean(alarm?.mint),
  })

  // Keep buzzing until handled (respects the global mute, like every Sonar vibration).
  useEffect(() => {
    if (!alarm || $muted.get()) return
    Vibration.vibrate([0, 700, 500], true)
    return () => Vibration.cancel()
  }, [alarm])

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/wake'))

  if (!alarm) {
    return (
      <View className="flex-1 items-center justify-center gap-4 bg-black p-6">
        <Text className="text-lg text-neutral-300">No alarm right now.</Text>
        <Button variant="outline" onPress={leave}>
          <Button.Label>Back</Button.Label>
        </Button>
      </View>
    )
  }

  async function snooze() {
    Vibration.cancel()
    await clearAlarm()
    leave()
  }

  return (
    <View className="flex-1 justify-between bg-red-700 px-6 pb-12 pt-20">
      <View className="items-center gap-4">
        {alarm.replay ? (
          <View className="rounded-full bg-black/40 px-4 py-1">
            <Text className="text-sm font-bold uppercase tracking-widest text-white">Replay · recorded data</Text>
          </View>
        ) : null}
        <Ionicons color="#FFFFFF" name="warning" size={72} />
        <Text className="text-center text-4xl font-bold text-white">{alarm.title ?? `${alarm.symbol} is dumping`}</Text>
        <Text className="text-center text-xl text-white">{alarm.message}</Text>
        <Text className="text-sm text-red-100">{new Date(alarm.at).toLocaleTimeString()}</Text>
      </View>

      <View className="gap-4">
        {alarm.mint ? (
          <Button className="bg-white" size="lg" onPress={() => setSelling(true)}>
            <Button.Label className="text-red-700">Exit now</Button.Label>
          </Button>
        ) : null}
        <Button className="border-white" size="lg" variant="outline" onPress={() => void snooze()}>
          <Button.Label className="text-white">Snooze 10 min</Button.Label>
        </Button>
        {alarm.mint ? (
          <Text className="text-center text-xs text-red-100">
            Exit now opens a sell for {alarm.symbol}. You still confirm it in your wallet. This is data, not advice.
          </Text>
        ) : null}
      </View>

      <SwapSheet
        onClose={() => {
          setSelling(false)
          Vibration.cancel()
          void clearAlarm()
        }}
        side="sell"
        token={{ mint: alarm.mint, symbol: alarm.symbol, decimals: token.data?.decimals ?? null }}
        visible={selling}
      />
    </View>
  )
}
