import { base58Decode, isSolanaAddress } from '@sonar/shared';
import { unauthorized } from './errors';

/**
 * Wallet sign-in proof. The app signs "Sign in to Sonar · {ISO date} · {nonce}" with
 * Mobile Wallet Adapter at sign-in and sends it with each alerts request:
 *
 *   x-sonar-wallet:    base58 public key
 *   x-sonar-message:   base64 of the exact UTF-8 message that was signed
 *   x-sonar-signature: base64 (or base58) of the 64-byte ed25519 signature
 *
 * The proxy checks the signature and that the message is a Sonar sign-in from the last 30 days.
 * Stateless: no session store needed.
 */
export const SIGN_IN_PREFIX = 'Sign in to Sonar';
export const SIGN_IN_MAX_AGE_MS = 30 * 24 * 60 * 60_000;

export function buildSignInMessage(date: Date, nonce: string): string {
  return `${SIGN_IN_PREFIX} · ${date.toISOString()} · ${nonce}`;
}

function decodeBase64(value: string): Uint8Array {
  const bin = atob(value);
  return Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
}

function decodeSignature(value: string): Uint8Array {
  // Signatures are 64 bytes: 88 chars in base64, ~87–88 in base58. Try base64 first.
  try {
    const b = decodeBase64(value);
    if (b.length === 64) return b;
  } catch {
    // fall through to base58
  }
  try {
    const b = base58Decode(value);
    if (b.length === 64) return b;
  } catch {
    // fall through
  }
  throw unauthorized('x-sonar-signature is not a 64-byte signature');
}

export async function verifySignIn(
  headers: { wallet?: string; message?: string; signature?: string },
  nowMs = Date.now(),
): Promise<string> {
  const { wallet, message, signature } = headers;
  if (!wallet || !message || !signature) throw unauthorized('Sign in with your wallet first');
  if (!isSolanaAddress(wallet)) throw unauthorized('x-sonar-wallet is not a Solana address');

  let messageBytes: Uint8Array;
  let text: string;
  try {
    messageBytes = decodeBase64(message);
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(messageBytes);
  } catch {
    throw unauthorized('x-sonar-message must be base64 of the signed text');
  }
  if (!text.startsWith(SIGN_IN_PREFIX)) throw unauthorized('Not a Sonar sign-in message');
  const iso = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/.exec(text)?.[0];
  const signedAt = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(signedAt)) throw unauthorized('Sign-in message has no date');
  if (nowMs - signedAt > SIGN_IN_MAX_AGE_MS || signedAt - nowMs > 5 * 60_000) {
    throw unauthorized('Sign-in expired, please sign in again');
  }

  const sig = decodeSignature(signature);
  const pub = base58Decode(wallet);
  if (pub.length !== 32) throw unauthorized('x-sonar-wallet is not a 32-byte key');
  const key = await crypto.subtle.importKey('raw', pub, { name: 'Ed25519' }, false, ['verify']);
  const ok = await crypto.subtle.verify({ name: 'Ed25519' }, key, sig, messageBytes);
  if (!ok) throw unauthorized('Signature does not match the wallet');
  return wallet;
}
