import { formatPct, formatUsd, formatUsdCompact, isSolanaAddress } from '@sonar/shared'
import { useQuery } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import type { Address } from '@solana/kit'
import { Button } from 'heroui-native/button'
import { Input } from 'heroui-native/input'
import { useEffect, useState, type ReactNode } from 'react'
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native'

import { proxy } from '@/features/sonar/proxy'
import { useHoldings } from '@/features/feel/data-access/use-holdings'

/** Pick a token to feel: paste an address, search by name, one of your holdings, or a hot pool. */
export function FeelPicker({ owner, onPick }: { owner: Address | undefined; onPick: (mint: string) => void }) {
  const [text, setText] = useState('')
  const query = useDebounced(text.trim(), 400)
  const isAddress = isSolanaAddress(query)

  const search = useQuery({
    queryKey: ['search', query],
    queryFn: () => proxy.search(query),
    enabled: query.length >= 2 && !isAddress,
    staleTime: 60_000,
  })
  const hot = useQuery({ queryKey: ['hot'], queryFn: proxy.hot, staleTime: 60_000 })
  const stocks = useQuery({ queryKey: ['stocks'], queryFn: proxy.stocks, staleTime: 30 * 60_000 })
  const holdings = useHoldings(owner)
  const router = useRouter()
  const openReport = (mint: string) => router.push({ pathname: '/feel/report', params: { mint } })
  const openToken = (mint: string) => router.push({ pathname: '/feel/token', params: { mint } })

  return (
    <View className="gap-6">
      <View className="gap-2">
        <Input
          autoCapitalize="none"
          autoCorrect={false}
          onChangeText={setText}
          placeholder="Search a token or paste its address"
          value={text}
        />
        {isAddress ? (
          <Button onPress={() => onPick(query)}>
            <Button.Label>Feel this token</Button.Label>
          </Button>
        ) : null}
      </View>

      {query.length >= 2 && !isAddress ? (
        <Section title="Search results">
          {search.isLoading ? <Loading /> : null}
          {search.error ? <Note text={(search.error as Error).message} /> : null}
          {search.data && search.data.pools.length === 0 ? <Note text={`No Solana token matches "${query}".`} /> : null}
          {search.data?.pools.map((p) =>
            p.mint ? (
              <TokenRow
                key={p.address}
                title={p.name ?? p.mint}
                subtitle={`Liquidity ${p.reserveUsd != null ? formatUsdCompact(p.reserveUsd) : 'unknown'}`}
                right={p.priceUsd != null ? formatUsd(p.priceUsd) : undefined}
                onPress={() => openToken(p.mint!)}
                onLongPress={() => openReport(p.mint!)}
              />
            ) : null,
          )}
        </Section>
      ) : null}

      <Text className="-mb-3 text-xs text-neutral-400">
        Tap a token for its page. Press and hold for its safety report.
      </Text>
      <Section title="Your tokens">
        {!owner ? <Note text="Connect your wallet on the Wallet tab to see the tokens you hold." /> : null}
        {holdings.isLoading ? <Loading /> : null}
        {holdings.error ? <Note text="Couldn't read your wallet's tokens right now. Try again in a minute." /> : null}
        {holdings.data && holdings.data.length === 0 ? (
          <Note text="No tokens with market data in this wallet yet." />
        ) : null}
        {holdings.data?.slice(0, 8).map((h) => (
          <TokenRow
            key={h.mint}
            imageUrl={h.imageUrl}
            title={h.symbol ?? h.name ?? h.mint}
            subtitle={`${h.amount.toLocaleString('en-US', { maximumFractionDigits: 4 })} ${h.symbol ?? ''}`.trim()}
            right={h.valueUsd != null ? formatUsdCompact(h.valueUsd) : undefined}
            onPress={() => openToken(h.mint)}
            onLongPress={() => openReport(h.mint)}
          />
        ))}
      </Section>

      <Section title="Hot now">
        {hot.isLoading ? <Loading /> : null}
        {hot.error ? <Note text={(hot.error as Error).message} /> : null}
        {hot.data && hot.data.pools.length === 0 ? <Note text="Nothing is trending right now." /> : null}
        {hot.data?.pools.map((p) =>
          p.mint ? (
            <TokenRow
              key={p.address}
              title={p.name ?? p.mint}
              subtitle={`1 h volume ${p.volumeH1Usd != null ? formatUsdCompact(p.volumeH1Usd) : 'unknown'}`}
              right={p.priceChangeH1Pct != null ? formatPct(p.priceChangeH1Pct, 1) : undefined}
              rightColor={(p.priceChangeH1Pct ?? 0) >= 0 ? 'text-green-500' : 'text-red-500'}
              onPress={() => openToken(p.mint!)}
              onLongPress={() => openReport(p.mint!)}
            />
          ) : null,
        )}
      </Section>

      <Section title="Stocks">
        <Note text="Tokenized stocks on Solana: tokens backed by real shares, issued by a company such as xStocks. They trade around the clock here, even when Wall Street is closed." />
        {stocks.isLoading ? <Loading /> : null}
        {stocks.error ? <Note text={(stocks.error as Error).message} /> : null}
        {stocks.data && stocks.data.stocks.length === 0 ? <Note text="No tokenized stocks found right now." /> : null}
        {stocks.data?.stocks.map((s) => (
          <TokenRow
            key={s.mint}
            imageUrl={s.imageUrl}
            title={`${s.symbol} · ${s.stockName}`}
            subtitle={`${s.ticker} stock token${s.issuer ? `, issued by ${s.issuer.name}` : ''}`}
            right={
              s.change24hPct != null
                ? formatPct(s.change24hPct, 1)
                : s.priceUsd != null
                  ? formatUsd(s.priceUsd)
                  : undefined
            }
            rightColor={(s.change24hPct ?? 0) >= 0 ? 'text-green-500' : 'text-red-500'}
            onPress={() => openToken(s.mint)}
            onLongPress={() => openReport(s.mint)}
          />
        ))}
      </Section>
    </View>
  )
}

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-2">
      <Text className="text-xs font-semibold uppercase tracking-wider text-neutral-400">{title}</Text>
      <View className="overflow-hidden rounded-2xl bg-neutral-900">{children}</View>
    </View>
  )
}

function TokenRow({
  title,
  subtitle,
  right,
  rightColor = 'text-white',
  imageUrl,
  onPress,
  onLongPress,
}: {
  title: string
  subtitle?: string
  right?: string
  rightColor?: string
  imageUrl?: string | null
  onPress: () => void
  onLongPress?: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      className="min-h-14 flex-row items-center gap-3 border-b border-neutral-800 px-4 py-3 active:bg-neutral-800"
      onLongPress={onLongPress}
      onPress={onPress}
    >
      {imageUrl ? <Image source={{ uri: imageUrl }} className="h-8 w-8 rounded-full" /> : null}
      <View className="flex-1">
        <Text className="text-base font-semibold text-white" numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text className="text-xs text-neutral-400" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ? <Text className={`text-sm font-medium ${rightColor}`}>{right}</Text> : null}
    </Pressable>
  )
}

function Note({ text }: { text: string }) {
  return <Text className="px-4 py-4 text-sm text-neutral-400">{text}</Text>
}

function Loading() {
  return (
    <View className="items-center py-4">
      <ActivityIndicator />
    </View>
  )
}
