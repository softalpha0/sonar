import {
  formatUsd,
  maxSpendableSol,
  SOL_DECIMALS,
  solscanTxUrl,
  summarizeQuote,
  SWAP_CONFIG,
  toBaseUnits,
  WSOL_MINT,
} from '@sonar/shared'
import type { SolanaClusterId } from '@wallet-ui/react-native-kit'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Button } from 'heroui-native/button'
import { Input } from 'heroui-native/input'
import { useEffect, useState } from 'react'
import { ActivityIndicator, KeyboardAvoidingView, Linking, Modal, Pressable, Text, View } from 'react-native'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { useHoldings } from '@/features/feel/data-access/use-holdings'
import { executeSwap, SwapError, type SwapStep } from '@/features/swap/data-access/execute-swap'
import { proxy } from '@/features/sonar/proxy'

const MAINNET = 'solana:mainnet' as SolanaClusterId

export interface SwapToken {
  mint: string
  symbol: string
  decimals: number | null
}

type Phase =
  | { kind: 'form' }
  | { kind: SwapStep }
  | { kind: 'done'; signature: string }
  | { kind: 'error'; message: string; signature?: string }

const STEP_TEXT: Record<SwapStep, string> = {
  building: 'Building the swap…',
  signing: 'Approve it in your wallet…',
  confirming: 'Waiting for the network to confirm…',
}

/**
 * Buy a token with SOL, or sell it for SOL, through Jupiter. Quote → review → sign in the wallet (MWA) →
 * confirmed, with a Solscan link. Mainnet only: Jupiter has no devnet.
 */
export function SwapSheet({
  visible,
  side,
  token,
  onClose,
  initialAmount,
}: {
  visible: boolean
  side: 'buy' | 'sell'
  token: SwapToken
  onClose: () => void
  /** Pre-filled amount of the token being spent. Give the sheet a new key when this changes. */
  initialAmount?: string
}) {
  const wallet = useMobileWallet()
  const { account } = wallet
  const { client, cluster, setCluster } = useAppCluster()
  const queryClient = useQueryClient()
  const onMainnet = cluster.id === MAINNET

  const [amountText, setAmountText] = useState(initialAmount ?? '')
  const [slippageBps, setSlippageBps] = useState<number>(SWAP_CONFIG.defaultSlippageBps)
  const [phase, setPhase] = useState<Phase>({ kind: 'form' })
  const [confirmRisky, setConfirmRisky] = useState(false)

  const buying = side === 'buy'
  const inputMint = buying ? WSOL_MINT : token.mint
  const outputMint = buying ? token.mint : WSOL_MINT
  const inDecimals = buying ? SOL_DECIMALS : token.decimals
  const outDecimals = buying ? token.decimals : SOL_DECIMALS
  const inSymbol = buying ? 'SOL' : token.symbol
  const outSymbol = buying ? token.symbol : 'SOL'

  const solBalance = useQuery({
    queryKey: ['sol-balance', account?.address, cluster.id],
    queryFn: async () => (await client.rpc.getBalance(account!.address, { commitment: 'confirmed' }).send()).value,
    enabled: visible && Boolean(account) && onMainnet,
  })
  const holdings = useHoldings(visible && !buying ? account?.address : undefined)
  const tokenBalance = holdings.data?.find((h) => h.mint === token.mint)?.amount ?? 0

  const maxAmount = buying
    ? solBalance.data !== undefined
      ? maxSpendableSol(solBalance.data)
      : null
    : account
      ? tokenBalance
      : null

  const debouncedAmount = useDebounced(amountText.trim().replace(',', '.'), 500)
  const amountUnits = toUnits(debouncedAmount, inDecimals)
  const amountNumber = Number(debouncedAmount)
  const overBalance = maxAmount !== null && amountUnits !== null && amountNumber > maxAmount

  const quote = useQuery({
    queryKey: ['quote', inputMint, outputMint, amountUnits, slippageBps],
    queryFn: async () => {
      const q = await proxy.swapQuote({ inputMint, outputMint, amount: amountUnits!, slippageBps })
      if (!q?.outAmount) throw new Error('No quote right now. Try again in a moment.')
      return q
    },
    enabled: visible && phase.kind === 'form' && amountUnits !== null && outDecimals !== null,
    refetchInterval: 15_000,
    retry: 1,
  })
  const summary =
    quote.data && inDecimals !== null && outDecimals !== null
      ? summarizeQuote(quote.data, inDecimals, outDecimals)
      : null

  // Fresh form each time the sheet opens.
  useEffect(() => {
    if (!visible) return
    return () => {
      setAmountText(initialAmount ?? '')
      setPhase({ kind: 'form' })
      setConfirmRisky(false)
    }
  }, [visible, initialAmount])

  const busy = phase.kind === 'building' || phase.kind === 'signing' || phase.kind === 'confirming'
  const closeIfIdle = () => {
    if (!busy) onClose()
  }

  async function confirm() {
    if (!quote.data || !summary) return
    if (summary.impactLevel === 'veryHigh' && !confirmRisky) {
      setConfirmRisky(true)
      return
    }
    try {
      const owner = account ?? (await wallet.connect())
      const signature = await executeSwap({
        quote: quote.data,
        owner: owner.address,
        client,
        signAndSendTransaction: wallet.signAndSendTransaction,
        onStep: (step) => setPhase({ kind: step }),
      })
      setPhase({ kind: 'done', signature })
      queryClient.invalidateQueries({ queryKey: ['holdings'] })
      queryClient.invalidateQueries({ queryKey: ['sol-balance'] })
    } catch (e) {
      const message = e instanceof Error ? friendlyWalletError(e.message) : 'Something went wrong.'
      setPhase({ kind: 'error', message, signature: e instanceof SwapError ? e.signature : undefined })
    }
  }

  return (
    <Modal animationType="slide" onRequestClose={closeIfIdle} transparent visible={visible}>
      <KeyboardAvoidingView behavior="padding" className="flex-1 justify-end">
        <Pressable accessibilityLabel="Close" className="absolute inset-0 bg-black/60" onPress={closeIfIdle} />
        <View className="gap-4 rounded-t-3xl bg-neutral-950 px-5 pb-8 pt-5">
          <View className="h-1 w-10 self-center rounded-full bg-neutral-700" />
          <View className="flex-row items-center justify-between">
            <Text className="flex-1 text-xl font-bold text-white" numberOfLines={1}>
              {buying ? `Buy ${token.symbol}` : `Sell ${token.symbol}`}
            </Text>
            {/* Hidden while the wallet is signing or the swap is confirming: closing then would hide the result. */}
            {busy ? null : (
              <Pressable
                accessibilityLabel="Close"
                accessibilityRole="button"
                className="flex-row items-center gap-1 rounded-full bg-neutral-800 px-3 py-2"
                hitSlop={8}
                onPress={onClose}
              >
                <Ionicons color="#D4D4D4" name="close" size={18} />
                <Text className="text-sm text-neutral-200">Close</Text>
              </Pressable>
            )}
          </View>

          {phase.kind === 'done' ? (
            <Done signature={phase.signature} onClose={onClose} />
          ) : busy ? (
            <View className="items-center gap-3 py-8">
              <ActivityIndicator />
              <Text className="text-neutral-300">{STEP_TEXT[phase.kind as SwapStep]}</Text>
            </View>
          ) : !onMainnet ? (
            <View className="gap-3">
              <Text className="text-neutral-300">Swaps run on Solana mainnet. Your app is set to {cluster.label}.</Text>
              <Button onPress={() => setCluster(MAINNET)}>
                <Button.Label>Switch to Mainnet</Button.Label>
              </Button>
            </View>
          ) : inDecimals === null || outDecimals === null ? (
            <Text className="text-neutral-300">
              {"We don't know this token's decimals, so we can't price a swap safely."}
            </Text>
          ) : (
            <View className="gap-4">
              <View className="gap-2">
                <View className="flex-row items-center justify-between">
                  <Text className="text-sm text-neutral-400">You pay ({inSymbol})</Text>
                  {maxAmount !== null ? (
                    <Pressable hitSlop={8} onPress={() => setAmountText(String(maxAmount))}>
                      <Text className="text-sm text-sky-400">
                        Max {maxAmount.toLocaleString('en-US', { maximumFractionDigits: 6 })}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
                <Input
                  keyboardType="decimal-pad"
                  onChangeText={(t) => {
                    setAmountText(t)
                    setConfirmRisky(false)
                  }}
                  placeholder="0.0"
                  value={amountText}
                />
                {!buying && account && holdings.data && tokenBalance === 0 ? (
                  <Text className="text-sm text-amber-400">This wallet holds no {token.symbol}.</Text>
                ) : null}
                {overBalance ? (
                  <Text className="text-sm text-amber-400">
                    {"That's more than you can spend ("}
                    {maxAmount} {inSymbol}
                    {buying ? ', after keeping some SOL for fees' : ''}).
                  </Text>
                ) : null}
              </View>

              <View className="flex-row items-center gap-2">
                <Text className="text-sm text-neutral-400">Slippage</Text>
                {SWAP_CONFIG.slippageOptionsBps.map((bps) => (
                  <Pressable
                    key={bps}
                    accessibilityRole="button"
                    className={`rounded-full px-3 py-2 ${slippageBps === bps ? 'bg-sky-600' : 'bg-neutral-800'}`}
                    onPress={() => setSlippageBps(bps)}
                  >
                    <Text className="text-sm text-white">{bps / 100}%</Text>
                  </Pressable>
                ))}
              </View>

              <QuoteBox
                loading={quote.isFetching && !summary}
                error={quote.error ? (quote.error as Error).message : null}
                summary={summary}
                outSymbol={outSymbol}
                hasAmount={amountUnits !== null}
              />

              {phase.kind === 'error' ? (
                <View className="gap-1">
                  <Text className="text-sm text-red-400">{phase.message}</Text>
                  {phase.signature ? <SolscanLink signature={phase.signature} /> : null}
                </View>
              ) : null}

              <Button
                isDisabled={!summary || overBalance || quote.isFetching}
                onPress={() => void confirm()}
                variant={confirmRisky ? 'danger' : 'primary'}
              >
                <Button.Label>
                  {!account
                    ? 'Connect wallet and swap'
                    : confirmRisky
                      ? 'Price impact is very high. Swap anyway?'
                      : `Confirm ${buying ? 'buy' : 'sell'}`}
                </Button.Label>
              </Button>
              <Text className="text-center text-xs text-neutral-500">
                You sign in your own wallet. Sonar never holds your keys. Routed by Jupiter.
              </Text>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

function QuoteBox({
  loading,
  error,
  summary,
  outSymbol,
  hasAmount,
}: {
  loading: boolean
  error: string | null
  summary: ReturnType<typeof summarizeQuote> | null
  outSymbol: string
  hasAmount: boolean
}) {
  if (!hasAmount) return <Text className="text-sm text-neutral-500">Enter an amount to get a quote.</Text>
  if (loading) return <ActivityIndicator />
  if (error) return <Text className="text-sm text-red-400">{error}</Text>
  if (!summary) return null
  const impactColor =
    summary.impactLevel === 'veryHigh'
      ? 'text-red-400'
      : summary.impactLevel === 'high'
        ? 'text-amber-400'
        : 'text-white'
  return (
    <View className="gap-2 rounded-2xl bg-neutral-900 p-4">
      <Row label="You get about" value={`${fmt(summary.outAmount)} ${outSymbol}`} />
      <Row label="At least" value={`${fmt(summary.minOutAmount)} ${outSymbol}`} />
      <Row label="Price impact" value={`${summary.priceImpactPct.toFixed(2)}%`} valueClass={impactColor} />
      <Row label="Route" value={summary.route} />
      {summary.usdValue !== null ? <Row label="Value" value={formatUsd(summary.usdValue)} /> : null}
      {summary.impactLevel !== 'ok' ? (
        <Text className={`text-xs ${impactColor}`}>
          Your trade moves the price a lot. A smaller amount gets a better price.
        </Text>
      ) : null}
    </View>
  )
}

function Row({ label, value, valueClass = 'text-white' }: { label: string; value: string; valueClass?: string }) {
  return (
    <View className="flex-row justify-between gap-4">
      <Text className="text-sm text-neutral-400">{label}</Text>
      <Text className={`flex-shrink text-right text-sm font-medium ${valueClass}`} numberOfLines={1}>
        {value}
      </Text>
    </View>
  )
}

function Done({ signature, onClose }: { signature: string; onClose: () => void }) {
  return (
    <View className="gap-4 py-4">
      <Text className="text-lg text-green-400">Swap confirmed.</Text>
      <SolscanLink signature={signature} />
      <Button onPress={onClose}>
        <Button.Label>Done</Button.Label>
      </Button>
    </View>
  )
}

function SolscanLink({ signature }: { signature: string }) {
  return (
    <Pressable accessibilityRole="link" onPress={() => Linking.openURL(solscanTxUrl(signature)).catch(() => undefined)}>
      <Text className="text-sm text-sky-400 underline">View on Solscan</Text>
    </Pressable>
  )
}

function fmt(n: number): string {
  return n.toLocaleString('en-US', { maximumFractionDigits: n >= 1 ? 4 : 8 })
}

function toUnits(text: string, decimals: number | null): string | null {
  if (decimals === null || !text || Number(text) <= 0) return null
  try {
    const units = toBaseUnits(text, decimals)
    return /^0*$/.test(units) ? null : units
  } catch {
    return null
  }
}

function friendlyWalletError(message: string): string {
  if (/declin|reject|cancel/i.test(message)) return 'You cancelled in the wallet. Nothing was swapped.'
  if (/no.*wallet|not found|activity/i.test(message)) return 'No wallet app answered. Is one installed?'
  return message
}

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}
