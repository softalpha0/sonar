import { isSolanaAddress } from '@sonar/shared';
import { badRequest } from './errors';

export function requireAddress(value: string | undefined, name = 'address'): string {
  if (!value || !isSolanaAddress(value)) throw badRequest(`${name} must be a Solana address`);
  return value;
}

export function optionalAddress(value: string | undefined, name: string): string | undefined {
  if (value === undefined || value === '') return undefined;
  return requireAddress(value, name);
}

/**
 * Accept DD-MM-YYYY (what the app sends, per the brief) or YYYY-MM-DD.
 * Returns YYYY-MM-DD, which is what CoinGecko's /coins/{id}/history documents now.
 */
export function parseDateParam(value: string): string {
  let y: string, m: string, d: string;
  const dmy = /^(\d{2})-(\d{2})-(\d{4})$/.exec(value);
  const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (dmy) [, d, m, y] = dmy as unknown as [string, string, string, string];
  else if (ymd) [, y, m, d] = ymd as unknown as [string, string, string, string];
  else throw badRequest('date must be DD-MM-YYYY or YYYY-MM-DD');
  const iso = `${y}-${m}-${d}`;
  const t = Date.parse(`${iso}T00:00:00Z`);
  if (!Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== iso) {
    throw badRequest('date is not a real calendar date');
  }
  if (t > Date.now()) throw badRequest('date is in the future');
  return iso;
}
