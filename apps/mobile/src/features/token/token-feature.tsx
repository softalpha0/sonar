import Ionicons from '@expo/vector-icons/Ionicons'
import { formatPct, formatUsd, formatUsdCompact, type ChartRange, type TokenPageResponse } from '@sonar/shared'
import { useQuery } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { usePathname, useRouter } from 'expo-router'
import { Button } from 'heroui-native/button'
import { Chip } from 'heroui-native/chip'
import { useState, type ComponentProps } from 'react'
import { ActivityIndicator, Image, Linking, Pressable, Text, useWindowDimensions, View } from 'react-native'

import { useHoldings } from '@/features/feel/data-access/use-holdings'
import { Sparkline } from '@/features/feel/ui/sparkline'
import { ResearchLinks } from '@/features/see/report-feature'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { proxy } from '@/features/sonar/proxy'
import { CoinGeckoAttribution } from '@/features/sonar/ui/coingecko-attribution'
import { isWatched, MAX_WATCHED, unwatchToken, useWatchlist, watchToken } from '@/features/sonar/watchlist'
import { SwapSheet } from '@/features/swap/swap-sheet'
import { ellipsify } from '@/features/wallet/util/ellipsify'

const RANGES: { key: ChartRange; label: string }[] = [
  { key: '1h', label: '1H' },
  { key: '24h', label: '24H' },
  { key: '7d', label: '7D' },
]

/** The token page: price, chart, market stats, links, safety, your position, and what to do next. */
export function TokenFeature({ mint }: { mint: string }) {
  const page = useQuery({
    queryKey: ['token-page', mint],
    queryFn: () => proxy.tokenPage(mint),
    staleTime: 30_000,
    refetchInterval: 60_000,
  })

  return (
    <ShellUiPage>
      {page.isLoading ? (
        <View className="items-center gap-3 py-16">
          <ActivityIndicator />
          <Text className="text-neutral-400">Loading token…</Text>
        </View>
      ) : page.error ? (
        <View className="items-center gap-4 py-16">
          <Text className="text-center text-base text-neutral-300">
            {/not found/i.test((page.error as Error).message)
              ? "CoinGecko doesn't know this token on Solana."
              : "Can't load this token right now. Check your connection."}
          </Text>
          <Button variant="outline" onPress={() => void page.refetch()}>
            <Button.Label>Try again</Button.Label>
          </Button>
        </View>
      ) : page.data ? (
        <TokenBody data={page.data} />
      ) : null}
      <CoinGeckoAttribution />
    </ShellUiPage>
  )
}

function TokenBody({ data }: { data: TokenPageResponse }) {
  const router = useRouter()
  // The page lives in both the Feel and See stacks; the report opens in the same one.
  const stack = usePathname().startsWith('/see') ? '/see' : '/feel'
  const { account } = useMobileWallet()
  const holdings = useHoldings(account?.address)
  useWatchlist() // re-render when the watchlist changes
  const watched = isWatched(data.mint)
  const [swapSide, setSwapSide] = useState<'buy' | 'sell' | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const symbol = data.symbol ?? data.name ?? 'Token'
  const pool = data.mainPool
  const held = holdings.data?.find((h) => h.mint === data.mint && h.amount > 0)

  function toggleWatch() {
    if (watched) {
      unwatchToken(data.mint)
      setNote(null)
      return
    }
    if (!pool) {
      setNote('No pool to watch for this token.')
      return
    }
    const ok = watchToken({ mint: data.mint, symbol, pool: pool.address })
    setNote(ok ? 'Added to Wake. Open Wake to start watching.' : `You can watch up to ${MAX_WATCHED} tokens.`)
  }

  const change = data.priceChange24hPct
  const verdictColor =
    data.report.verdict === 'risky' ? 'danger' : data.report.verdict === 'careful' ? 'warning' : 'success'

  return (
    <View className="gap-5">
      <View className="flex-row items-center gap-3">
        {data.imageUrl && data.imageUrl !== 'missing.png' ? (
          <Image source={{ uri: data.imageUrl }} className="h-12 w-12 rounded-full" />
        ) : null}
        <View className="flex-1">
          <Text className="text-2xl font-bold text-white" numberOfLines={1}>
            {data.name ?? symbol}
          </Text>
          <Text className="text-sm text-neutral-400" numberOfLines={1}>
            {symbol}
          </Text>
        </View>
        <View className="items-end">
          <Text className="text-xl font-bold text-white">{data.priceUsd != null ? formatUsd(data.priceUsd) : '—'}</Text>
          {change != null ? (
            <Text className={`text-sm ${change >= 0 ? 'text-green-500' : 'text-red-500'}`}>
              {formatPct(change, 1)} 24h
            </Text>
          ) : null}
        </View>
      </View>

      {pool ? <Chart mint={data.mint} pool={pool.address} /> : null}

      <View className="gap-3">
        <View className="flex-row gap-3">
          <Stat
            detail={data.fdvUsd != null ? `FDV ${formatUsdCompact(data.fdvUsd)}` : undefined}
            label="Market cap"
            value={data.marketCapUsd != null ? formatUsdCompact(data.marketCapUsd) : '—'}
          />
          <Stat label="24h volume" value={data.volume24hUsd != null ? formatUsdCompact(data.volume24hUsd) : '—'} />
        </View>
        <View className="flex-row gap-3">
          <Stat label="Liquidity" value={data.liquidityUsd != null ? formatUsdCompact(data.liquidityUsd) : '—'} />
          <Stat label="Holders" value={data.holdersCount != null ? data.holdersCount.toLocaleString('en-US') : '—'} />
        </View>
      </View>

      {data.rwa ? (
        <View className="gap-1 rounded-2xl bg-neutral-900 p-4">
          <Text className="text-xs font-semibold uppercase tracking-wider text-sky-400">Tokenized stock</Text>
          <Text className="text-base font-semibold text-white">
            {data.rwa.stockName} ({data.rwa.ticker})
          </Text>
          <Text className="text-sm text-neutral-300">
            {data.rwa.issuer ? `Issued by ${data.rwa.issuer.name}. ` : ''}Trades 24/7 on Solana, even when the stock
            market is closed.
          </Text>
        </View>
      ) : null}

      {held ? (
        <View className="flex-row items-center justify-between rounded-2xl bg-neutral-900 p-4">
          <View>
            <Text className="text-xs text-neutral-400">Your position</Text>
            <Text className="text-base font-semibold text-white">
              {held.amount.toLocaleString('en-US', { maximumFractionDigits: 4 })} {symbol}
            </Text>
          </View>
          <Text className="text-xl font-bold text-white">
            {data.priceUsd != null ? formatUsd(held.amount * data.priceUsd) : '—'}
          </Text>
        </View>
      ) : null}

      <Pressable
        accessibilityRole="button"
        className="flex-row items-center gap-2 rounded-2xl bg-neutral-900 p-4 active:bg-neutral-800"
        onPress={() => router.push({ pathname: `${stack}/report`, params: { mint: data.mint } })}
      >
        <Chip color={verdictColor} size="sm" variant="soft">
          {`Safety: ${data.report.verdictLabel}`}
        </Chip>
        <Text className="flex-1 text-xs text-neutral-400" numberOfLines={1}>
          {data.report.disclaimer}
        </Text>
        <Text className="text-sm font-medium text-sky-400">See full report ›</Text>
      </Pressable>

      <View className="gap-3">
        <Button
          isDisabled={!pool}
          size="lg"
          onPress={() => router.navigate({ pathname: '/feel', params: { mint: data.mint } })}
        >
          <Button.Label>Feel it</Button.Label>
        </Button>
        <View className="flex-row gap-3">
          <Button className="flex-1 bg-green-600" isDisabled={!pool} onPress={() => setSwapSide('buy')}>
            <Button.Label>Buy</Button.Label>
          </Button>
          <Button className="flex-1 bg-red-600" isDisabled={!pool} onPress={() => setSwapSide('sell')}>
            <Button.Label>Sell</Button.Label>
          </Button>
          <Button className="flex-1" variant="outline" onPress={toggleWatch}>
            <Button.Label>{watched ? 'Watching ✓' : 'Watch'}</Button.Label>
          </Button>
        </View>
        {note ? <Text className="text-center text-sm text-neutral-400">{note}</Text> : null}
      </View>

      <Socials links={data.links} />

      <View className="gap-2 rounded-2xl bg-neutral-900 p-4">
        <Text className="text-xs text-neutral-400">Token address</Text>
        <Text className="font-mono text-sm text-white" selectable>
          {ellipsify(data.mint, 8)}
        </Text>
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

function Chart({ pool, mint }: { pool: string; mint: string }) {
  const [range, setRange] = useState<ChartRange>('24h')
  const { width } = useWindowDimensions()
  const chart = useQuery({
    queryKey: ['chart', pool, mint, range],
    queryFn: () => proxy.chart(pool, mint, range),
    staleTime: 60_000,
  })
  const candles = chart.data?.candles ?? []
  const first = candles[0]?.[4]
  const last = candles.at(-1)?.[4]
  const move = first && last ? ((last - first) / first) * 100 : null

  return (
    <View className="gap-3 rounded-2xl bg-neutral-900 p-4">
      <View className="flex-row items-center gap-2">
        {RANGES.map((r) => (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: r.key === range }}
            className={`rounded-full px-4 py-2 ${r.key === range ? 'bg-sky-600' : 'bg-neutral-800'}`}
            hitSlop={4}
            key={r.key}
            onPress={() => setRange(r.key)}
          >
            <Text className="text-sm font-semibold text-white">{r.label}</Text>
          </Pressable>
        ))}
        <View className="flex-1" />
        {move != null ? (
          <Text className={`text-sm ${move >= 0 ? 'text-green-500' : 'text-red-500'}`}>{formatPct(move, 1)}</Text>
        ) : null}
      </View>
      {chart.isLoading ? (
        <ActivityIndicator className="h-32" />
      ) : chart.error ? (
        <Text className="h-32 text-center text-sm text-neutral-400">{"Can't load the chart right now."}</Text>
      ) : candles.length < 2 ? (
        <Text className="h-32 text-center text-sm text-neutral-400">No trades in this period.</Text>
      ) : (
        <Sparkline candles={candles} height={128} width={width - 64} />
      )}
    </View>
  )
}

function Socials({ links }: { links: TokenPageResponse['links'] }) {
  const items: { icon: ComponentProps<typeof Ionicons>['name']; label: string; url: string }[] = [
    ...links.websites.map((url) => ({ icon: 'globe-outline' as const, label: new URL(url).hostname, url })),
    ...(links.twitter ? [{ icon: 'logo-twitter' as const, label: 'X', url: links.twitter }] : []),
    ...(links.telegram ? [{ icon: 'paper-plane-outline' as const, label: 'Telegram', url: links.telegram }] : []),
    ...(links.discord ? [{ icon: 'logo-discord' as const, label: 'Discord', url: links.discord }] : []),
  ]
  if (items.length === 0) return null
  return (
    <View className="flex-row flex-wrap gap-2">
      {items.map((i) => (
        <Pressable
          accessibilityRole="link"
          className="flex-row items-center gap-2 rounded-full border border-neutral-700 px-4 py-2 active:bg-neutral-900"
          key={i.url}
          onPress={() => void Linking.openURL(i.url).catch(() => undefined)}
        >
          <Ionicons color="#D4D4D4" name={i.icon} size={16} />
          <Text className="text-sm text-neutral-200">{i.label}</Text>
        </Pressable>
      ))}
    </View>
  )
}

function Stat({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <View className="flex-1 rounded-2xl bg-neutral-900 p-3">
      <Text className="text-xs text-neutral-400">{label}</Text>
      <Text adjustsFontSizeToFit className="text-xl font-bold text-white" numberOfLines={1}>
        {value}
      </Text>
      {detail ? <Text className="text-xs text-neutral-400">{detail}</Text> : null}
    </View>
  )
}
