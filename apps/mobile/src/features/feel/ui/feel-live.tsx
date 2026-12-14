import Ionicons from '@expo/vector-icons/Ionicons'
import {
  buildSafetyReport,
  formatPct,
  formatUsd,
  formatUsdCompact,
  volumeSplit,
  type Candle,
  type TokenResponse,
  type Trade,
} from '@sonar/shared'
import { Button } from 'heroui-native/button'
import { Chip } from 'heroui-native/chip'
import { useRouter } from 'expo-router'
import { useState, type ComponentProps } from 'react'
import { Image, Pressable, Text, View } from 'react-native'

import type { FeelEngineState } from '@/features/feel/data-access/use-feel-engine'
import { setMuted, useMuted } from '@/features/sonar/settings'
import { SwapSheet } from '@/features/swap/swap-sheet'
import { FeelRing } from './feel-ring'
import { Sparkline } from './sparkline'

const HEAT_WORDS: [number, string][] = [
  [0.8, 'On fire'],
  [0.6, 'Hot'],
  [0.4, 'Warm'],
  [0.15, 'Calm'],
  [0, 'Cool'],
]

function heatWord(heat: number): string {
  return HEAT_WORDS.find(([min]) => heat >= min)![1]
}

/** What you see while feeling a token. */
export function FeelLive({
  token,
  engine,
  candles,
  onChange,
}: {
  token: TokenResponse
  engine: FeelEngineState
  candles: Candle[]
  onChange: () => void
}) {
  const muted = useMuted()
  const router = useRouter()
  // Feel pauses while the report is on top (the engine only runs when this screen is focused).
  const openReport = () => router.push({ pathname: '/feel/report', params: { mint: token.mint } })
  const openToken = () => router.push({ pathname: '/feel/token', params: { mint: token.mint } })
  const [swapSide, setSwapSide] = useState<'buy' | 'sell' | null>(null)
  const heat = engine.heat
  const symbol = token.symbol ?? token.name ?? 'Token'
  const liquidity = engine.liquidityUsd ?? token.mainPool?.reserveUsd ?? null
  // No trades in the 10 s window: silent, and the ring says so.
  const idle = !heat || heat.clickRate <= 0

  return (
    <View className="gap-5">
      <View className="flex-row items-center gap-3">
        <Pressable
          accessibilityHint="Opens the token page"
          accessibilityRole="button"
          className="flex-1 flex-row items-center gap-3 rounded-xl active:bg-neutral-900"
          onPress={openToken}
        >
          {token.imageUrl ? <Image source={{ uri: token.imageUrl }} className="h-10 w-10 rounded-full" /> : null}
          <View className="flex-1">
            <View className="flex-row items-center gap-1">
              <Text className="shrink text-xl font-bold text-white" numberOfLines={1}>
                {symbol}
              </Text>
              <Ionicons color="#A3A3A3" name="chevron-forward" size={18} />
            </View>
            <Text className="text-sm text-neutral-400" numberOfLines={1}>
              {token.priceUsd != null ? formatUsd(token.priceUsd) : 'No price'}
              {token.priceChange24hPct != null ? `  ${formatPct(token.priceChange24hPct, 1)} 24h` : ''}
            </Text>
          </View>
        </Pressable>
        <IconButton
          icon={muted ? 'volume-mute' : 'volume-high'}
          label={muted ? 'Sound and vibration off' : 'Sound and vibration on'}
          onPress={() => setMuted(!muted)}
        />
      </View>
      <Pressable
        accessibilityRole="button"
        className="flex-row items-center gap-2 self-start rounded-full border border-neutral-700 px-4 py-2"
        hitSlop={6}
        onPress={onChange}
      >
        <Ionicons color="#D4D4D4" name="swap-horizontal" size={16} />
        <Text className="text-sm font-medium text-neutral-200">Change token</Text>
      </Pressable>

      <SafetyChip onPress={openReport} token={token} trades={engine.trades} />

      <FeelRing
        buyShare={heat?.buyShare ?? 0.5}
        clickRate={heat?.clickRate ?? 1}
        heat={heat?.heat ?? 0}
        label={engine.status === 'loading' ? '…' : engine.quiet || idle ? 'Quiet' : heatWord(heat.heat)}
        quiet={engine.quiet || idle || engine.status !== 'live'}
        sublabel={engine.quiet || idle ? undefined : `${heat.clickRate.toFixed(1)} clicks/s`}
      />

      {engine.status === 'error' ? (
        <Text className="text-center text-sm text-red-400">{engine.error}</Text>
      ) : engine.status === 'live' && engine.quiet ? (
        <Text className="text-center text-sm text-neutral-400">No trades in the last minute. This token is quiet.</Text>
      ) : null}
      {muted ? <Text className="text-center text-sm text-amber-400">Muted: no sound or vibration.</Text> : null}

      <View className="flex-row gap-3">
        <Stat
          label="Buys, 10 s"
          value={`${heat?.buyCount ?? 0}`}
          detail={formatUsdCompact(heat?.buyUsd ?? 0)}
          tone="buy"
        />
        <Stat
          label="Sells, 10 s"
          value={`${heat?.sellCount ?? 0}`}
          detail={formatUsdCompact(heat?.sellUsd ?? 0)}
          tone="sell"
        />
        <Stat label="Liquidity" value={liquidity != null ? formatUsdCompact(liquidity) : '—'} />
      </View>

      <View className="flex-row gap-3">
        <Button className="flex-1 bg-green-600" size="lg" onPress={() => setSwapSide('buy')}>
          <Button.Label>Buy</Button.Label>
        </Button>
        <Button className="flex-1 bg-red-600" size="lg" onPress={() => setSwapSide('sell')}>
          <Button.Label>Sell</Button.Label>
        </Button>
      </View>

      <View className="gap-2 rounded-2xl bg-neutral-900 p-4">
        <Text className="text-xs text-neutral-400">Price, last hour</Text>
        <Sparkline candles={candles} width={300} />
      </View>

      <RecentTrades trades={engine.recent.slice(0, 5)} />

      <Text className="text-center text-xs text-neutral-500">
        Trades play about {Math.round(engine.delayMs / 1000)} s behind the chain, at their real spacing.
      </Text>

      <SwapSheet
        onClose={() => setSwapSide(null)}
        side={swapSide ?? 'buy'}
        token={{ mint: token.mint, symbol, decimals: token.decimals }}
        visible={swapSide !== null}
      />
    </View>
  )
}

function SafetyChip({ token, trades, onPress }: { token: TokenResponse; trades: Trade[]; onPress: () => void }) {
  // Measured at the token data's own time (refreshed every 30 s): render stays pure.
  const nowMs = Date.parse(token.asOf)
  const split = trades.length ? volumeSplit(trades, nowMs) : null
  const report = buildSafetyReport({
    liquidityUsd: token.mainPool?.reserveUsd ?? null,
    poolCreatedAtMs: token.mainPool?.createdAt ? Date.parse(token.mainPool.createdAt) : null,
    mintAuthority: token.safety.mintAuthority,
    freezeAuthority: token.safety.freezeAuthority,
    top10Pct: token.safety.top10Pct,
    buyVolumeUsd: split?.buyVolumeUsd ?? null,
    sellVolumeUsd: split?.sellVolumeUsd ?? null,
    isHoneypot: token.safety.isHoneypot,
    gtScore: token.safety.gtScore,
    nowMs,
  })
  const color = report.verdict === 'risky' ? 'danger' : report.verdict === 'careful' ? 'warning' : 'success'
  const flagged = report.checks.filter((c) => c.status !== 'pass').length
  return (
    <Pressable
      accessibilityHint="Opens the full safety report"
      accessibilityRole="button"
      className="flex-row items-center gap-2 rounded-xl py-1 active:bg-neutral-900"
      onPress={onPress}
    >
      <Chip color={color} size="sm" variant="soft">
        {`Safety: ${report.verdictLabel}`}
      </Chip>
      <Text className="flex-1 text-xs text-neutral-400" numberOfLines={1}>
        {flagged ? `${flagged} of ${report.checks.length} checks need a look. ` : 'All checks pass. '}
        {report.disclaimer}
      </Text>
      <Text className="text-xs font-medium text-sky-400">Full report ›</Text>
    </Pressable>
  )
}

function Stat({
  label,
  value,
  detail,
  tone,
}: {
  label: string
  value: string
  detail?: string
  tone?: 'buy' | 'sell'
}) {
  const color = tone === 'buy' ? 'text-green-500' : tone === 'sell' ? 'text-red-500' : 'text-white'
  return (
    <View className="flex-1 rounded-2xl bg-neutral-900 p-3">
      <Text className="text-xs text-neutral-400" numberOfLines={1}>
        {label}
      </Text>
      <Text adjustsFontSizeToFit className={`text-xl font-bold ${color}`} numberOfLines={1}>
        {value}
      </Text>
      {detail ? (
        <Text className="text-xs text-neutral-400" numberOfLines={1}>
          {detail}
        </Text>
      ) : null}
    </View>
  )
}

function RecentTrades({ trades }: { trades: Trade[] }) {
  if (trades.length === 0) return null
  return (
    <View className="overflow-hidden rounded-2xl bg-neutral-900">
      {trades.map((t) => (
        <View key={t.id} className="flex-row justify-between border-b border-neutral-800 px-4 py-2">
          <Text className={t.kind === 'buy' ? 'text-green-500' : 'text-red-500'}>
            {t.kind === 'buy' ? 'Buy' : 'Sell'}
          </Text>
          <Text className="text-white">{formatUsdCompact(t.volumeUsd)}</Text>
          <Text className="text-neutral-400">{new Date(t.timestamp).toLocaleTimeString()}</Text>
        </View>
      ))}
    </View>
  )
}

function IconButton({
  icon,
  label,
  onPress,
}: {
  icon: ComponentProps<typeof Ionicons>['name']
  label: string
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      className="h-12 w-12 items-center justify-center rounded-full bg-neutral-900 active:bg-neutral-800"
      hitSlop={6}
      onPress={onPress}
    >
      <Ionicons color="#FAFAFA" name={icon} size={22} />
    </Pressable>
  )
}
