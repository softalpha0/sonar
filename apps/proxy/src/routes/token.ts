import { Hono } from 'hono';
import { cache } from '../cache';
import { loadHolders, loadReport, loadToken, loadTokenPage, TTL } from '../data';
import type { Env } from '../env';
import { requireAddress } from '../validate';

export const tokenRoutes = new Hono<{ Bindings: Env }>();

tokenRoutes.get('/:mint', async (c) => {
  const mint = requireAddress(c.req.param('mint'), 'mint');
  const body = await cache.getOrLoad(`token:${mint}`, TTL.token, () => loadToken(c.env, mint));
  return c.json(body);
});

tokenRoutes.get('/:mint/holders', async (c) => {
  const mint = requireAddress(c.req.param('mint'), 'mint');
  return c.json(await loadHolders(c.env, mint));
});

tokenRoutes.get('/:mint/report', async (c) => {
  const mint = requireAddress(c.req.param('mint'), 'mint');
  const body = await cache.getOrLoad(`report:${mint}`, TTL.report, () => loadReport(c.env, mint));
  return c.json(body);
});

tokenRoutes.get('/:mint/page', async (c) => {
  const mint = requireAddress(c.req.param('mint'), 'mint');
  const body = await cache.getOrLoad(`page:${mint}`, TTL.report, () => loadTokenPage(c.env, mint));
  return c.json(body);
});
