import Ionicons from '@expo/vector-icons/Ionicons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type AlertType, formatUsd, isSolanaAddress, type ThresholdAlert } from '@sonar/shared'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { Button } from 'heroui-native/button'
import { Input } from 'heroui-native/input'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'

import { useWatchlist } from '@/features/sonar/watchlist'
import { getAlertPushToken } from '@/features/wake/data-access/alert-push'
import { alertsApi, type SeekerStatus } from '@/features/wake/data-access/alerts-api'
import { ensureSession, loadSession, type SonarSession } from '@/features/wake/data-access/sonar-session'
import { walletErrorMessage } from '@/features/wallet/util/wallet-error'

const TYPES: { id: AlertType; label: string; unit: string; placeholder: string }[] = [
  { id: 'priceAbove', label: 'Price above', unit: 'USD', placeholder: '0.0025' },
  { id: 'priceBelow', label: 'Price below', unit: 'USD', placeholder: '0.0015' },
  { id: 'liquidityBelow', label: 'Liquidity below', unit: 'USD', placeholder: '50000' },
  { id: 'top10HoldersAbove', label: 'Top-10 holders above', unit: '%', placeholder: '50' },
]

function describe(a: ThresholdAlert): string {
  const name = a.symbol ?? `${a.mint.slice(0, 4)}…${a.mint.slice(-4)}`
  switch (a.type) {
    case 'priceAbove':
      return `${name} price above $${a.value}`
    case 'priceBelow':
      return `${name} price below $${a.value}`
    case 'liquidityBelow':
      return `${name} liquidity below ${formatUsd(a.value)}`
    case 'top10HoldersAbove':
      return `${name} top-10 holders above ${a.value}%`
  }
}

/**
 * Wake → Alerts: thresholds checked every minute by the proxy, delivered as a push with a Swap button,
 * even with the app closed. Signing in (one wallet signature) proves which alerts are yours.
 */
export function WakeAlerts() {
  const { account, signMessages } = useMobileWallet()
  const wallet = account?.address ? String(account.address) : null
  const watchlist = useWatchlist()
  const queryClient = useQueryClient()

  const [type, setType] = useState<AlertType>('priceBelow')
  const [pick, setPick] = useState<{ mint: string; symbol?: string } | null>(null)
  const [mintText, setMintText] = useState('')
  const [valueText, setValueText] = useState('')
  const [note, setNote] = useState<string | null>(null)

  const session = useQuery({
    queryKey: ['sonar-session', wallet],
    queryFn: () => loadSession(wallet!),
    enabled: Boolean(wallet),
  })
  const seeker = useQuery({
    queryKey: ['seeker', wallet],
    queryFn: () => alertsApi.seeker(session.data!),
    enabled: Boolean(session.data),
    staleTime: 60 * 60_000,
  })
  const alerts = useQuery({
    queryKey: ['alerts', wallet],
    queryFn: () => alertsApi.list(session.data!),
    enabled: Boolean(session.data),
  })

  async function signedIn(): Promise<SonarSession> {
    const s = await ensureSession(wallet!, signMessages)
    queryClient.setQueryData(['sonar-session', wallet], s)
    return s
  }

  const signIn = useMutation({
    mutationFn: signedIn,
    onError: (e) => setNote(walletErrorMessage(e)),
  })

  const create = useMutation({
    mutationFn: async () => {
      setNote(null)
      const mint = pick?.mint ?? mintText.trim()
      if (!isSolanaAddress(mint)) throw new Error('Pick a watched token or paste a token address.')
      const value = Number(valueText.replace(/[,$%\s]/g, ''))
      if (!Number.isFinite(value) || value <= 0) throw new Error('Enter a number above 0.')
      if (type === 'top10HoldersAbove' && value > 100) throw new Error('Holders is a percent, 0 to 100.')
      const s = await signedIn()
      const push = await getAlertPushToken()
      const created = await alertsApi.create(
        s,
        { mint, type, value, ...(pick?.symbol ? { symbol: pick.symbol } : {}) },
        'token' in push ? push.token : undefined,
      )
      return { created, problem: 'problem' in push ? push.problem : null }
    },
    onSuccess: ({ problem }) => {
      setValueText('')
      setNote(problem ?? 'Alert saved. Sonar checks it every minute, even with the app closed.')
      void queryClient.invalidateQueries({ queryKey: ['alerts', wallet] })
    },
    onError: (e) => setNote(e instanceof Error ? e.message : 'Could not save the alert.'),
  })

  const remove = useMutation({
    mutationFn: (id: string) => alertsApi.remove(session.data!, id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['alerts', wallet] }),
    onError: (e) => setNote(e instanceof Error ? e.message : 'Could not delete the alert.'),
  })

  const t = TYPES.find((x) => x.id === type)!

  return (
    <View className="gap-4">
      <Text className="text-xs font-semibold uppercase tracking-wider text-neutral-400">Alerts</Text>
      <Text className="text-sm text-neutral-400">
        Get a notification with a Swap button when a line you set is crossed. Checked every minute on Sonar&apos;s
        server, so it works with the app closed. At most one push per alert every 30 minutes.
      </Text>

      {!wallet ? (
        <View className="rounded-2xl bg-neutral-900 p-4">
          <Text className="text-neutral-300">Connect your wallet in the Wallet tab to set alerts.</Text>
        </View>
      ) : !session.data ? (
        <View className="gap-3 rounded-2xl bg-neutral-900 p-4">
          <Text className="text-neutral-300">
            Sign in once so Sonar knows which alerts are yours. Your wallet signs a short message. It is not a
            transaction and costs nothing.
          </Text>
          <Button isDisabled={signIn.isPending} onPress={() => signIn.mutate()}>
            <Button.Label>{signIn.isPending ? 'Waiting for wallet…' : 'Sign in with wallet'}</Button.Label>
          </Button>
        </View>
      ) : (
        <>
          <SeekerLine count={alerts.data?.length} status={seeker.data} />
          <View className="overflow-hidden rounded-2xl bg-neutral-900">
            {alerts.isPending ? (
              <Text className="p-4 text-neutral-400">Loading your alerts…</Text>
            ) : alerts.isError ? (
              <Text className="p-4 text-amber-400">Could not load alerts: {alerts.error.message}</Text>
            ) : alerts.data.length === 0 ? (
              <Text className="p-4 text-neutral-400">No alerts yet.</Text>
            ) : (
              alerts.data.map((a) => (
                <View
                  key={a.id}
                  className="flex-row items-center justify-between border-b border-neutral-800 px-4 py-3"
                >
                  <Text className="flex-1 text-white">{describe(a)}</Text>
                  <Pressable
                    accessibilityRole="button"
                    disabled={remove.isPending}
                    hitSlop={10}
                    onPress={() => remove.mutate(a.id)}
                  >
                    <Text className="text-sm text-red-400">Delete</Text>
                  </Pressable>
                </View>
              ))
            )}
          </View>

          <View className="gap-3 rounded-2xl bg-neutral-900 p-4">
            <Text className="text-base font-semibold text-white">New alert</Text>
            {watchlist.length > 0 ? (
              <View className="flex-row flex-wrap gap-2">
                {watchlist.map((w) => (
                  <Pressable
                    key={w.mint}
                    accessibilityRole="button"
                    className={`rounded-full px-4 py-2 ${pick?.mint === w.mint ? 'bg-sky-600' : 'bg-neutral-800'}`}
                    onPress={() => {
                      setPick(pick?.mint === w.mint ? null : { mint: w.mint, symbol: w.symbol })
                      setMintText('')
                    }}
                  >
                    <Text className="text-sm text-white">{w.symbol}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
            {!pick ? (
              <Input
                autoCapitalize="none"
                autoCorrect={false}
                onChangeText={setMintText}
                placeholder="Token address"
                value={mintText}
              />
            ) : null}
            <View className="flex-row flex-wrap gap-2">
              {TYPES.map((x) => (
                <Pressable
                  key={x.id}
                  accessibilityRole="button"
                  className={`rounded-full px-3 py-2 ${type === x.id ? 'bg-sky-600' : 'bg-neutral-800'}`}
                  onPress={() => setType(x.id)}
                >
                  <Text className="text-sm text-white">{x.label}</Text>
                </Pressable>
              ))}
            </View>
            <Input
              keyboardType="decimal-pad"
              onChangeText={setValueText}
              placeholder={`${t.placeholder} (${t.unit})`}
              value={valueText}
            />
            <Button isDisabled={create.isPending || !valueText.trim()} onPress={() => create.mutate()}>
              <Button.Label>{create.isPending ? 'Saving…' : 'Save alert'}</Button.Label>
            </Button>
          </View>
        </>
      )}

      {note ? <Text className="text-sm text-amber-300">{note}</Text> : null}
    </View>
  )
}

/** Seeker badge and the alert limit. Holders of SKR or a Seeker Genesis Token keep more alerts (checked on the proxy). */
function SeekerLine({ count, status }: { count?: number; status?: SeekerStatus }) {
  if (!status) return null
  const used = count === undefined ? '' : `${count} of ${status.maxAlerts} alerts used. `
  if (!status.seeker) {
    return (
      <Text className="text-xs text-neutral-500">{used}Holders of SKR or a Seeker Genesis Token can keep more.</Text>
    )
  }
  const why = status.genesisTokens > 0 ? 'Seeker Genesis Token found in this wallet' : 'SKR found in this wallet'
  return (
    <View className="flex-row items-center gap-3">
      <View className="flex-row items-center gap-1 rounded-full bg-violet-600 px-3 py-1">
        <Ionicons color="#FFFFFF" name="diamond" size={12} />
        <Text className="text-xs font-bold text-white">Seeker</Text>
      </View>
      <Text className="flex-1 text-xs text-neutral-400">
        {why}. {used}Seeker perk: up to {status.maxAlerts} alerts.
      </Text>
    </View>
  )
}
