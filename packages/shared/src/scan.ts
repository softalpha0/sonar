import { parseSolanaPayUrl, type SolanaPayRequest } from './pay';
import { isSolanaAddress } from './solana';

export type ScanResult =
  | { kind: 'token'; mint: string; source: 'address' | 'link' }
  | { kind: 'solanaPay'; request: SolanaPayRequest }
  | { kind: 'unknown'; text: string };

// Token page links we understand. Capture group 1 is the mint.
const LINK_PATTERNS: RegExp[] = [
  /solscan\.io\/token\/([1-9A-HJ-NP-Za-km-z]{32,44})/i,
  /geckoterminal\.com\/solana\/tokens\/([1-9A-HJ-NP-Za-km-z]{32,44})/i,
  /coingecko\.com\/.*solana\/tokens?\/([1-9A-HJ-NP-Za-km-z]{32,44})/i,
  /birdeye\.so\/(?:solana\/)?token\/([1-9A-HJ-NP-Za-km-z]{32,44})/i,
  /dexscreener\.com\/solana\/([1-9A-HJ-NP-Za-km-z]{32,44})/i,
  /jup\.ag\/(?:swap\/[^/?#]*-|tokens\/)([1-9A-HJ-NP-Za-km-z]{32,44})/i,
];

/**
 * Work out what a scanned QR code or pasted text points at (See → Token mode).
 * Note: a GeckoTerminal *pool* link or a dexscreener link may hold a pool address, not a mint;
 * the proxy's /token/:mint route will report "not found" in that case.
 */
export function parseScannedText(text: string): ScanResult {
  const trimmed = text.trim();
  if (trimmed.toLowerCase().startsWith('solana:')) {
    const request = parseSolanaPayUrl(trimmed);
    if (request) {
      // A Solana Pay URL with an amount is a payment; one with only spl-token is a token share.
      if (request.amount == null && request.splToken) {
        return { kind: 'token', mint: request.splToken, source: 'link' };
      }
      return { kind: 'solanaPay', request };
    }
    return { kind: 'unknown', text: trimmed };
  }
  if (isSolanaAddress(trimmed)) return { kind: 'token', mint: trimmed, source: 'address' };
  for (const re of LINK_PATTERNS) {
    const m = re.exec(trimmed);
    if (m?.[1]) return { kind: 'token', mint: m[1], source: 'link' };
  }
  return { kind: 'unknown', text: trimmed };
}
