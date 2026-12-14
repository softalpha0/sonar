/** Turns the social fields of CoinGecko's onchain token info into links that are safe to open. */
export interface TokenLinks {
  websites: string[];
  twitter: string | null;
  telegram: string | null;
  discord: string | null;
}

export interface TokenLinkFields {
  websites?: unknown;
  twitter_handle?: unknown;
  telegram_handle?: unknown;
  discord_url?: unknown;
}

const HANDLE = /^[A-Za-z0-9_]{1,64}$/;

/** Only plain http(s) URLs. Token creators write these fields, so anything else is dropped. */
function httpUrl(value: unknown, host?: RegExp): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (host && !host.test(url.hostname)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function handle(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const h = value.trim().replace(/^@/, '');
  return HANDLE.test(h) ? h : null;
}

export function tokenLinks(a: TokenLinkFields | null | undefined): TokenLinks {
  const websites = Array.isArray(a?.websites)
    ? [...new Set(a.websites.map((w) => httpUrl(w)).filter((w): w is string => w !== null))].slice(
        0,
        3,
      )
    : [];
  const twitter = handle(a?.twitter_handle);
  const telegram = handle(a?.telegram_handle);
  return {
    websites,
    twitter: twitter ? `https://x.com/${twitter}` : null,
    telegram: telegram ? `https://t.me/${telegram}` : null,
    discord: httpUrl(a?.discord_url, /(^|\.)discord\.(gg|com)$/),
  };
}
