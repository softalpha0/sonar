import { address, createSolanaRpc, type Address } from '@solana/kit'
import { useQuery } from '@tanstack/react-query'

import { proxy } from '@/features/sonar/proxy'

/**
 * The connected wallet's token holdings, for the Feel quick-pick.
 * Balances come straight from Solana RPC (Token program and Token-2022); names and prices
 * from our proxy in one /tokens call. Always mainnet: that is where tradable tokens live.
 */
const RPC_URL = process.env.EXPO_PUBLIC_SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com'
const rpc = createSolanaRpc(RPC_URL)

const TOKEN_PROGRAM = address('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA')
const TOKEN_2022_PROGRAM = address('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb')
const MAX_MINTS = 50

export interface Holding {
  mint: string
  amount: number
  decimals: number
  name: string | null
  symbol: string | null
  imageUrl: string | null
  priceUsd: number | null
  valueUsd: number | null
}

interface ParsedTokenAccount {
  info?: { mint?: string; tokenAmount?: { uiAmount?: number | null; decimals?: number } }
}

async function balancesByMint(owner: Address): Promise<Map<string, { amount: number; decimals: number }>> {
  const results = await Promise.all(
    [TOKEN_PROGRAM, TOKEN_2022_PROGRAM].map((programId) =>
      rpc.getTokenAccountsByOwner(owner, { programId }, { encoding: 'jsonParsed', commitment: 'confirmed' }).send(),
    ),
  )
  const byMint = new Map<string, { amount: number; decimals: number }>()
  for (const res of results) {
    for (const acc of res.value) {
      const parsed = (acc.account.data as { parsed?: ParsedTokenAccount }).parsed
      const mint = parsed?.info?.mint
      const amount = parsed?.info?.tokenAmount?.uiAmount ?? 0
      if (!mint || !amount) continue
      const prev = byMint.get(mint)
      byMint.set(mint, {
        amount: (prev?.amount ?? 0) + amount,
        decimals: parsed?.info?.tokenAmount?.decimals ?? prev?.decimals ?? 0,
      })
    }
  }
  return byMint
}

export async function fetchHoldings(owner: Address): Promise<Holding[]> {
  const balances = await balancesByMint(owner)
  const mints = [...balances.keys()].slice(0, MAX_MINTS)
  if (mints.length === 0) return []
  const { tokens } = await proxy.tokens(mints)
  return (
    tokens
      .map((t) => {
        const b = balances.get(t.mint)!
        return {
          mint: t.mint,
          amount: b.amount,
          decimals: t.decimals ?? b.decimals,
          name: t.name,
          symbol: t.symbol,
          imageUrl: t.imageUrl,
          priceUsd: t.priceUsd,
          valueUsd: t.priceUsd != null ? t.priceUsd * b.amount : null,
        }
      })
      // Tokens CoinGecko doesn't know have no pool to feel, so they are left out. Biggest first.
      .sort((a, b) => (b.valueUsd ?? 0) - (a.valueUsd ?? 0))
  )
}

export function useHoldings(owner: Address | undefined) {
  return useQuery({
    queryKey: ['holdings', owner],
    queryFn: () => fetchHoldings(owner!),
    enabled: Boolean(owner),
    staleTime: 60_000,
  })
}
