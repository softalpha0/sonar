import { useStore } from '@nanostores/react'
import { buildFiatPayUrl, formatFiat } from '@sonar/shared'
import type { SolanaClusterId } from '@wallet-ui/react-native-kit'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useQuery } from '@tanstack/react-query'
import { Button } from 'heroui-native/button'
import { Input } from 'heroui-native/input'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Linking, Text, View } from 'react-native'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { usdcBalance } from '@/features/pay/data-access/execute-pay'
import { QrCode } from '@/features/pay/ui/qr-code'
import { CurrencyRow } from '@/features/see/ui/currency-row'
import { proxy } from '@/features/sonar/proxy'
import { $priceCurrency, setPriceCurrency } from '@/features/sonar/settings'
import { ellipsify } from '@/features/wallet/util/ellipsify'

const MAINNET = 'solana:mainnet' as SolanaClusterId
const WATCH_MS = 3_000

interface Request {
  url: string
  usdcAmount: number
  amount: number
  currency: string
  /** Merchant's USDC balance when the QR was shown; paid when it rises by the asked amount. */
  startBalance: number
}

/**
 * See → Pay (merchant side): type a price in your currency, show a Solana Pay QR asking for that much USDC,
 * and watch your USDC account until it arrives. The customer pays with Sonar or any Solana Pay wallet.
 */
export function PayMerchant() {
  const { account, connect } = useMobileWallet()
  const { client, cluster, setCluster } = useAppCluster()
  const currency = useStore($priceCurrency)
  const [amountText, setAmountText] = useState('')
  const [request, setRequest] = useState<Request | null>(null)
  const [paid, setPaid] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [starting, setStarting] = useState(false)

  const amount = Number(amountText.replace(/,/g, '.').replace(/[^\d.]/g, ''))
  const validAmount = Number.isFinite(amount) && amount > 0
  const onMainnet = cluster.id === MAINNET

  const fx = useQuery({
    queryKey: ['fx-usdc', currency],
    queryFn: () => proxy.fxUsdc(currency),
    staleTime: 60_000,
  })

  // While a QR is showing, check the merchant's USDC balance every few seconds.
  useEffect(() => {
    if (!request || paid || !account) return
    let stopped = false
    const check = async () => {
      const now = await usdcBalance(client, account.address)
      if (!stopped && now >= request.startBalance + request.usdcAmount - 0.000001) setPaid(true)
    }
    const timer = setInterval(() => void check(), WATCH_MS)
    return () => {
      stopped = true
      clearInterval(timer)
    }
  }, [request, paid, account, client])

  async function showQr() {
    if (!account || !fx.data || !validAmount) return
    setProblem(null)
    setStarting(true)
    try {
      const { url, usdcAmount } = buildFiatPayUrl({
        merchantWallet: account.address,
        amount,
        currency,
        usdcPrice: fx.data.price,
      })
      const startBalance = await usdcBalance(client, account.address)
      setPaid(false)
      setRequest({ url, usdcAmount, amount, currency, startBalance })
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Could not make the payment code.')
    } finally {
      setStarting(false)
    }
  }

  const reset = () => {
    setRequest(null)
    setPaid(false)
    setAmountText('')
  }

  if (!account) {
    return (
      <View className="items-center gap-4 rounded-2xl bg-neutral-900 p-6">
        <Text className="text-center text-base text-neutral-300">
          Connect the wallet that should receive the money. Customers pay into it in USDC.
        </Text>
        <Button onPress={() => void connect().catch(() => undefined)}>
          <Button.Label>Connect wallet</Button.Label>
        </Button>
      </View>
    )
  }

  if (!onMainnet) {
    return (
      <View className="gap-3 rounded-2xl bg-neutral-900 p-6">
        <Text className="text-neutral-300">Payments run on Solana mainnet. Your app is set to {cluster.label}.</Text>
        <Button onPress={() => setCluster(MAINNET)}>
          <Button.Label>Switch to Mainnet</Button.Label>
        </Button>
      </View>
    )
  }

  if (request) {
    return (
      <View className="gap-4">
        {paid ? (
          <View className="items-center gap-3 rounded-3xl bg-green-950 p-6">
            <Text className="text-5xl">✓</Text>
            <Text className="text-2xl font-bold text-white">Paid</Text>
            <Text className="text-center text-base text-green-200">
              {request.usdcAmount.toFixed(2)} USDC arrived for {formatFiat(request.amount, request.currency)}.
            </Text>
            <Button
              variant="outline"
              onPress={() => void Linking.openURL(`https://solscan.io/account/${account.address}#splTransfers`)}
            >
              <Button.Label>See it on Solscan</Button.Label>
            </Button>
          </View>
        ) : (
          <>
            <View className="items-center gap-1">
              <Text className="text-3xl font-bold text-white">{formatFiat(request.amount, request.currency)}</Text>
              <Text className="text-base text-neutral-400">{request.usdcAmount.toFixed(2)} USDC</Text>
            </View>
            <QrCode value={request.url} />
            <View className="flex-row items-center justify-center gap-2">
              <ActivityIndicator />
              <Text className="text-neutral-300">Waiting for payment…</Text>
            </View>
            <Text className="text-center text-xs text-neutral-500">
              Scan with Sonar (See → Token) or any wallet that reads Solana Pay. Paid into{' '}
              {ellipsify(account.address)}.
            </Text>
          </>
        )}
        <Button variant={paid ? 'primary' : 'outline'} onPress={reset}>
          <Button.Label>{paid ? 'New payment' : 'Cancel'}</Button.Label>
        </Button>
      </View>
    )
  }

  const usdcPreview = validAmount && fx.data ? Math.ceil((amount / fx.data.price) * 100 - 1e-9) / 100 : null

  return (
    <View className="gap-4">
      <View className="gap-2">
        <Text className="text-xs font-semibold uppercase tracking-wider text-neutral-400">Currency</Text>
        <CurrencyRow onChange={setPriceCurrency} value={currency} />
      </View>
      <View className="gap-2">
        <Text className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
          Price in {currency.toUpperCase()}
        </Text>
        <Input keyboardType="decimal-pad" onChangeText={setAmountText} placeholder="25" value={amountText} />
      </View>
      {fx.isError ? (
        <Text className="text-sm text-amber-400">Could not get the USDC price: {(fx.error as Error).message}</Text>
      ) : usdcPreview ? (
        <Text className="text-sm text-neutral-400">
          The customer pays {usdcPreview.toFixed(2)} USDC (1 USDC = {formatFiat(fx.data!.price, currency)}).
        </Text>
      ) : null}
      {problem ? <Text className="text-sm text-red-400">{problem}</Text> : null}
      <Button isDisabled={!validAmount || !fx.data || starting} size="lg" onPress={() => void showQr()}>
        <Button.Label>{starting ? 'Making the code…' : 'Show payment QR'}</Button.Label>
      </Button>
      <Text className="text-xs text-neutral-500">
        You receive USDC in your own wallet ({ellipsify(account.address)}). Sonar never holds the money.
      </Text>
    </View>
  )
}
