/** One DEX trade, already normalised from CoinGecko's pool trades payload. */
export interface Trade {
  /**
   * Unique trade id. CoinGecko's trade id includes the log index, so two swaps in the
   * same transaction stay separate. Falls back to the tx hash when no id is known.
   */
  id: string;
  txHash: string;
  kind: 'buy' | 'sell';
  volumeUsd: number;
  /** Unix time in milliseconds. */
  timestamp: number;
  /** Price of the watched token in USD at this trade, if known. */
  priceUsd?: number;
}

/** A value sampled at a point in time (liquidity, price). */
export interface Sample {
  /** Unix time in milliseconds. */
  t: number;
  value: number;
}
