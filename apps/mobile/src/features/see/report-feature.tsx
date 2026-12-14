import Ionicons from '@expo/vector-icons/Ionicons'
import { formatDuration, formatUsd, formatUsdCompact, type CheckStatus, type ReportResponse } from '@sonar/shared'
import { useQuery } from '@tanstack/react-query'
import * as Clipboard from 'expo-clipboard'
import { usePathname, useRouter } from 'expo-router'
import { Button } from 'heroui-native/button'
import { useState } from 'react'
import { ActivityIndicator, Image, Linking, Pressable, Text, View } from 'react-native'

import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { proxy } from '@/features/sonar/proxy'
import { CoinGeckoAttribution } from '@/features/sonar/ui/coingecko-attribution'
import { isWatched, MAX_WATCHED, unwatchToken, useWatchlist, watchToken } from '@/features/sonar/watchlist'
import { SwapSheet } from '@/features/swap/swap-sheet'

const VERDICT_STYLE = {
  red: { bg: 'bg-red-600', icon: 'warning' },
  amber: { bg: 'bg-amber-500', icon: 'alert-circle' },
  green: { bg: 'bg-green-600', icon: 'checkmark-circle' },
} as const

const CHECK_ICON: Record<CheckStatus, { name: 'checkmark-circle' | 'alert-circle' | 'close-circle'; color: string }> = {
  pass: { name: 'checkmark-circle', color: '#22C55E' },
  watch: { name: 'alert-circle', color: '#F59E0B' },
  danger: { name: 'close-circle', color: '#EF4444' },
}

/** Scan-before-you-buy report for one token: verdict, plain-language checks, and what to do next. */
/** alert: text of the threshold alert push that opened this screen (shows a banner and a Sell button). */
export function ReportFeature({ mint, alert }: { mint: string; alert?: string }) {
  const report = useQuery({
    queryKey: ['report', mint],
    queryFn: () => proxy.report(mint),
    staleTime: 30_000,
  })

  return (
    <ShellUiPage>
      {report.isLoading ? (
        <View className="items-center gap-3 py-16">
          <ActivityIndicator />
          <Text className="text-neutral-400">Checking this token…</Text>
        </View>
      ) : report.error ? (
        <View className="items-center gap-4 py-16">
          <Text className="text-center text-base text-neutral-300">
            {(report.error as Error).message.includes('not found') ||
            (report.error as Error).message.includes('Not found')
              ? "CoinGecko doesn't know this token on Solana. If you scanned a pool link, try the token's own address."
              : (report.error as Error).message}
          </Text>
          <Button variant="outline" onPress={() => void report.refetch()}>
            <Button.Label>Try again</Button.Label>
          </Button>
        </View>
      ) : report.data ? (
        <ReportBody alert={alert} data={report.data} />
      ) : null}
      <CoinGeckoAttribution />
    </ShellUiPage>
  )
}

function ReportBody({ data, alert }: { data: ReportResponse; alert?: string }) {
  const router = useRouter()
  const stack = usePathname().startsWith('/see') ? '/see' : '/feel'
  useWatchlist() // re-render when the watchlist changes
  const watched = isWatched(data.mint)
  const [swapSide, setSwapSide] = useState<'buy' | 'sell' | null>(null)
  const [watchNote, setWatchNote] = useState<string | null>(null)
  const symbol = data.symbol ?? data.name ?? 'Token'
  const style = VERDICT_STYLE[data.report.verdictColor]
  const pool = data.mainPool
  const ageMs = pool?.createdAt ? Date.parse(data.asOf) - Date.parse(pool.createdAt) : null

  function toggleWatch() {
    if (watched) {
      unwatchToken(data.mint)
      setWatchNote(null)
      return
    }
    if (!pool) {
      setWatchNote('No pool to watch for this token.')
      return
    }
    const ok = watchToken({ mint: data.mint, symbol, pool: pool.address })
    setWatchNote(ok ? 'Added to Wake. Open Wake to start watching.' : `You can watch up to ${MAX_WATCHED} tokens.`)
  }

  return (
    <View className="gap-5">
      {alert ? (
        <View className="rounded-2xl border border-amber-500 bg-amber-950 p-4">
          <Text className="text-xs font-semibold uppercase tracking-wider text-amber-300">Your alert</Text>
          <Text className="text-base text-white">{alert}</Text>
        </View>
      ) : null}
      <Pressable
        accessibilityHint="Opens the token page"
        accessibilityRole="button"
        className="flex-row items-center gap-3 rounded-xl active:bg-neutral-900"
        onPress={() => router.push({ pathname: `${stack}/token`, params: { mint: data.mint } })}
      >
        {data.imageUrl && data.imageUrl !== 'missing.png' ? (
          <Image source={{ uri: data.imageUrl }} className="h-12 w-12 rounded-full" />
        ) : null}
        <View className="flex-1">
          <View className="flex-row items-center gap-1">
            <Text className="shrink text-2xl font-bold text-white" numberOfLines={1}>
              {symbol}
            </Text>
            <Ionicons color="#A3A3A3" name="chevron-forward" size={20} />
          </View>
          <Text className="text-sm text-neutral-400" numberOfLines={1}>
            {data.name ?? data.mint}
            {data.priceUsd != null ? ` · ${formatUsd(data.priceUsd)}` : ''}
          </Text>
        </View>
      </Pressable>

      <View className={`flex-row items-center gap-3 rounded-2xl p-4 ${style.bg}`}>
        <Ionicons color="#FFFFFF" name={style.icon} size={32} />
        <View className="flex-1">
          <Text className="text-2xl font-bold text-white">{data.report.verdictLabel}</Text>
          <Text className="text-sm text-white">{data.report.disclaimer}</Text>
        </View>
      </View>

      {data.rwa ? (
        <View className="gap-2 rounded-2xl border border-sky-700 bg-sky-950 p-4">
          <Text className="text-xs font-semibold uppercase tracking-wider text-sky-300">Tokenized stock</Text>
          <Text className="text-base text-white">
            Tracks {data.rwa.stockName} ({data.rwa.ticker}) shares
            {data.rwa.issuer ? `, issued by ${data.rwa.issuer.name}` : ''}.
          </Text>
          <Text className="text-sm text-sky-100">
            The issuer keeps the right to mint and freeze tokens so it can follow securities rules, which is why those
            two checks show red. You are trusting {data.rwa.issuer?.name ?? 'the issuer'} to hold the real shares.
            {data.rwa.otherSolanaIssuers > 0
              ? ` ${data.rwa.otherSolanaIssuers} other issuer${data.rwa.otherSolanaIssuers === 1 ? '' : 's'} also offer${data.rwa.otherSolanaIssuers === 1 ? 's' : ''} ${data.rwa.ticker} on Solana.`
              : ''}
          </Text>
        </View>
      ) : null}

      <View className="flex-row gap-3">
        <Fact label="Liquidity" value={pool?.reserveUsd != null ? formatUsdCompact(pool.reserveUsd) : '—'} />
        <Fact label="Pool age" value={ageMs != null && ageMs > 0 ? formatDuration(ageMs) : '—'} />
        <Fact label="Top 10 hold" value={data.top10Pct != null ? `${Math.round(data.top10Pct)}%` : '—'} />
      </View>
      {data.top10Pct != null ? <HolderBar pct={data.top10Pct} /> : null}

      <View className="overflow-hidden rounded-2xl bg-neutral-900">
        {data.report.checks.map((c) => (
          <View key={c.id} className="flex-row gap-3 border-b border-neutral-800 px-4 py-3">
            <Ionicons color={CHECK_ICON[c.status].color} name={CHECK_ICON[c.status].name} size={20} />
            <View className="flex-1">
              <Text className="text-xs uppercase tracking-wider text-neutral-400">{c.label}</Text>
              <Text className="text-base text-white">{c.sentence}</Text>
            </View>
          </View>
        ))}
      </View>

      <View className="gap-3">
        {alert ? (
          <View className="flex-row gap-3">
            <Button className="flex-1" size="lg" onPress={() => setSwapSide('buy')} isDisabled={!pool}>
              <Button.Label>Buy {symbol}</Button.Label>
            </Button>
            <Button
              className="flex-1"
              size="lg"
              variant="outline"
              onPress={() => setSwapSide('sell')}
              isDisabled={!pool}
            >
              <Button.Label>Sell {symbol}</Button.Label>
            </Button>
          </View>
        ) : (
          <Button size="lg" onPress={() => setSwapSide('buy')} isDisabled={!pool}>
            <Button.Label>Buy {symbol}</Button.Label>
          </Button>
        )}
        <View className="flex-row gap-3">
          <Button
            className="flex-1"
            variant="outline"
            isDisabled={!pool}
            onPress={() => router.navigate({ pathname: '/feel', params: { mint: data.mint } })}
          >
            <Button.Label>Feel it first</Button.Label>
          </Button>
          <Button className="flex-1" variant="outline" onPress={toggleWatch}>
            <Button.Label>{watched ? 'Watching ✓' : 'Watch'}</Button.Label>
          </Button>
        </View>
        {watchNote ? <Text className="text-center text-sm text-neutral-400">{watchNote}</Text> : null}
        <ResearchLinks mint={data.mint} pool={pool?.address ?? null} />
      </View>

      <SwapSheet
        onClose={() => setSwapSide(null)}
        side={swapSide ?? 'buy'}
        token={{ mint: data.mint, symbol, decimals: data.decimals }}
        visible={swapSide !== null}
      />
    </View>
  )
}

/** Look the token up elsewhere, or copy its address. */
export function ResearchLinks({ mint, pool }: { mint: string; pool: string | null }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    await Clipboard.setStringAsync(mint)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  return (
    <View className="gap-2">
      <View className="flex-row gap-3">
        {pool ? (
          <Button
            className="flex-1"
            size="sm"
            variant="ghost"
            onPress={() => void Linking.openURL(`https://www.geckoterminal.com/solana/pools/${pool}`)}
          >
            <Button.Label>View on GeckoTerminal</Button.Label>
          </Button>
        ) : null}
        <Button
          className="flex-1"
          size="sm"
          variant="ghost"
          onPress={() => void Linking.openURL(`https://solscan.io/token/${mint}`)}
        >
          <Button.Label>View on Solscan</Button.Label>
        </Button>
      </View>
      <Button size="sm" variant="ghost" onPress={() => void copy()}>
        <Button.Label>{copied ? 'Address copied ✓' : 'Copy address'}</Button.Label>
      </Button>
    </View>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-1 rounded-2xl bg-neutral-900 p-3">
      <Text className="text-xs text-neutral-400">{label}</Text>
      <Text adjustsFontSizeToFit className="text-lg font-bold text-white" numberOfLines={1}>
        {value}
      </Text>
    </View>
  )
}

/** How much of the supply the 10 biggest wallets hold. */
function HolderBar({ pct }: { pct: number }) {
  const clamped = Math.max(0, Math.min(100, pct))
  const color = clamped > 50 ? 'bg-red-500' : clamped > 30 ? 'bg-amber-500' : 'bg-green-500'
  return (
    <View className="gap-1">
      <View className="h-3 overflow-hidden rounded-full bg-neutral-800">
        <View className={`h-3 ${color}`} style={{ width: `${clamped}%` }} />
      </View>
      <Text className="text-xs text-neutral-400">
        10 wallets hold {Math.round(clamped)}% of all tokens. The rest is spread across everyone else.
      </Text>
    </View>
  )
}
