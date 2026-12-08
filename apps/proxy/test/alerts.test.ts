import { base58Encode, type ThresholdAlert } from '@sonar/shared';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildSignInMessage, verifySignIn } from '../src/auth';
import { cache } from '../src/cache';
import { checkAlerts } from '../src/cron';
import type { Env } from '../src/env';
import { app } from '../src/index';
import { resetRateLimits } from '../src/ratelimit';
import * as fx from './fixtures/coingecko';
import { json, MemoryKV, mockFetch, TEST_KEY } from './helpers';

const PUSH_TOKEN = 'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]';

let wallet: string;
let headers: Record<string, string>;
let otherHeaders: Record<string, string>;

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

async function signIn(date: Date) {
  // Cast: the Workers types only list the older overloads for generateKey.
  const generateKey = crypto.subtle.generateKey.bind(crypto.subtle) as unknown as (
    algorithm: { name: string },
    extractable: boolean,
    usages: string[],
  ) => Promise<CryptoKeyPair>;
  const kp = await generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const pub = new Uint8Array((await crypto.subtle.exportKey('raw', kp.publicKey)) as ArrayBuffer);
  const message = new TextEncoder().encode(buildSignInMessage(date, 'k3j9x2'));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'Ed25519' }, kp.privateKey, message));
  return {
    wallet: base58Encode(pub),
    headers: {
      'x-sonar-wallet': base58Encode(pub),
      'x-sonar-message': b64(message),
      'x-sonar-signature': b64(sig),
      'content-type': 'application/json',
    },
    sigB58: base58Encode(sig),
  };
}

beforeAll(async () => {
  const a = await signIn(new Date(fx.NOW - 60_000));
  wallet = a.wallet;
  headers = a.headers;
  otherHeaders = (await signIn(new Date(fx.NOW - 60_000))).headers;
});

let kv: MemoryKV;
const env = () => ({ COINGECKO_API_KEY: TEST_KEY, ALERTS: kv }) as unknown as Env;

beforeEach(() => {
  kv = new MemoryKV();
  cache.clear();
  resetRateLimits();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(fx.NOW);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('verifySignIn', () => {
  it('accepts a fresh signed Sonar message (base64 or base58 signature)', async () => {
    expect(
      await verifySignIn({
        wallet,
        message: headers['x-sonar-message'],
        signature: headers['x-sonar-signature'],
      }),
    ).toBe(wallet);
  });

  it('rejects a signature from another wallet', async () => {
    await expect(
      verifySignIn({
        wallet,
        message: otherHeaders['x-sonar-message'],
        signature: otherHeaders['x-sonar-signature'],
      }),
    ).rejects.toThrow(/does not match/);
  });

  it('rejects an expired sign-in and non-Sonar messages', async () => {
    const old = await signIn(new Date(fx.NOW - 31 * 24 * 60 * 60_000));
    await expect(
      verifySignIn({
        wallet: old.wallet,
        message: old.headers['x-sonar-message'],
        signature: old.sigB58,
      }),
    ).rejects.toThrow(/expired/);
    await expect(
      verifySignIn({ wallet, message: b64(new TextEncoder().encode('hello')), signature: 'x' }),
    ).rejects.toThrow(/Not a Sonar/);
  });
});

describe('alerts routes', () => {
  const create = (body: object, h = headers) =>
    app.request('/alerts', { method: 'POST', headers: h, body: JSON.stringify(body) }, env());

  it('requires sign-in', async () => {
    const res = await app.request('/alerts', {}, env());
    expect(res.status).toBe(401);
  });

  it('creates, lists and deletes alerts per wallet', async () => {
    const res = await create({
      mint: fx.MINT,
      type: 'priceBelow',
      value: 0.8,
      symbol: '$WIF',
      pushToken: PUSH_TOKEN,
    });
    expect(res.status).toBe(201);
    const { alert } = (await res.json()) as { alert: ThresholdAlert };
    expect(alert).toMatchObject({ wallet, mint: fx.MINT, type: 'priceBelow', value: 0.8 });
    expect(kv.store.get(`push:${wallet}`)).toBe(PUSH_TOKEN);

    const list = await app.request('/alerts', { headers }, env());
    expect(((await list.json()) as { alerts: unknown[] }).alerts).toHaveLength(1);

    // Another wallet can't see or delete it.
    const otherList = await app.request('/alerts', { headers: otherHeaders }, env());
    expect(((await otherList.json()) as { alerts: unknown[] }).alerts).toHaveLength(0);
    const otherDel = await app.request(
      `/alerts/${alert.id}`,
      { method: 'DELETE', headers: otherHeaders },
      env(),
    );
    expect(otherDel.status).toBe(404);

    const del = await app.request(`/alerts/${alert.id}`, { method: 'DELETE', headers }, env());
    expect(del.status).toBe(200);
    expect([...kv.store.keys()].filter((k) => k.startsWith('alert:'))).toHaveLength(0);
  });

  it('validates the alert body', async () => {
    expect((await create({ mint: fx.MINT, type: 'moon', value: 1 })).status).toBe(400);
    expect(
      (await create({ mint: fx.MINT, type: 'priceBelow', value: 1, pushToken: 'x' })).status,
    ).toBe(400);
  });

  it('stores a push token via PUT /push-token', async () => {
    const res = await app.request(
      '/push-token',
      { method: 'PUT', headers, body: JSON.stringify({ pushToken: PUSH_TOKEN }) },
      env(),
    );
    expect(res.status).toBe(200);
    expect(kv.store.get(`push:${wallet}`)).toBe(PUSH_TOKEN);
  });
});

describe('checkAlerts (cron)', () => {
  function seed(alert: Partial<ThresholdAlert>) {
    const full: ThresholdAlert = {
      id: crypto.randomUUID(),
      wallet,
      mint: fx.MINT,
      symbol: '$WIF',
      type: 'priceAbove',
      value: 0.9,
      createdAt: fx.NOW - 3_600_000,
      lastFiredAt: null,
      ...alert,
    };
    kv.store.set(`alert:${full.wallet}:${full.id}`, JSON.stringify(full));
    return full;
  }

  it('pushes crossed alerts with a Swap action and debounces them', async () => {
    kv.store.set(`push:${wallet}`, PUSH_TOKEN);
    const above = seed({ type: 'priceAbove', value: 0.9 }); // price 0.91204 → crossed
    seed({ type: 'priceBelow', value: 0.5 }); // not crossed
    seed({ type: 'liquidityBelow', value: 10_000_000 }); // total reserve 7.45M → crossed
    seed({ type: 'top10HoldersAbove', value: 40 }); // 28.66% → not crossed

    const pushes: unknown[][] = [];
    const { calls } = mockFetch((url, init) => {
      if (url.hostname !== 'exp.host') return undefined;
      const body = JSON.parse(init!.body as string) as unknown[];
      pushes.push(body);
      return json({ data: body.map(() => ({ status: 'ok', id: 'receipt' })) });
    });

    const r = await checkAlerts(env(), fx.NOW);
    expect(r).toEqual({ alerts: 4, crossed: 2, pushed: 2 });
    expect(pushes).toHaveLength(1);
    const abovePush = (pushes[0] as { data: { alertId: string } }[]).find(
      (p) => p.data.alertId === above.id,
    );
    expect(abovePush).toMatchObject({
      to: PUSH_TOKEN,
      title: 'Sonar alert',
      body: '$WIF is above $0.9: now $0.912.',
      categoryId: 'sonar-alert',
      data: { kind: 'thresholdAlert', mint: fx.MINT, action: 'swap', alertId: above.id },
    });
    // One batched price call for the mint, one info call for the top-10 alert.
    expect(calls.filter((c) => c.url.pathname.includes('token_price'))).toHaveLength(1);
    expect(calls.filter((c) => c.url.pathname.endsWith('/info'))).toHaveLength(1);

    const saved = JSON.parse(kv.store.get(`alert:${wallet}:${above.id}`)!) as ThresholdAlert;
    expect(saved.lastFiredAt).toBe(fx.NOW);

    // A minute later: still crossed, but debounced.
    const again = await checkAlerts(env(), fx.NOW + 60_000);
    expect(again).toEqual({ alerts: 4, crossed: 2, pushed: 0 });
    expect(pushes).toHaveLength(1);
  });

  it('skips wallets without a push token and does nothing when there are no alerts', async () => {
    mockFetch();
    expect(await checkAlerts(env(), fx.NOW)).toEqual({ alerts: 0, crossed: 0, pushed: 0 });
    seed({ type: 'priceAbove', value: 0.1 });
    expect(await checkAlerts(env(), fx.NOW)).toEqual({ alerts: 1, crossed: 1, pushed: 0 });
  });
});
