import { getSeekerGenesisTokens } from '@solana-mobile/skr-genesis-token';
import { address, createSolanaRpc } from '@solana/kit';
import { MAX_ALERTS_PER_WALLET, kv } from './alerts-store';
import { DEFAULTS, type Env } from './env';
import { HttpError } from './errors';

/**
 * Seeker perk. A wallet that holds a Seeker Genesis Token (one per Seeker phone) or any SKR
 * (Solana Mobile's token) can keep more threshold alerts. Decided here on the proxy, against the
 * wallet that signed in, never by the app.
 *
 * SKR mint from https://docs.solanamobile.com/solana-mobile-stack/skr (SPL Token, 6 decimals,
 * checked on mainnet 9 Dec 2026). The Genesis Token check is Solana Mobile's own package, which
 * reads the group from each mint's on-chain extensions.
 */
export const SKR_MINT = 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3';
export const SEEKER_MAX_ALERTS = 30;
const CACHE_TTL_S = 60 * 60;

export interface SeekerStatus {
  wallet: string;
  /** How many Seeker Genesis Tokens the wallet holds (one per Seeker phone). */
  genesisTokens: number;
  /** SKR held, in whole tokens. */
  skr: number;
  /** True when either of the above is above zero. */
  seeker: boolean;
  /** Threshold alerts this wallet may keep. */
  maxAlerts: number;
  asOf: string;
}

function rpcFor(env: Env) {
  // Seeker tokens exist only on mainnet, whatever cluster the app is set to.
  return createSolanaRpc(env.SOLANA_RPC_URL ?? DEFAULTS.solanaRpcUrl);
}

async function readChain(env: Env, wallet: string): Promise<SeekerStatus> {
  const rpc = rpcFor(env);
  const owner = address(wallet);
  const [sgts, skrAccounts] = await Promise.all([
    getSeekerGenesisTokens(rpc, owner),
    rpc
      .getTokenAccountsByOwner(owner, { mint: address(SKR_MINT) }, { encoding: 'jsonParsed' })
      .send(),
  ]);
  const skr = skrAccounts.value.reduce((sum, acc) => {
    const amount = (
      acc.account.data as { parsed?: { info?: { tokenAmount?: { uiAmount?: number | null } } } }
    ).parsed?.info?.tokenAmount?.uiAmount;
    return sum + (typeof amount === 'number' ? amount : 0);
  }, 0);
  const seeker = sgts.length > 0 || skr > 0;
  return {
    wallet,
    genesisTokens: sgts.length,
    skr,
    seeker,
    maxAlerts: seeker ? SEEKER_MAX_ALERTS : MAX_ALERTS_PER_WALLET,
    asOf: new Date().toISOString(),
  };
}

/** Seeker status for a signed-in wallet, cached in KV for an hour. RPC failures become a 503, never "not a Seeker". */
export async function getSeekerStatus(env: Env, wallet: string): Promise<SeekerStatus> {
  const store = kv(env);
  const key = `seeker:${wallet}`;
  const cached = await store.get<SeekerStatus>(key, 'json');
  if (cached) return cached;
  let status: SeekerStatus;
  try {
    status = await readChain(env, wallet);
  } catch {
    throw new HttpError(
      503,
      'Could not read the wallet from Solana right now. Try again shortly.',
      'rpc_unavailable',
    );
  }
  await store.put(key, JSON.stringify(status), { expirationTtl: CACHE_TTL_S });
  return status;
}
