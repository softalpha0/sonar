import type { Trade } from '../../src/types';

/**
 * A busy 10-second stretch on a mid-size Solana meme pool (~$82k liquidity),
 * shaped like normalised CoinGecko pool trades. Times are relative to NOW.
 */
export const NOW = Date.parse('2026-12-07T14:30:10Z');
export const POOL_LIQUIDITY_USD = 82_400;

let n = 0;
function t(kind: 'buy' | 'sell', volumeUsd: number, secondsAgo: number, priceUsd = 0.00412): Trade {
  n += 1;
  const txHash = `5xQ${n.toString().padStart(3, '0')}fixtureTxHashForSonarTests${kind}`;
  return {
    id: `solana_${300_000_000 + n}_${txHash}_0_${NOW - secondsAgo * 1000}`,
    txHash,
    kind,
    volumeUsd,
    timestamp: NOW - secondsAgo * 1000,
    priceUsd,
  };
}

export const BUSY_BUYING: Trade[] = [
  t('buy', 48.2, 9.5),
  t('buy', 112.75, 8.9),
  t('sell', 31.4, 8.1),
  t('buy', 260.0, 7.4),
  t('buy', 19.9, 6.8),
  t('buy', 74.3, 5.2),
  t('sell', 55.0, 4.4),
  t('buy', 410.6, 3.1, 0.00419),
  t('buy', 88.8, 1.7, 0.0042),
  t('buy', 23.5, 0.4, 0.00421),
  // Outside the 10 s window, must be ignored by heat:
  t('buy', 5_000, 25),
];

export const QUIET: Trade[] = [t('buy', 3.1, 8.0), t('sell', 2.4, 2.0)];

export const SELLING: Trade[] = [
  t('sell', 640.0, 7.0, 0.004),
  t('sell', 220.0, 5.5, 0.0039),
  t('buy', 35.0, 3.0, 0.0039),
  t('sell', 910.0, 1.0, 0.0037),
];
