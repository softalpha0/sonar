import notifee, { AuthorizationStatus } from '@notifee/react-native'
import { useStore } from '@nanostores/react'
import type { DumpSensitivity } from '@sonar/shared'
import { useRouter } from 'expo-router'
import { Button } from 'heroui-native/button'
import { useState } from 'react'
import { Linking, Pressable, Text, View } from 'react-native'

import { setSensitivity, unwatchToken, useWatchlist } from '@/features/sonar/watchlist'
import { fireAlarm } from '@/features/wake/data-access/wake-alarm'
import { REPLAYS } from '@/features/wake/data-access/replays'
import {
  $wakeStatus,
  startReplay,
  startWatching,
  stopReplay,
  stopWatching,
} from '@/features/wake/data-access/wake-service'

const SENSITIVITIES: { id: DumpSensitivity; label: string; hint: string }[] = [
  { id: 'low', label: 'Low', hint: '5% sell · 40% liquidity · 35% price' },
  { id: 'medium', label: 'Medium', hint: '3% sell · 30% liquidity · 25% price' },
  { id: 'high', label: 'High', hint: '2% sell · 20% liquidity · 15% price' },
]

/** Ask for notifications in context, the first time Wake needs them. */
async function ensureNotificationPermission(): Promise<boolean> {
  const settings = await notifee.requestPermission()
  return settings.authorizationStatus >= AuthorizationStatus.AUTHORIZED
}

export function WakeAlarms() {
  const router = useRouter()
  const list = useWatchlist()
  const status = useStore($wakeStatus)
  const [problem, setProblem] = useState<string | null>(null)

  async function toggleWatching() {
    setProblem(null)
    try {
      if (status.watching) {
        await stopWatching()
        return
      }
      if (!(await ensureNotificationPermission())) {
        setProblem('Sonar needs notifications to ring an alarm. Allow them in Settings.')
        return
      }
      await startWatching()
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Could not start watching.')
    }
  }

  async function replay() {
    setProblem(null)
    try {
      if (status.replay) {
        await stopReplay()
        return
      }
      if (!(await ensureNotificationPermission())) {
        setProblem('Sonar needs notifications to ring an alarm. Allow them in Settings.')
        return
      }
      await startReplay(REPLAYS[0]!)
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Could not start the Replay.')
    }
  }

  async function testAlarm() {
    setProblem(null)
    if (!(await ensureNotificationPermission())) {
      setProblem('Sonar needs notifications to ring an alarm. Allow them in Settings.')
      return
    }
    try {
      await fireAlarm({
        mint: '',
        symbol: 'Sonar',
        title: 'Test alarm',
        message: 'This is what a dump alarm looks like. No token is dumping.',
        at: Date.now(),
        replay: false,
      })
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Could not ring the test alarm.')
    }
  }

  return (
    <View className="gap-4">
      <Text className="text-xs font-semibold uppercase tracking-wider text-neutral-400">Alarms</Text>
      <Text className="text-sm text-neutral-400">
        Sonar watches these tokens in the background and rings a full-screen alarm on a big sell, a liquidity pull, or a
        fast crash. Keep the Sonar notification on while watching.
      </Text>

      {list.length === 0 ? (
        <View className="gap-3 rounded-2xl bg-neutral-900 p-4">
          <Text className="text-neutral-300">No tokens yet. Scan one in See, then tap Watch on its report.</Text>
          <Button variant="outline" onPress={() => router.navigate('/see')}>
            <Button.Label>Open See</Button.Label>
          </Button>
        </View>
      ) : (
        <View className="overflow-hidden rounded-2xl bg-neutral-900">
          {list.map((t) => {
            const ts = status.tokens[t.mint]
            return (
              <View key={t.mint} className="gap-2 border-b border-neutral-800 px-4 py-3">
                <View className="flex-row items-center justify-between">
                  <Text className="text-base font-semibold text-white">{t.symbol}</Text>
                  <Pressable accessibilityRole="button" hitSlop={10} onPress={() => unwatchToken(t.mint)}>
                    <Text className="text-sm text-red-400">Remove</Text>
                  </Pressable>
                </View>
                <View className="flex-row gap-2">
                  {SENSITIVITIES.map((s) => (
                    <Pressable
                      key={s.id}
                      accessibilityRole="button"
                      className={`flex-1 items-center rounded-full py-2 ${t.sensitivity === s.id ? 'bg-sky-600' : 'bg-neutral-800'}`}
                      onPress={() => setSensitivity(t.mint, s.id)}
                    >
                      <Text className="text-sm text-white">{s.label}</Text>
                    </Pressable>
                  ))}
                </View>
                <Text className="text-xs text-neutral-500">
                  {SENSITIVITIES.find((s) => s.id === t.sensitivity)?.hint}
                  {status.watching && ts?.checkedAt ? ` · checked ${new Date(ts.checkedAt).toLocaleTimeString()}` : ''}
                </Text>
                {ts?.error ? <Text className="text-xs text-amber-400">{ts.error}</Text> : null}
              </View>
            )
          })}
        </View>
      )}

      {list.length > 0 ? (
        <Button size="lg" variant={status.watching ? 'outline' : 'primary'} onPress={() => void toggleWatching()}>
          <Button.Label>{status.watching ? 'Stop watching' : 'Start watching'}</Button.Label>
        </Button>
      ) : null}

      <View className="gap-3 rounded-2xl bg-neutral-900 p-4">
        <Text className="text-base font-semibold text-white">Replay a real dump</Text>
        <Text className="text-sm text-neutral-400">
          Plays recorded trades from {REPLAYS[0]!.title} at {REPLAYS[0]!.speed}x speed through the same detector, so you
          can see and hear the alarm. Lock your phone after you start it. This is a Replay of real data, not a live
          token.
        </Text>
        {status.replay ? (
          <Text className="text-sm text-sky-400">
            Replay playing: {Math.round(status.replay.elapsedMs / 1000)} s of{' '}
            {Math.round(status.replay.durationMs / 1000)} s
          </Text>
        ) : null}
        <Button variant="outline" onPress={() => void replay()}>
          <Button.Label>{status.replay ? 'Stop Replay' : 'Start Replay'}</Button.Label>
        </Button>
      </View>

      <View className="flex-row gap-3">
        <Button className="flex-1" variant="outline" onPress={() => void testAlarm()}>
          <Button.Label>Test alarm</Button.Label>
        </Button>
        <Button className="flex-1" variant="outline" onPress={() => void Linking.openSettings()}>
          <Button.Label>Alarm settings</Button.Label>
        </Button>
      </View>
      <Text className="text-xs text-neutral-500">
        On Android 14 and newer, allow &quot;full-screen notifications&quot; for Sonar in its settings so the alarm can
        cover the lock screen.
      </Text>

      {problem ? <Text className="text-sm text-amber-400">{problem}</Text> : null}
    </View>
  )
}
