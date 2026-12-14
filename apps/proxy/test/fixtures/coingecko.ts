/**
 * CoinGecko responses shaped like the documented examples in the Pro API OpenAPI spec
 * (checked with the coingecko-docs MCP on 8 Dec 2026), filled with Solana values.
 */
export const MINT = 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm';
export const SOL = 'So11111111111111111111111111111111111111112';
export const MAIN_POOL = 'EP2ib6dYdEeqD8MfE2ezHCxX3kP3K2eLKkirfPm5eyMx';
export const SMALL_POOL = '2EXiumdi14E9b8Fy62QcA5Uh6WdHS2b38wtSxp72Mibj';
export const NOW = Date.parse('2026-12-08T10:00:00Z');

const iso = (msAgo: number) => new Date(NOW - msAgo).toISOString().replace('.000', '');

export const tokenInfo = {
  data: {
    id: `solana_${MINT}`,
    type: 'token',
    attributes: {
      address: MINT,
      name: 'dogwifhat',
      symbol: '$WIF',
      decimals: 6,
      image_url: 'https://coin-images.coingecko.com/coins/images/33566/large/dogwifhat.jpg',
      coingecko_coin_id: 'dogwifcoin',
      gt_score: 87.15,
      gt_score_details: { pool: 90, transaction: 80, creation: 100, info: 100, holders: 70 },
      gt_verified: true,
      holders: {
        count: 221_904,
        distribution_percentage: {
          top_10: '28.6612',
          '11_20': '6.2',
          '21_40': '7.1',
          rest: '58.04',
        },
        last_updated: '2026-12-08T09:41:10Z',
      },
      mint_authority: 'no',
      freeze_authority: 'no',
      is_honeypot: 'no',
      websites: ['https://dogwifcoin.org', 'javascript:alert(1)'],
      twitter_handle: 'dogwifcoin',
      telegram_handle: null,
      discord_url: null,
    },
  },
};

/** /onchain/networks/solana/tokens/{address} */
export const tokenData = {
  data: {
    id: `solana_${MINT}`,
    type: 'token',
    attributes: {
      address: MINT,
      name: 'dogwifhat',
      symbol: '$WIF',
      decimals: 6,
      price_usd: '0.9121',
      fdv_usd: '911033456.12',
      market_cap_usd: '910870000.5',
      total_reserve_in_usd: '7421337.91',
      volume_usd: { h24: '48211907.33' },
    },
  },
};

export const tokenPools = {
  data: [
    {
      id: `solana_${SMALL_POOL}`,
      type: 'pool',
      attributes: {
        address: SMALL_POOL,
        name: '$WIF / USDC',
        pool_created_at: '2024-01-20T11:02:44Z',
        reserve_in_usd: '412880.1204',
        base_token_price_usd: '0.912',
        quote_token_price_usd: '1.0001',
      },
      relationships: {
        base_token: { data: { id: `solana_${MINT}`, type: 'token' } },
        quote_token: {
          data: { id: 'solana_EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', type: 'token' },
        },
        dex: { data: { id: 'orca', type: 'dex' } },
      },
    },
    {
      id: `solana_${MAIN_POOL}`,
      type: 'pool',
      attributes: {
        address: MAIN_POOL,
        name: '$WIF / SOL',
        pool_created_at: '2023-12-01T09:15:00Z',
        reserve_in_usd: '6838796.5521',
        base_token_price_usd: '0.9118',
        quote_token_price_usd: '182.41',
      },
      relationships: {
        base_token: { data: { id: `solana_${MINT}`, type: 'token' } },
        quote_token: { data: { id: `solana_${SOL}`, type: 'token' } },
        dex: { data: { id: 'raydium', type: 'dex' } },
      },
    },
  ],
};

export const simpleTokenPrice = {
  data: {
    id: '49dd0b90-d99d-48b6-8fe2-03e826fbcef2',
    type: 'simple_token_price',
    attributes: {
      token_prices: { [MINT]: '0.91204' },
      h24_price_change_percentage: { [MINT]: '-3.412' },
      total_reserve_in_usd: { [MINT]: '7451677.0123' },
      last_trade_timestamp: { [MINT]: String(Math.floor(NOW / 1000)) },
    },
  },
};

function trade(n: number, kind: 'buy' | 'sell', usd: string, msAgo: number) {
  const tx = `4sGjMW1sUnHzSxGspuhpqLDx6wiyjNtZ${n}AqwUqTwVxGnp5mk7R8hNGsSd3eAoXfQ1`;
  const ts = iso(msAgo);
  return {
    id: `solana_281734${n}_${tx}_0_${Math.floor((NOW - msAgo) / 1000)}`,
    type: 'trade',
    attributes: {
      block_number: 2_817_340 + n,
      tx_hash: tx,
      tx_from_address: '5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9',
      from_token_amount: kind === 'buy' ? '1.2' : '240.5',
      to_token_amount: kind === 'buy' ? '240.0' : '1.19',
      price_from_in_usd: kind === 'buy' ? '182.41' : '0.9121',
      price_to_in_usd: kind === 'buy' ? '0.9122' : '182.41',
      block_timestamp: ts,
      kind,
      volume_in_usd: usd,
      from_token_address: kind === 'buy' ? SOL : MINT,
      to_token_address: kind === 'buy' ? MINT : SOL,
      is_anomalous: false,
    },
  };
}

/** Newest first, as CoinGecko returns them. */
export const poolTrades = {
  data: [
    trade(9, 'buy', '218.92', 4_000),
    trade(8, 'sell', '1204.10', 9_000),
    trade(7, 'buy', '57.33', 21_000),
    trade(6, 'buy', '3390.00', 15 * 60_000),
    trade(5, 'sell', '812.40', 42 * 60_000),
    trade(4, 'buy', '99.99', 2 * 60 * 60_000),
  ],
  meta: { next_cursor: null },
};

export const pool = {
  data: {
    id: `solana_${MAIN_POOL}`,
    type: 'pool',
    attributes: {
      base_token_price_usd: '0.9118',
      quote_token_price_usd: '182.41',
      address: MAIN_POOL,
      name: '$WIF / SOL',
      pool_created_at: '2023-12-01T09:15:00Z',
      reserve_in_usd: '6838796.5521',
    },
    relationships: {
      base_token: { data: { id: `solana_${MINT}`, type: 'token' } },
      quote_token: { data: { id: `solana_${SOL}`, type: 'token' } },
      dex: { data: { id: 'raydium', type: 'dex' } },
    },
  },
};

export const ohlcv = {
  data: {
    id: 'c2728da2-1bc8-4b3a-94ca-6248a3c6e966',
    type: 'ohlcv_request_response',
    attributes: {
      ohlcv_list: [
        [1796724000, 0.9135, 0.9141, 0.9112, 0.9118, 18_204.5],
        [1796723940, 0.9129, 0.9138, 0.9125, 0.9135, 9_870.1],
      ],
    },
  },
  meta: { base: { name: 'dogwifhat', symbol: '$WIF', address: MINT } },
};

export const topHolders = {
  data: {
    id: `solana_${MINT}`,
    type: 'top_holder',
    attributes: {
      last_updated_at: '2026-12-08T09:41:10.545Z',
      holders: [
        {
          rank: 1,
          address: 'u6PJ8DtQuPFnfmwHbGFULQ4u4EgjDiyYKjVEsynXq2w',
          label: 'Raydium',
          amount: '110021323.44',
          percentage: '11.0041',
          value: '100339733.22',
          explorer_url: 'https://solscan.io/account/u6PJ8DtQuPFnfmwHbGFULQ4u4EgjDiyYKjVEsynXq2w',
        },
        {
          rank: 2,
          address: '28RWPC6XPxSxUVjd27KiNRtcHVxKtd6cjms7eBcxiqdV',
          label: null,
          amount: '47536939.66',
          percentage: '4.7543',
          value: '43354684.02',
          explorer_url: 'https://solscan.io/account/28RWPC6XPxSxUVjd27KiNRtcHVxKtd6cjms7eBcxiqdV',
        },
      ],
    },
  },
};

export const megafilter = {
  data: [
    {
      id: `solana_${MAIN_POOL}`,
      type: 'pool',
      attributes: {
        address: MAIN_POOL,
        name: '$WIF / SOL',
        pool_created_at: '2023-12-01T09:15:00Z',
        reserve_in_usd: '6838796.5521',
        base_token_price_usd: '0.9118',
        price_change_percentage: { m5: '0.4', h1: '2.91', h6: '-1.2', h24: '-3.4' },
        volume_usd: { m5: '40210.2', h1: '1203877.4', h6: '5120331.0', h24: '21000444.9' },
      },
      relationships: {
        base_token: { data: { id: `solana_${MINT}`, type: 'token' } },
        quote_token: { data: { id: `solana_${SOL}`, type: 'token' } },
        network: { data: { id: 'solana', type: 'network' } },
        dex: { data: { id: 'raydium', type: 'dex' } },
      },
    },
  ],
};

export const solSimplePrice = { solana: { ngn: 268_410.55, usd: 182.41, eur: 156.2 } };
export const usdcSimplePrice = { 'usd-coin': { ngn: 1_471.3 } };
export const solHistory = {
  id: 'solana',
  symbol: 'sol',
  name: 'Solana',
  market_data: { current_price: { ngn: 351_920.12, usd: 228.7, eur: 196.4 } },
};
