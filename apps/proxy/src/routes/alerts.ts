import { validateAlertInput, type AlertType, type ThresholdAlert } from '@sonar/shared';
import { Hono, type Context } from 'hono';
import {
  deleteAlert,
  listAlertsFor,
  MAX_ALERTS_PER_WALLET,
  saveAlert,
  setPushToken,
} from '../alerts-store';
import { verifySignIn } from '../auth';
import type { Env } from '../env';
import { badRequest, notFound } from '../errors';
import { isExpoPushToken } from '../push';
import { getSeekerStatus } from '../seeker';

export const alertRoutes = new Hono<{ Bindings: Env }>();

function signedInWallet(c: Context<{ Bindings: Env }>): Promise<string> {
  return verifySignIn({
    wallet: c.req.header('x-sonar-wallet'),
    message: c.req.header('x-sonar-message'),
    signature: c.req.header('x-sonar-signature'),
  });
}

async function readJson(c: Context<{ Bindings: Env }>): Promise<Record<string, unknown>> {
  try {
    const body = await c.req.json<unknown>();
    if (body && typeof body === 'object' && !Array.isArray(body)) {
      return body as Record<string, unknown>;
    }
  } catch {
    // handled below
  }
  throw badRequest('body must be a JSON object');
}

alertRoutes.get('/alerts', async (c) => {
  const wallet = await signedInWallet(c);
  return c.json({ alerts: await listAlertsFor(c.env, wallet) });
});

alertRoutes.post('/alerts', async (c) => {
  const wallet = await signedInWallet(c);
  const body = await readJson(c);
  const error = validateAlertInput(body);
  if (error) throw badRequest(error);
  if (body.pushToken !== undefined) {
    if (!isExpoPushToken(body.pushToken)) throw badRequest('pushToken is not an Expo push token');
    await setPushToken(c.env, wallet, body.pushToken);
  }
  const existing = await listAlertsFor(c.env, wallet);
  if (existing.length >= MAX_ALERTS_PER_WALLET) {
    // Only ask the chain when the base limit is reached: Seeker holders may keep more.
    const { maxAlerts, seeker } = await getSeekerStatus(c.env, wallet);
    if (existing.length >= maxAlerts) {
      throw badRequest(
        `You can keep up to ${maxAlerts} alerts${seeker ? '' : ' (Seeker holders can keep more)'}`,
      );
    }
  }
  const alert: ThresholdAlert = {
    id: crypto.randomUUID(),
    wallet,
    mint: body.mint as string,
    type: body.type as AlertType,
    value: body.value as number,
    createdAt: Date.now(),
    lastFiredAt: null,
    ...(typeof body.symbol === 'string' && body.symbol.length <= 20 ? { symbol: body.symbol } : {}),
  };
  await saveAlert(c.env, alert);
  return c.json({ alert }, 201);
});

alertRoutes.delete('/alerts/:id', async (c) => {
  const wallet = await signedInWallet(c);
  const id = c.req.param('id');
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw badRequest('id is not an alert id');
  if (!(await deleteAlert(c.env, wallet, id))) throw notFound('Alert not found');
  return c.json({ deleted: id });
});

/** Seeker perk status for the signed-in wallet (badge + alert limit in the app). */
alertRoutes.get('/seeker', async (c) => {
  const wallet = await signedInWallet(c);
  return c.json({ source: 'solana', ...(await getSeekerStatus(c.env, wallet)) });
});

/** The app sends its Expo push token after sign-in so the cron can reach it. */
alertRoutes.put('/push-token', async (c) => {
  const wallet = await signedInWallet(c);
  const body = await readJson(c);
  if (!isExpoPushToken(body.pushToken)) throw badRequest('pushToken is not an Expo push token');
  await setPushToken(c.env, wallet, body.pushToken);
  return c.json({ ok: true });
});
