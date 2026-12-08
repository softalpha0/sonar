/**
 * Trimmed copies of CoinGecko `/onchain/networks/solana/tokens/{address}/info` attributes,
 * shaped like the documented example response.
 */
export const SAFE_TOKEN_INFO = {
  address: '8J69rbLTzWWgUJziFY8jeu5tDwEPBwUz4pKBMr5rpump',
  name: 'Wojak',
  symbol: 'WOJAK',
  gt_score: 72.74778837438193,
  holders: {
    count: 19901,
    distribution_percentage: {
      top_10: '32.9547',
      '11_20': '7.1417',
      '21_40': '9.5026',
      rest: '50.401',
    },
  },
  mint_authority: 'no',
  freeze_authority: 'no',
  is_honeypot: 'unknown',
};

export const RISKY_TOKEN_INFO = {
  address: '9vXqfixtureRiskyMintAddressForSonarTests11',
  name: 'Moon Rocket Inu',
  symbol: 'MRI',
  gt_score: 18.2,
  holders: {
    count: 214,
    distribution_percentage: { top_10: '71.4', '11_20': '9.1', '21_40': '6.5', rest: '13.0' },
  },
  mint_authority: 'BxR7fixtureMintAuthorityAddress1111111111',
  freeze_authority: 'yes',
  is_honeypot: 'no',
};
