import { describe, expect, it } from 'vitest';
import { parseScannedText } from '../src/scan';
import { USDC_MINT } from '../src/solana';

const WIF = 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm';

describe('parseScannedText', () => {
  it.each([
    [WIF, 'address'],
    [`  ${WIF}\n`, 'address'],
    [`https://solscan.io/token/${WIF}`, 'link'],
    [`https://www.geckoterminal.com/solana/tokens/${WIF}`, 'link'],
    [`https://birdeye.so/token/${WIF}?chain=solana`, 'link'],
    [`https://jup.ag/tokens/${WIF}`, 'link'],
    [`solana:${WIF}?spl-token=${WIF}`, 'link'],
  ])('finds the mint in %s', (text, source) => {
    expect(parseScannedText(text)).toEqual({ kind: 'token', mint: WIF, source });
  });

  it('recognises a Solana Pay payment', () => {
    const r = parseScannedText(
      `solana:7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU?amount=2.37&spl-token=${USDC_MINT}`,
    );
    expect(r.kind).toBe('solanaPay');
  });

  it('returns unknown for anything else', () => {
    expect(parseScannedText('https://example.com').kind).toBe('unknown');
    expect(parseScannedText('WIFI:S:home;T:WPA;P:secret;;').kind).toBe('unknown');
  });
});
