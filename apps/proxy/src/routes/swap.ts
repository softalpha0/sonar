import { isSolanaAddress } from '@sonar/shared';
import { Hono } from 'hono';
import { DEFAULTS, type Env } from '../env';
import { badRequest, HttpError } from '../errors';
import { optionalAddress, requireAddress } from '../validate';

/**
 * Jupiter Swap API v1 (quote → swap). Only fixed, allow-listed params are forwarded.
 * https://dev.jup.ag/docs/swap/get-quote
 */
export const swapRoutes = new Hono<{ Bindings: Env }>();

function jupHeaders(env: Env, json = false): Record<string, string> {
  const h: Record<string, string> = { accept: 'application/json' };
  if (json) h['content-type'] = 'application/json';
  if (env.JUPITER_API_KEY) h['x-api-key'] = env.JUPITER_API_KEY;
  return h;
}

async function forward(res: Response): Promise<Response> {
  const text = await res.text();
  if (res.status === 429) throw new HttpError(429, 'Jupiter rate limit hit', 'rate_limited');
  if (res.status >= 500) throw new HttpError(502, `Jupiter error ${res.status}`, 'upstream_error');
  // 4xx from Jupiter (e.g. no route) is passed through so the app can show the reason.
  return new Response(text, {
    status: res.status,
    headers: { 'content-type': 'application/json' },
  });
}

swapRoutes.get('/quote', async (c) => {
  const q = c.req.query();
  const inputMint = requireAddress(q.inputMint, 'inputMint');
  const outputMint = requireAddress(q.outputMint, 'outputMint');
  if (!q.amount || !/^\d+$/.test(q.amount) || q.amount === '0') {
    throw badRequest('amount must be a positive integer in base units');
  }
  const slippageBps = q.slippageBps ?? '50';
  if (!/^\d+$/.test(slippageBps) || Number(slippageBps) < 1 || Number(slippageBps) > 5000) {
    throw badRequest('slippageBps must be 1–5000');
  }
  const swapMode = q.swapMode ?? 'ExactIn';
  if (swapMode !== 'ExactIn' && swapMode !== 'ExactOut') {
    throw badRequest('swapMode must be ExactIn or ExactOut');
  }
  const url = new URL(`${(c.env ?? {}).JUPITER_BASE_URL ?? DEFAULTS.jupiterBaseUrl}/quote`);
  url.searchParams.set('inputMint', inputMint);
  url.searchParams.set('outputMint', outputMint);
  url.searchParams.set('amount', q.amount);
  url.searchParams.set('slippageBps', slippageBps);
  url.searchParams.set('swapMode', swapMode);
  url.searchParams.set('restrictIntermediateTokens', 'true');
  return forward(await fetch(url.toString(), { headers: jupHeaders(c.env ?? {}) }));
});

interface SwapTxBody {
  quoteResponse?: unknown;
  userPublicKey?: unknown;
  destinationTokenAccount?: unknown;
}

swapRoutes.post('/tx', async (c) => {
  let body: SwapTxBody;
  try {
    body = await c.req.json<SwapTxBody>();
  } catch {
    throw badRequest('body must be JSON');
  }
  if (typeof body.userPublicKey !== 'string' || !isSolanaAddress(body.userPublicKey)) {
    throw badRequest('userPublicKey must be a Solana address');
  }
  if (!body.quoteResponse || typeof body.quoteResponse !== 'object') {
    throw badRequest('quoteResponse is required (the object returned by /swap/quote)');
  }
  const destinationTokenAccount = optionalAddress(
    typeof body.destinationTokenAccount === 'string' ? body.destinationTokenAccount : undefined,
    'destinationTokenAccount',
  );
  const upstreamBody = {
    quoteResponse: body.quoteResponse,
    userPublicKey: body.userPublicKey,
    wrapAndUnwrapSol: true,
    dynamicComputeUnitLimit: true,
    prioritizationFeeLamports: {
      priorityLevelWithMaxLamports: { maxLamports: 1_000_000, priorityLevel: 'high' },
    },
    ...(destinationTokenAccount ? { destinationTokenAccount } : {}),
  };
  return forward(
    await fetch(`${(c.env ?? {}).JUPITER_BASE_URL ?? DEFAULTS.jupiterBaseUrl}/swap`, {
      method: 'POST',
      headers: jupHeaders(c.env ?? {}, true),
      body: JSON.stringify(upstreamBody),
    }),
  );
});
