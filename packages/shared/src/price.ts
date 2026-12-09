import { formatPct, formatSol } from './format';

/**
 * See → Price mode: read a price in any common currency from OCR text, and turn it into SOL today
 * and on a past date (AGENTS.md 6.3, widened from naira only to every currency CoinGecko prices SOL in).
 */

export interface Currency {
  /** CoinGecko vs_currency id, lowercase ("usd"). */
  code: string;
  /** How people write it ("$", "₦", "Rp"). */
  symbol: string;
  name: string;
  /** Usual decimals on a price tag (0 for yen, won, rupiah). */
  decimals: 0 | 2;
}

/** Only currencies CoinGecko's /simple/price supports as vs_currencies (checked live, Dec 2026). */
export const CURRENCIES: readonly Currency[] = [
  { code: 'usd', symbol: '$', name: 'US dollar', decimals: 2 },
  { code: 'eur', symbol: '€', name: 'Euro', decimals: 2 },
  { code: 'gbp', symbol: '£', name: 'British pound', decimals: 2 },
  { code: 'ngn', symbol: '₦', name: 'Nigerian naira', decimals: 2 },
  { code: 'inr', symbol: '₹', name: 'Indian rupee', decimals: 2 },
  { code: 'jpy', symbol: '¥', name: 'Japanese yen', decimals: 0 },
  { code: 'cny', symbol: 'CN¥', name: 'Chinese yuan', decimals: 2 },
  { code: 'cad', symbol: 'C$', name: 'Canadian dollar', decimals: 2 },
  { code: 'aud', symbol: 'A$', name: 'Australian dollar', decimals: 2 },
  { code: 'brl', symbol: 'R$', name: 'Brazilian real', decimals: 2 },
  { code: 'mxn', symbol: 'MX$', name: 'Mexican peso', decimals: 2 },
  { code: 'zar', symbol: 'R', name: 'South African rand', decimals: 2 },
  { code: 'php', symbol: '₱', name: 'Philippine peso', decimals: 2 },
  { code: 'try', symbol: '₺', name: 'Turkish lira', decimals: 2 },
  { code: 'idr', symbol: 'Rp', name: 'Indonesian rupiah', decimals: 0 },
  { code: 'krw', symbol: '₩', name: 'South Korean won', decimals: 0 },
  { code: 'pkr', symbol: 'Rs', name: 'Pakistani rupee', decimals: 2 },
  { code: 'aed', symbol: 'AED', name: 'UAE dirham', decimals: 2 },
  { code: 'sgd', symbol: 'S$', name: 'Singapore dollar', decimals: 2 },
  { code: 'chf', symbol: 'CHF', name: 'Swiss franc', decimals: 2 },
];

const BY_CODE = new Map(CURRENCIES.map((c) => [c.code, c]));

export function currencyFor(code: string): Currency | null {
  return BY_CODE.get(code.toLowerCase()) ?? null;
}

export function isSupportedCurrency(code: string): boolean {
  return BY_CODE.has(code.toLowerCase());
}

/**
 * What can sit in front of a number, and which currency it means. Ambiguous signs go to the most
 * likely currency ("$" → USD, "¥" → JPY, "N" and "#" → naira, as on Nigerian price tags); the user
 * can always switch the currency on screen.
 */
const PREFIX_MARKERS: Record<string, string> = {
  US$: 'usd',
  MX$: 'mxn',
  'CN¥': 'cny',
  C$: 'cad',
  A$: 'aud',
  R$: 'brl',
  S$: 'sgd',
  $: 'usd',
  '€': 'eur',
  '£': 'gbp',
  '₦': 'ngn',
  '₹': 'inr',
  '¥': 'jpy',
  '₱': 'php',
  '₺': 'try',
  '₩': 'krw',
  Rp: 'idr',
  'Rs.': 'inr',
  Rs: 'inr',
  N: 'ngn',
  '#': 'ngn',
  R: 'zar',
};

/** Words or signs written after the number: "3,50 €", "2,500 naira", "20 USD". */
const SUFFIX_MARKERS: Record<string, string> = {
  '€': 'eur',
  naira: 'ngn',
  dollars: 'usd',
  euros: 'eur',
  pounds: 'gbp',
  rupees: 'inr',
};

const CODES = CURRENCIES.map((c) => c.code.toUpperCase());

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const byLength = (a: string, b: string) => b.length - a.length;

// Longest first so "US$" wins over "$" and "Rs." over "Rs". Letter markers must not be the end of a word
// ("NOKIA 3310" has no naira sign in it).
const PREFIX_ALT = [...CODES, ...Object.keys(PREFIX_MARKERS)].sort(byLength).map(escape).join('|');
const SUFFIX_ALT = [...CODES, ...Object.keys(SUFFIX_MARKERS)].sort(byLength).map(escape).join('|');

// Non-breaking and thin spaces (U+00A0, U+2009) that OCR often returns.
const NBSP_RE = new RegExp(`[${String.fromCharCode(0xa0, 0x2009)}]`, 'g');

const AMOUNT_RE = new RegExp(
  `(?:(?<![A-Za-z])(${PREFIX_ALT})\\s?)?` + // 1: prefix marker
    // 2: whole part, thousands with , or space ("3,500") or with . ("25.000", as in Europe and Indonesia;
    // a dot followed by exactly three digits is never a price's cents).
    `((?:\\d{1,3}(?:[,\\s]\\d{3})+|\\d{1,3}(?:\\.\\d{3})+|\\d+))` +
    `(?:[.,](\\d{1,2})(?!\\d))?` + // 3: decimals: ".99" or European ",50"
    `\\s?([kKmM](?![A-Za-z]))?` + // 4: k / m shorthand
    `(?:\\s?(${SUFFIX_ALT})(?![A-Za-z]))?`, // 5: suffix marker
  'g',
);

export interface PriceAmount {
  amount: number;
  /** The text that matched, e.g. "₦3,500" or "€12,50". */
  raw: string;
  /** Currency the marker points to, or null for a bare number. */
  currency: string | null;
  /** True when a currency marker sat next to the number. */
  hasMarker: boolean;
  /** Character offset in the source text. */
  index: number;
}

/** Longest number (integer digits) accepted without a currency marker. */
const MAX_BARE_DIGITS = 8;

function markerCurrency(marker: string | undefined, table: Record<string, string>): string | null {
  if (!marker) return null;
  if (CODES.includes(marker)) return marker.toLowerCase();
  return table[marker] ?? null;
}

/**
 * Find prices in OCR text.
 * Returned sorted by preference: amounts with a currency marker first, then larger first.
 */
export function parsePriceAmounts(text: string): PriceAmount[] {
  const found: PriceAmount[] = [];
  const normalised = text.replace(NBSP_RE, ' ');
  for (const m of normalised.matchAll(AMOUNT_RE)) {
    const [raw, prefix, whole, decimals, shorthand, suffix] = m;
    if (!whole) continue;
    // Thousands groups may use a space; only accept a space group when a marker is present,
    // otherwise "2 500" in unrelated text would merge two numbers.
    if (/\s/.test(whole) && !prefix && !suffix) continue;
    let amount = Number(whole.replace(/[,.\s]/g, '') + (decimals ? `.${decimals}` : ''));
    if (!Number.isFinite(amount) || amount <= 0) continue;
    if (shorthand) amount *= shorthand.toLowerCase() === 'k' ? 1_000 : 1_000_000;
    const currency =
      markerCurrency(prefix, PREFIX_MARKERS) ?? markerCurrency(suffix, SUFFIX_MARKERS);
    const hasMarker = Boolean(prefix || suffix);
    // Barcodes, phone numbers and receipt numbers are long digit runs. Keep anything over 8 digits
    // only when a real currency marker sits right next to it ("#" often starts an order number).
    const intDigits = whole.replace(/[,.\s]/g, '').length;
    if (intDigits > MAX_BARE_DIGITS && !(prefix && prefix !== '#') && !suffix) continue;
    // Bare numbers below 10 are almost never prices (quantities, sizes).
    if (!hasMarker && !shorthand && amount < 10) continue;
    found.push({ amount, raw: raw.trim(), currency, hasMarker, index: m.index ?? 0 });
  }
  return found.sort((a, b) => Number(b.hasMarker) - Number(a.hasMarker) || b.amount - a.amount);
}

/** The amount Sonar suggests first: the largest one next to a currency marker. */
export function pickBestPrice(text: string): PriceAmount | null {
  return parsePriceAmounts(text)[0] ?? null;
}

/** "$12.50", "₦3,500", "¥1,200", "Rp 25,000", "CHF 9.90" */
export function formatFiat(value: number, code: string): string {
  const c = currencyFor(code);
  const symbol = c?.symbol ?? code.toUpperCase();
  // Big amounts read better without cents; small ones need them.
  const digits = c?.decimals === 0 || Math.abs(value) >= 1000 ? 0 : 2;
  const number = Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  const space = /[A-Za-z]$/.test(symbol) ? ' ' : '';
  return `${value < 0 ? '-' : ''}${symbol}${space}${number}`;
}

export interface FiatInSol {
  amount: number;
  solToday: number;
  /** SOL the same money would have bought on the chosen date. */
  solThen: number;
  /** What that SOL is worth in the same currency today. */
  worthNow: number;
  /** Percent change from amount to worthNow. */
  changePct: number;
}

/** AGENTS.md section 6.3, for any currency: rates are the price of 1 SOL in that currency. */
export function fiatInSol(amount: number, solToday: number, solOnDate: number): FiatInSol {
  if (!(amount > 0) || !(solToday > 0) || !(solOnDate > 0)) {
    throw new Error('Amounts and SOL prices must be positive numbers');
  }
  const sToday = amount / solToday;
  const solThen = amount / solOnDate;
  const worthNow = solThen * solToday;
  return { amount, solToday: sToday, solThen, worthNow, changePct: (worthNow / amount - 1) * 100 };
}

/** "$25.00 = 0.14 SOL today. Put into SOL on 8 Dec 2025, it would be $20.10 now (-20%)." */
export function describeFiatInSol(result: FiatInSol, code: string, dateLabel: string): string {
  return (
    `${formatFiat(result.amount, code)} = ${formatSol(result.solToday)} today. ` +
    `Put into SOL on ${dateLabel}, it would be ${formatFiat(result.worthNow, code)} now (${formatPct(result.changePct)}).`
  );
}
