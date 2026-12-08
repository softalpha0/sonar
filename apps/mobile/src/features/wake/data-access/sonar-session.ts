import { buildSignInMessage, bytesToBase64, extractSignature } from '@sonar/shared'
import type { useMobileWallet } from '@wallet-ui/react-native-kit'
import * as SecureStore from 'expo-secure-store'

/**
 * Sonar sign-in: the wallet signs "Sign in to Sonar · {date} · {nonce}" once (Mobile Wallet Adapter).
 * The proxy accepts that signature for 30 days as proof of who owns the threshold alerts. We keep it
 * for 29 days, so it never expires halfway through a request. No private key ever leaves the wallet.
 */
export interface SonarSession {
  wallet: string
  message: string
  /** base64 of the 64-byte ed25519 signature */
  signature: string
  signedAt: number
}

type SignMessages = ReturnType<typeof useMobileWallet>['signMessages']

const KEEP_MS = 29 * 24 * 60 * 60_000
const keyFor = (wallet: string) => `sonar-session-${wallet}`

export async function loadSession(wallet: string): Promise<SonarSession | null> {
  try {
    const raw = await SecureStore.getItemAsync(keyFor(wallet))
    if (!raw) return null
    const s = JSON.parse(raw) as SonarSession
    return s.wallet === wallet && Date.now() - s.signedAt < KEEP_MS ? s : null
  } catch {
    return null
  }
}

function nonce(): string {
  const bytes = new Uint8Array(12)
  globalThis.crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Returns the saved session, or asks the wallet to sign a new sign-in message. */
export async function ensureSession(wallet: string, signMessages: SignMessages): Promise<SonarSession> {
  const saved = await loadSession(wallet)
  if (saved) return saved
  const now = new Date()
  const message = buildSignInMessage(now, nonce())
  const bytes = new TextEncoder().encode(message)
  const signed = await signMessages(bytes)
  if (!signed) throw new Error('The wallet did not return a signature.')
  const session: SonarSession = {
    wallet,
    message,
    signature: bytesToBase64(extractSignature(bytes, new Uint8Array(signed))),
    signedAt: now.getTime(),
  }
  await SecureStore.setItemAsync(keyFor(wallet), JSON.stringify(session))
  return session
}

export async function clearSession(wallet: string) {
  await SecureStore.deleteItemAsync(keyFor(wallet)).catch(() => undefined)
}

/** Headers the proxy checks in apps/proxy/src/auth.ts. */
export function sessionHeaders(s: SonarSession): Record<string, string> {
  return {
    'x-sonar-wallet': s.wallet,
    'x-sonar-message': bytesToBase64(new TextEncoder().encode(s.message)),
    'x-sonar-signature': s.signature,
  }
}
