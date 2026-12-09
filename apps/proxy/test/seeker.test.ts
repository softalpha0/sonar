import { base58Encode, type ThresholdAlert } from '@sonar/shared';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildSignInMessage } from '../src/auth';
import type { Env } from '../src/env';
import { app } from '../src/index';
import { resetRateLimits } from '../src/ratelimit';
import { SEEKER_MAX_ALERTS, SKR_MINT } from '../src/seeker';
import * as fx from './fixtures/coingecko';
import { json, MemoryKV, mockFetch, TEST_KEY } from './helpers';

// Solana Mobile's package is tested by its authors; here we control what it returns.
const sgt = vi.hoisted(() => ({ tokens: [] as unknown[], fail: false }));
vi.mock('@solana-mobile/skr-genesis-token', () => ({
  getSeekerGenesisTokens: vi.fn(async () => {
    if (sgt.fail) throw new Error('rpc down');
    return sgt.tokens;
  }),
}));

const RPC = 'https://rpc.test';
let wallet: string;
let headers: Record<string, string>;
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

beforeAll(async () => {
  const generateKey = crypto.subtle.generateKey.bind(crypto.subtle) as unknown as (
    algorithm: { name: string },
    extractable: boolean,
    usages: string[],
  ) => Promise<CryptoKeyPair>;
  const kp = await generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const pub = new Uint8Array((await crypto.subtle.exportKey('raw', kp.publicKey)) as ArrayBuffer);
  const message = new TextEncoder().encode(buildSignInMessage(new Date(fx.NOW - 60_000), 'n0nce1'));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'Ed25519' }, kp.privateKey, message));
  wallet = base58Encode(pub);
  headers = {
    'x-sonar-wallet': wallet,
    'x-sonar-message': b64(message),
    'x-sonar-signature': b64(sig),
    'content-type': 'application/json',
  };
});

let kv: MemoryKV;
const env = () =>
  ({ COINGECKO_API_KEY: TEST_KEY, ALERTS: kv, SOLANA_RPC_URL: RPC }) as unknown as Env;

/** Answers the SKR getTokenAccountsByOwner call with the given balance (0 = no account). */
function mockRpc(skr: number) {
  return mockFetch((url, init) => {
    if (url.origin !== RPC) return undefined;
    const body = JSON.parse(String(init?.body)) as {
      id: unknown;
      method: string;
      params: unknown[];
    };
    expect(body.method).toBe('getTokenAccountsByOwner');
    expect(body.params[1]).toEqual({ mint: SKR_MINT });
    const value =
      skr > 0
        ? [
            {
              pubkey: 'x',
              account: { data: { parsed: { info: { tokenAmount: { uiAmount: skr } } } } },
            },
          ]
        : [];
    return json({ jsonrpc: '2.0', id: body.id, result: { context: { slot: 1 }, value } });
  });
}

beforeEach(() => {
  kv = new MemoryKV();
  resetRateLimits();
  sgt.tokens = [];
  sgt.fail = false;
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(fx.NOW);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function seedAlerts(n: number) {
  for (let i = 0; i < n; i++) {
    const a: ThresholdAlert = {
      id: crypto.randomUUID(),
      wallet,
      mint: fx.MINT,
      type: 'priceAbove',
      value: i + 1,
      createdAt: fx.NOW - i,
      lastFiredAt: null,
    };
    kv.store.set(`alert:${wallet}:${a.id}`, JSON.stringify(a));
  }
}
const create = () =>
  app.request(
    '/alerts',
    {
      method: 'POST',
      headers,
      body: JSON.stringify({ mint: fx.MINT, type: 'priceAbove', value: 9 }),
    },
    env(),
  );

describe('GET /seeker', () => {
  it('requires sign-in', async () => {
    mockRpc(0);
    expect((await app.request('/seeker', {}, env())).status).toBe(401);
  });

  it('marks a Seeker Genesis Token holder and caches the answer', async () => {
    sgt.tokens = [{ mint: 'm', memberNumber: 1n, tokenAccount: 't' }];
    const { fn } = mockRpc(0);
    const res = await app.request('/seeker', { headers }, env());
    expect(await res.json()).toMatchObject({
      wallet,
      genesisTokens: 1,
      skr: 0,
      seeker: true,
      maxAlerts: SEEKER_MAX_ALERTS,
    });
    await app.request('/seeker', { headers }, env());
    expect(fn).toHaveBeenCalledTimes(1); // second answer came from KV
  });

  it('marks an SKR holder, and a wallet with neither gets the normal limit', async () => {
    mockRpc(250.5);
    expect(await (await app.request('/seeker', { headers }, env())).json()).toMatchObject({
      skr: 250.5,
      seeker: true,
    });
    kv = new MemoryKV();
    mockRpc(0);
    expect(await (await app.request('/seeker', { headers }, env())).json()).toMatchObject({
      seeker: false,
      maxAlerts: 10,
    });
  });

  it('says 503 when Solana cannot be read, never "not a Seeker"', async () => {
    sgt.fail = true;
    mockRpc(0);
    const res = await app.request('/seeker', { headers }, env());
    expect(res.status).toBe(503);
    expect(kv.store.has(`seeker:${wallet}`)).toBe(false);
  });
});

describe('alert limit perk', () => {
  it('stops a normal wallet at 10 alerts', async () => {
    seedAlerts(10);
    mockRpc(0);
    const res = await create();
    expect(res.status).toBe(400);
    expect(((await res.json()) as { message: string }).message).toMatch(/up to 10 .*Seeker/);
  });

  it(`lets a Seeker holder keep up to ${SEEKER_MAX_ALERTS}`, async () => {
    sgt.tokens = [{ mint: 'm', memberNumber: 7n, tokenAccount: 't' }];
    seedAlerts(10);
    mockRpc(0);
    expect((await create()).status).toBe(201);
    seedAlerts(SEEKER_MAX_ALERTS - 11);
    expect((await create()).status).toBe(400);
  });

  it('does not ask the chain below the normal limit', async () => {
    seedAlerts(3);
    const { fn } = mockRpc(0);
    expect((await create()).status).toBe(201);
    expect(fn).not.toHaveBeenCalled();
  });
});
