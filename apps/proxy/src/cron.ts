import { evaluateAlert, toNumber, type AlertSnapshot, type ThresholdAlert } from '@sonar/shared';
import { getPushToken, listAllAlerts, saveAlert } from './alerts-store';
import { top10FromInfo } from './coingecko';
import { getSimpleTokenPrice, getTokenInfo } from './data';
import type { Env } from './env';
import { isExpoPushToken, sendPushes, type PushMessage } from './push';

/** Batch size for the simple token price call (comma-separated addresses). */
const PRICE_BATCH = 30;

export interface CronResult {
  alerts: number;
  crossed: number;
  pushed: number;
}

/** Runs every minute: check every stored alert against CoinGecko and push the ones that crossed. */
export async function checkAlerts(env: Env, nowMs = Date.now()): Promise<CronResult> {
  const alerts = await listAllAlerts(env);
  if (alerts.length === 0) return { alerts: 0, crossed: 0, pushed: 0 };

  const mints = [...new Set(alerts.map((a) => a.mint))];
  const snapshots = new Map<string, AlertSnapshot>();
  for (const m of mints) snapshots.set(m, { priceUsd: null, liquidityUsd: null, top10Pct: null });

  for (let i = 0; i < mints.length; i += PRICE_BATCH) {
    const batch = mints.slice(i, i + PRICE_BATCH);
    const res = await getSimpleTokenPrice(env, batch).catch(() => null);
    const attrs = res?.data.attributes;
    for (const m of batch) {
      const s = snapshots.get(m)!;
      s.priceUsd = toNumber(attrs?.token_prices?.[m]);
      // Total liquidity across all of the token's pools.
      s.liquidityUsd = toNumber(attrs?.total_reserve_in_usd?.[m]);
    }
  }

  const needTop10 = [
    ...new Set(alerts.filter((a) => a.type === 'top10HoldersAbove').map((a) => a.mint)),
  ];
  await Promise.all(
    needTop10.map(async (m) => {
      const info = await getTokenInfo(env, m).catch(() => null);
      snapshots.get(m)!.top10Pct = top10FromInfo(info?.data.attributes);
    }),
  );

  const toSend: { alert: ThresholdAlert; message: PushMessage }[] = [];
  let crossed = 0;
  const tokens = new Map<string, string | null>();
  for (const alert of alerts) {
    const r = evaluateAlert(alert, snapshots.get(alert.mint)!, nowMs);
    if (r.crossed) crossed += 1;
    if (!r.shouldNotify || !r.message) continue;
    if (!tokens.has(alert.wallet)) tokens.set(alert.wallet, await getPushToken(env, alert.wallet));
    const to = tokens.get(alert.wallet);
    if (!isExpoPushToken(to)) continue;
    toSend.push({
      alert,
      message: {
        to,
        title: 'Sonar alert',
        body: r.message,
        data: { kind: 'thresholdAlert', alertId: alert.id, mint: alert.mint, action: 'swap' },
        categoryId: 'sonar-alert',
        sound: 'default',
        priority: 'high',
        channelId: 'alerts',
      },
    });
  }

  const pushed = toSend.length
    ? await sendPushes(
        env,
        toSend.map((s) => s.message),
      )
    : 0;
  // Debounce: mark every alert we attempted, so a failing push doesn't retry every minute.
  await Promise.all(toSend.map((s) => saveAlert(env, { ...s.alert, lastFiredAt: nowMs })));
  return { alerts: alerts.length, crossed, pushed };
}
