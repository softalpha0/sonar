import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../src/index';
import { resetRateLimits } from '../src/ratelimit';
import { MINT, SOL } from './fixtures/coingecko';
import { json, mockFetch } from './helpers';

const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const USER = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU';
const MERCHANT_ATA = 'BRpHRYNPBLPyUBVkrJCfQXtVfN8gpQfsBj2SK6ijv8ub';

/** Shaped like a Jupiter v1 quote response. */
const quote = {
  inputMint: SOL,
  inAmount: '10000000',
  outputMint: MINT,
  outAmount: '1998734',
  otherAmountThreshold: '1988740',
  swapMode: 'ExactIn',
  slippageBps: 50,
  priceImpactPct: '0.0001',
  routePlan: [
    {
      swapInfo: {
        ammKey: 'EP2ib6dYdEeqD8MfE2ezHCxX3kP3K2eLKkirfPm5eyMx',
        label: 'Raydium',
        inputMint: SOL,
        outputMint: MINT,
        inAmount: '10000000',
        outAmount: '1998734',
        feeAmount: '25000',
        feeMint: SOL,
      },
      percent: 100,
    },
  ],
  contextSlot: 299_183_331,
  timeTaken: 0.004,
};

const jup = (url: URL, init?: RequestInit) => {
  if (url.hostname !== 'api.jup.ag') return undefined;
  if (url.pathname === '/swap/v1/quote') return json(quote);
  if (url.pathname === '/swap/v1/swap' && init?.method === 'POST') {
    return json({
      swapTransaction: 'AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      lastValidBlockHeight: 279_632_475,
    });
  }
  return undefined;
};

beforeEach(() => resetRateLimits());
afterEach(() => vi.unstubAllGlobals());

describe('GET /swap/quote', () => {
  it('forwards only allowed params to Jupiter v1', async () => {
    const { calls } = mockFetch(jup);
    const res = await app.request(
      `/swap/quote?inputMint=${SOL}&outputMint=${MINT}&amount=10000000&slippageBps=100&evil=1`,
      {},
      { JUPITER_API_KEY: 'jup-test-key' },
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ outAmount: '1998734' });
    const q = calls[0]!.url.searchParams;
    expect(calls[0]!.url.origin + calls[0]!.url.pathname).toBe('https://api.jup.ag/swap/v1/quote');
    expect(Object.fromEntries(q)).toEqual({
      inputMint: SOL,
      outputMint: MINT,
      amount: '10000000',
      slippageBps: '100',
      swapMode: 'ExactIn',
      restrictIntermediateTokens: 'true',
    });
    expect((calls[0]!.init?.headers as Record<string, string>)['x-api-key']).toBe('jup-test-key');
  });

  it('supports ExactOut for Pay', async () => {
    const { calls } = mockFetch(jup);
    await app.request(
      `/swap/quote?inputMint=${MINT}&outputMint=${USDC}&amount=2370000&swapMode=ExactOut`,
    );
    expect(calls[0]!.url.searchParams.get('swapMode')).toBe('ExactOut');
  });

  it('validates input', async () => {
    mockFetch(jup);
    const bad = [
      `/swap/quote?inputMint=nope&outputMint=${MINT}&amount=1`,
      `/swap/quote?inputMint=${SOL}&outputMint=${MINT}&amount=1.5`,
      `/swap/quote?inputMint=${SOL}&outputMint=${MINT}&amount=10&slippageBps=9000`,
      `/swap/quote?inputMint=${SOL}&outputMint=${MINT}&amount=10&swapMode=Both`,
    ];
    for (const path of bad) expect((await app.request(path)).status).toBe(400);
  });

  it('passes Jupiter 4xx (no route) through, maps 5xx to 502', async () => {
    mockFetch((url) =>
      url.hostname === 'api.jup.ag'
        ? json({ error: 'Could not find any route', errorCode: 'COULD_NOT_FIND_ANY_ROUTE' }, 400)
        : undefined,
    );
    const res = await app.request(`/swap/quote?inputMint=${SOL}&outputMint=${MINT}&amount=10`);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ errorCode: 'COULD_NOT_FIND_ANY_ROUTE' });

    vi.unstubAllGlobals();
    mockFetch((url) => (url.hostname === 'api.jup.ag' ? json({}, 503) : undefined));
    expect(
      (await app.request(`/swap/quote?inputMint=${SOL}&outputMint=${MINT}&amount=10`)).status,
    ).toBe(502);
  });
});

describe('POST /swap/tx', () => {
  it('builds the swap with fixed options and optional destinationTokenAccount', async () => {
    const { calls } = mockFetch(jup);
    const res = await app.request('/swap/tx', {
      method: 'POST',
      body: JSON.stringify({
        quoteResponse: quote,
        userPublicKey: USER,
        destinationTokenAccount: MERCHANT_ATA,
        wrapAndUnwrapSol: false, // ignored: not allow-listed
        feeAccount: 'attacker', // ignored
      }),
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ swapTransaction: expect.any(String) });
    const sent = JSON.parse(calls[0]!.init!.body as string);
    expect(sent).toEqual({
      quoteResponse: quote,
      userPublicKey: USER,
      wrapAndUnwrapSol: true,
      dynamicComputeUnitLimit: true,
      prioritizationFeeLamports: {
        priorityLevelWithMaxLamports: { maxLamports: 1_000_000, priorityLevel: 'high' },
      },
      destinationTokenAccount: MERCHANT_ATA,
    });
  });

  it('rejects bad bodies', async () => {
    mockFetch(jup);
    const post = (body: string) => app.request('/swap/tx', { method: 'POST', body });
    expect((await post('not json')).status).toBe(400);
    expect((await post(JSON.stringify({ quoteResponse: quote }))).status).toBe(400);
    expect((await post(JSON.stringify({ userPublicKey: USER }))).status).toBe(400);
  });
});
