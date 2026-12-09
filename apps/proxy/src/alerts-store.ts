import type { ThresholdAlert } from '@sonar/shared';
import type { Env } from './env';
import { HttpError } from './errors';

/**
 * KV layout:
 *   alert:{wallet}:{id} → ThresholdAlert JSON
 *   push:{wallet}       → Expo push token
 *   seeker:{wallet}     → SeekerStatus JSON, expires after an hour
 */
/** Alerts per wallet. Seeker holders get more (see seeker.ts). */
export const MAX_ALERTS_PER_WALLET = 10;

export function kv(env: Env): KVNamespace {
  if (!env.ALERTS) throw new HttpError(503, 'ALERTS KV namespace is not bound', 'not_configured');
  return env.ALERTS;
}

async function listKeys(store: KVNamespace, prefix: string): Promise<string[]> {
  const keys: string[] = [];
  let cursor: string | undefined;
  for (;;) {
    const page = await store.list({ prefix, ...(cursor ? { cursor } : {}) });
    keys.push(...page.keys.map((k) => k.name));
    if (page.list_complete) break;
    cursor = page.cursor;
  }
  return keys;
}

export async function listAlertsFor(env: Env, wallet: string): Promise<ThresholdAlert[]> {
  const store = kv(env);
  const keys = await listKeys(store, `alert:${wallet}:`);
  const values = await Promise.all(keys.map((k) => store.get<ThresholdAlert>(k, 'json')));
  return values
    .filter((v): v is ThresholdAlert => v !== null)
    .sort((a, b) => a.createdAt - b.createdAt);
}

export async function listAllAlerts(env: Env): Promise<ThresholdAlert[]> {
  const store = kv(env);
  const keys = await listKeys(store, 'alert:');
  const values = await Promise.all(keys.map((k) => store.get<ThresholdAlert>(k, 'json')));
  return values.filter((v): v is ThresholdAlert => v !== null);
}

export async function saveAlert(env: Env, alert: ThresholdAlert): Promise<void> {
  await kv(env).put(`alert:${alert.wallet}:${alert.id}`, JSON.stringify(alert));
}

export async function deleteAlert(env: Env, wallet: string, id: string): Promise<boolean> {
  const store = kv(env);
  const key = `alert:${wallet}:${id}`;
  if ((await store.get(key)) === null) return false;
  await store.delete(key);
  return true;
}

export async function setPushToken(env: Env, wallet: string, token: string): Promise<void> {
  await kv(env).put(`push:${wallet}`, token);
}

export async function getPushToken(env: Env, wallet: string): Promise<string | null> {
  return kv(env).get(`push:${wallet}`);
}
