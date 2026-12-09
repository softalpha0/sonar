/** "$6,200", "$1.2M", "$0.0042" */
export function formatUsd(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}$${trim(abs / 1_000_000_000)}B`;
  if (abs >= 1_000_000) return `${sign}$${trim(abs / 1_000_000)}M`;
  if (abs >= 1) return `${sign}$${Math.round(abs).toLocaleString('en-US')}`;
  if (abs === 0) return '$0';
  return `${sign}$${abs.toPrecision(2)}`;
}

/** Short form for stat tiles and lists, always one line: "$206.6K", "$14.2M", "$950", "$0.0042". */
export function formatUsdCompact(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}$${trim(abs / 1_000_000_000)}B`;
  if (abs >= 1_000_000) return `${sign}$${trim(abs / 1_000_000)}M`;
  // 999,950 and up would round to "1000K"; show it as millions instead.
  if (abs >= 999_950) return `${sign}$1M`;
  if (abs >= 1_000) return `${sign}$${trim(abs / 1_000)}K`;
  return formatUsd(value);
}

/** "₦3,500", "₦1,250,000" */
export function formatNgn(value: number): string {
  return `₦${Math.round(value).toLocaleString('en-US')}`;
}

/** Up to 4 significant decimals for small SOL amounts: 0.0016, 1.25 */
export function formatSol(value: number): string {
  if (value === 0) return '0 SOL';
  if (Math.abs(value) >= 1) return `${trim(value, 3)} SOL`;
  return `${Number(value.toPrecision(2))} SOL`;
}

/** "+12%", "-42%" */
export function formatPct(value: number, digits = 0): string {
  const rounded = value.toFixed(digits);
  return `${value > 0 ? '+' : ''}${rounded}%`;
}

/** "3 hours", "1 minute", "2 days" */
export function formatDuration(ms: number): string {
  const minutes = Math.max(0, Math.round(ms / 60_000));
  if (minutes < 60) return plural(Math.max(minutes, 1), 'minute');
  const hours = Math.round(minutes / 60);
  if (hours < 48) return plural(hours, 'hour');
  return plural(Math.round(hours / 24), 'day');
}

function plural(n: number, unit: string): string {
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
}

function trim(n: number, digits = 1): string {
  return String(Number(n.toFixed(digits)));
}
