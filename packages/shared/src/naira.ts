import { formatNgn, formatPct, formatSol } from './format';

// Non-breaking and thin spaces (U+00A0, U+2009) that OCR often returns.
const NBSP_CLASS = `[${String.fromCharCode(0xa0, 0x2009)}]`;

export interface NairaAmount {
  /** Amount in naira. */
  amount: number;
  /** The text that matched, e.g. "₦3,500". */
  raw: string;
  /** True when a currency marker (₦, N, NGN, #, naira) sat next to the number. */
  hasMarker: boolean;
  /** Character offset in the source text. */
  index: number;
}

// Markers before the number: ₦, NGN, N (only when not part of a word), # (common on Nigerian keyboards).
// Some OCR engines read ₦ as "N" with a stroke or as "H"; we accept ₦/N/NGN/# only, to keep false hits low.
const AMOUNT_RE =
  /(?:(₦|NGN|(?<![A-Za-z])N|#)\s?)?((?:\d{1,3}(?:[,\s]\d{3})+|\d+)(?:\.\d{1,2})?)\s?([kKmM](?![A-Za-z]))?(\s?(?:naira|NGN)\b)?/g;

/** Longest number (integer digits) accepted without a ₦ / N / NGN marker. */
const MAX_BARE_DIGITS = 8;

/**
 * Find naira amounts in OCR text.
 * Returned sorted by preference: amounts with a currency marker first, then larger first.
 */
export function parseNairaAmounts(text: string): NairaAmount[] {
  const found: NairaAmount[] = [];
  const normalised = text.replace(new RegExp(NBSP_CLASS, 'g'), ' ');
  for (const m of normalised.matchAll(AMOUNT_RE)) {
    const [raw, prefix, digits, suffix, trailing] = m;
    if (!digits) continue;
    // Thousands groups may use a space; only accept a space group when a marker is present,
    // otherwise "2 500" in unrelated text would merge two numbers.
    if (/\s/.test(digits) && !prefix && !trailing) continue;
    let amount = Number(digits.replace(/[,\s]/g, ''));
    if (!Number.isFinite(amount) || amount <= 0) continue;
    if (suffix) amount *= suffix.toLowerCase() === 'k' ? 1_000 : 1_000_000;
    const hasMarker = Boolean(prefix || trailing);
    // Barcodes, phone numbers and receipt numbers are long digit runs. Keep anything over 8 digits
    // only when ₦, N or NGN sits right next to it ("#" often starts an order number, so it doesn't count).
    const intDigits = digits.split('.')[0]!.replace(/[,\s]/g, '').length;
    if (intDigits > MAX_BARE_DIGITS && !(prefix && prefix !== '#') && !trailing) continue;
    // Bare numbers below 10 are almost never prices (quantities, sizes).
    if (!hasMarker && !suffix && amount < 10) continue;
    found.push({ amount, raw: raw.trim(), hasMarker, index: m.index ?? 0 });
  }
  return found.sort((a, b) => Number(b.hasMarker) - Number(a.hasMarker) || b.amount - a.amount);
}

/** The amount Sonar suggests first: the largest one next to a currency marker. */
export function pickBestNairaAmount(text: string): NairaAmount | null {
  return parseNairaAmounts(text)[0] ?? null;
}

export interface NairaInSol {
  ngn: number;
  solToday: number;
  /** SOL the same naira would have bought on the chosen date. */
  solThen: number;
  /** What that SOL is worth in naira today. */
  worthNowNgn: number;
  /** Percent change from ngn to worthNowNgn. */
  changePct: number;
}

/** AGENTS.md section 6.3. */
export function nairaInSol(ngn: number, solNgnToday: number, solNgnOnDate: number): NairaInSol {
  if (!(ngn > 0) || !(solNgnToday > 0) || !(solNgnOnDate > 0)) {
    throw new Error('Amounts and SOL/NGN rates must be positive numbers');
  }
  const solToday = ngn / solNgnToday;
  const solThen = ngn / solNgnOnDate;
  const worthNowNgn = solThen * solNgnToday;
  return { ngn, solToday, solThen, worthNowNgn, changePct: (worthNowNgn / ngn - 1) * 100 };
}

/** "₦3,500 = 0.0016 SOL today. Put into SOL on 8 Dec 2025, it would be ₦4,100 now (+17%)." */
export function describeNairaInSol(result: NairaInSol, dateLabel: string): string {
  return (
    `${formatNgn(result.ngn)} = ${formatSol(result.solToday)} today. ` +
    `Put into SOL on ${dateLabel}, it would be ${formatNgn(result.worthNowNgn)} now (${formatPct(result.changePct)}).`
  );
}
