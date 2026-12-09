import { Hono } from 'hono';
import { checkAlerts } from './cron';
import { DEFAULTS, type Env } from './env';
import { HttpError } from './errors';
import { allowRequest } from './ratelimit';
import { alertRoutes } from './routes/alerts';
import { fxRoutes } from './routes/fx';
import { hotRoutes } from './routes/hot';
import { poolRoutes } from './routes/pool';
import { searchRoutes } from './routes/search';
import { stocksRoutes } from './routes/stocks';
import { swapRoutes } from './routes/swap';
import { tokenRoutes } from './routes/token';
import { tokensRoutes } from './routes/tokens';

export const app = new Hono<{ Bindings: Env }>();

app.use('*', async (c, next) => {
  const ip = c.req.header('cf-connecting-ip') ?? 'local';
  const limit = Number(c.env?.RATE_LIMIT_PER_MIN ?? DEFAULTS.rateLimitPerMin);
  if (!allowRequest(ip, Number.isFinite(limit) ? limit : DEFAULTS.rateLimitPerMin)) {
    return c.json({ error: 'rate_limited', message: 'Too many requests, slow down' }, 429);
  }
  await next();
});

app.get('/health', (c) =>
  c.json({
    ok: true,
    asOf: new Date().toISOString(),
    coingeckoKey: Boolean(c.env?.COINGECKO_API_KEY),
    alertsKv: Boolean(c.env?.ALERTS),
  }),
);

app.route('/token', tokenRoutes);
app.route('/pool', poolRoutes);
app.route('/hot', hotRoutes);
app.route('/search', searchRoutes);
app.route('/stocks', stocksRoutes);
app.route('/tokens', tokensRoutes);
app.route('/fx', fxRoutes);
app.route('/swap', swapRoutes);
app.route('/', alertRoutes);

app.notFound((c) => c.json({ error: 'not_found', message: 'No such route' }, 404));

app.onError((err, c) => {
  if (err instanceof HttpError) {
    return c.json({ error: err.code, message: err.message }, err.status as 400);
  }
  console.error(err);
  return c.json({ error: 'internal', message: 'Something went wrong' }, 500);
});

export default {
  fetch: app.fetch,
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(
      checkAlerts(env).then(
        (r) => console.log('alerts checked', r),
        (e) => console.error('alert check failed', e),
      ),
    );
  },
} satisfies ExportedHandler<Env>;
