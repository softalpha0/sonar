import Ionicons from '@expo/vector-icons/Ionicons'
import { useStore } from '@nanostores/react'
import { useQueryClient } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { Button } from 'heroui-native/button'
import { useState } from 'react'
import { Modal, Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { $onboarded, setOnboarded } from '@/features/sonar/settings'
import { ensureSession } from '@/features/wake/data-access/sonar-session'
import { ellipsify } from '@/features/wallet/util/ellipsify'

const CARDS: { icon: keyof typeof Ionicons.glyphMap; color: string; title: string; text: string }[] = [
  {
    icon: 'pulse',
    color: '#0EA5E9',
    title: 'Feel the market',
    text: 'Pick a Solana token. Your phone clicks faster as buyers pile in and thuds on big sells. Keep it in your pocket.',
  },
  {
    icon: 'scan',
    color: '#22C55E',
    title: 'See before you buy',
    text: 'Scan a token for a plain-language safety report. Point the camera at a ₦ price to see it in SOL.',
  },
  {
    icon: 'alarm',
    color: '#F97316',
    title: 'Wake before a dump',
    text: 'A full-screen alarm when a token you watch is dumping, and alerts for the prices you care about.',
  },
]

const CONNECT_STEP = CARDS.length

/**
 * First run only: three cards, then connect a wallet and sign in (Mobile Wallet Adapter).
 * Shown as a layer over the app, like the Wake alarm, so it never fights the tab navigator.
 */
export function OnboardingGate() {
  const onboarded = useStore($onboarded)
  const [step, setStep] = useState(0)
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [signedIn, setSignedIn] = useState(false)
  const { account, connect, signMessages } = useMobileWallet()
  const queryClient = useQueryClient()
  const insets = useSafeAreaInsets()

  const finish = () => setOnboarded(true)

  async function connectWallet() {
    setProblem(null)
    setBusy(true)
    try {
      await connect()
    } catch (e) {
      setProblem(friendly(e))
    } finally {
      setBusy(false)
    }
  }

  async function signIn() {
    if (!account) return
    setProblem(null)
    setBusy(true)
    try {
      const session = await ensureSession(account.address, signMessages)
      queryClient.setQueryData(['sonar-session', account.address], session)
      setSignedIn(true)
    } catch (e) {
      setProblem(friendly(e))
    } finally {
      setBusy(false)
    }
  }

  const card = CARDS[step]

  return (
    <Modal animationType="fade" onRequestClose={() => undefined} statusBarTranslucent visible={!onboarded}>
      {/* Plain View + insets: Uniwind does not style SafeAreaView, which left everything bunched at the top. */}
      <View className="flex-1 bg-black px-6" style={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24 }}>
        <View className="flex-row justify-end py-3">
          <Pressable accessibilityRole="button" hitSlop={8} onPress={finish}>
            <Text className="text-base text-neutral-400">Skip</Text>
          </Pressable>
        </View>

        {card ? (
          <View className="flex-1 justify-center gap-6">
            <View
              className="h-24 w-24 items-center justify-center self-center rounded-3xl"
              style={{ backgroundColor: `${card.color}26` }}
            >
              <Ionicons color={card.color} name={card.icon} size={52} />
            </View>
            <Text className="text-center text-3xl font-bold text-white">{card.title}</Text>
            <Text className="text-center text-lg leading-relaxed text-neutral-300">{card.text}</Text>
          </View>
        ) : (
          <View className="flex-1 justify-center gap-5">
            <Text className="text-center text-3xl font-bold text-white">Connect your wallet</Text>
            <Text className="text-center text-base leading-relaxed text-neutral-300">
              Sonar never holds your keys. Your wallet app approves every sign-in and every swap.
            </Text>
            <Step
              done={Boolean(account)}
              label={account ? `Connected ${ellipsify(account.address)}` : 'Connect a wallet'}
              number={1}
            />
            <Step
              done={signedIn}
              label={signedIn ? 'Signed in' : 'Sign a short message to sign in. It costs nothing.'}
              number={2}
            />
            {problem ? <Text className="text-center text-sm text-red-400">{problem}</Text> : null}
          </View>
        )}

        <View className="gap-4">
          <View className="flex-row justify-center gap-2">
            {[...CARDS, null].map((_, i) => (
              <View className={`h-2 rounded-full ${i === step ? 'w-6 bg-sky-400' : 'w-2 bg-neutral-700'}`} key={i} />
            ))}
          </View>
          {step < CONNECT_STEP ? (
            <Button size="lg" onPress={() => setStep(step + 1)}>
              <Button.Label>{step === CONNECT_STEP - 1 ? 'Get started' : 'Next'}</Button.Label>
            </Button>
          ) : !account ? (
            <Button isDisabled={busy} size="lg" onPress={() => void connectWallet()}>
              <Button.Label>{busy ? 'Waiting for wallet…' : 'Connect wallet'}</Button.Label>
            </Button>
          ) : !signedIn ? (
            <Button isDisabled={busy} size="lg" onPress={() => void signIn()}>
              <Button.Label>{busy ? 'Waiting for wallet…' : 'Sign in'}</Button.Label>
            </Button>
          ) : (
            <Button size="lg" onPress={finish}>
              <Button.Label>Open Sonar</Button.Label>
            </Button>
          )}
          {step === CONNECT_STEP && !signedIn ? (
            <Pressable accessibilityRole="button" className="items-center py-1" onPress={finish}>
              <Text className="text-sm text-neutral-400">Look around first</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </Modal>
  )
}

function Step({ number, label, done }: { number: number; label: string; done: boolean }) {
  return (
    <View className="flex-row items-center gap-3 rounded-2xl bg-neutral-900 p-4">
      <View className={`h-8 w-8 items-center justify-center rounded-full ${done ? 'bg-green-600' : 'bg-neutral-700'}`}>
        {done ? (
          <Ionicons color="white" name="checkmark" size={18} />
        ) : (
          <Text className="font-bold text-white">{number}</Text>
        )}
      </View>
      <Text className="flex-1 text-base text-neutral-200">{label}</Text>
    </View>
  )
}

function friendly(e: unknown): string {
  const message = e instanceof Error ? e.message : String(e)
  if (/declin|reject|cancel/i.test(message)) return 'You cancelled in the wallet. Try again when ready.'
  if (/no.*wallet|not found|activity/i.test(message)) {
    return 'No wallet app answered. Install a Solana wallet (or the Fake Wallet for testing) and try again.'
  }
  return message
}
