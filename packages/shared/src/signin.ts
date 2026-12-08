/**
 * Sonar sign-in message. The app has the wallet sign it once (Mobile Wallet Adapter), then sends it
 * with alert requests; the proxy checks the signature (apps/proxy/src/auth.ts).
 */
export const SIGN_IN_PREFIX = 'Sign in to Sonar';

export function buildSignInMessage(date: Date, nonce: string): string {
  return `${SIGN_IN_PREFIX} · ${date.toISOString()} · ${nonce}`;
}

/**
 * Wallets answer a sign-messages request differently: some return the 64-byte signature, others the
 * message with the signature appended (the MWA "signed payload"). Returns the 64-byte signature.
 */
export function extractSignature(message: Uint8Array, signed: Uint8Array): Uint8Array {
  if (signed.length === 64) return signed;
  if (signed.length === message.length + 64) {
    for (let i = 0; i < message.length; i++) {
      if (signed[i] !== message[i]) throw new Error('Signed payload does not contain the message');
    }
    return signed.slice(message.length);
  }
  throw new Error(`Unexpected signed payload length ${signed.length}`);
}

export function bytesToBase64(bytes: Uint8Array): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]!;
    const b = bytes[i + 1];
    const c = bytes[i + 2];
    out += chars[a >> 2];
    out += chars[((a & 3) << 4) | ((b ?? 0) >> 4)];
    out += b === undefined ? '=' : chars[((b & 15) << 2) | ((c ?? 0) >> 6)];
    out += c === undefined ? '=' : chars[c & 63];
  }
  return out;
}
