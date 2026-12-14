import type { JupiterQuote } from '@sonar/shared'
import {
  getBase58Decoder,
  getBase64Encoder,
  getTransactionDecoder,
  signature as toSignature,
  type SignatureBytes,
  type Transaction,
} from '@solana/kit'

import type { SolanaClient } from '@/features/cluster/data-access/create-solana-client'
import { proxy } from '@/features/sonar/proxy'

const CONFIRM_POLL_MS = 1_500
const CONFIRM_TIMEOUT_MS = 90_000

export type SwapStep = 'building' | 'signing' | 'confirming'

export class SwapError extends Error {
  constructor(
    message: string,
    /** Set when the transaction was sent but we couldn't confirm it: the user should check Solscan. */
    readonly signature?: string,
  ) {
    super(message)
  }
}

/**
 * Build the Jupiter swap transaction on the proxy, have the wallet sign and send it through
 * Mobile Wallet Adapter, then wait until the network confirms it. Returns the signature.
 * The user signs every transaction in their own wallet; Sonar never holds keys.
 */
export async function executeSwap({
  quote,
  owner,
  client,
  signAndSendTransaction,
  onStep,
  destinationTokenAccount,
}: {
  quote: JupiterQuote
  /** Pay: send the swap's output straight to this token account (the merchant's USDC account). */
  destinationTokenAccount?: string
  owner: string
  client: SolanaClient
  signAndSendTransaction: (tx: Transaction, minContextSlot: bigint) => Promise<SignatureBytes>
  onStep?: (step: SwapStep) => void
}): Promise<string> {
  onStep?.('building')
  const built = await proxy.swapTx(quote, owner, destinationTokenAccount)
  if (!built?.swapTransaction) throw new SwapError('Jupiter did not return a transaction. Try again.')
  if (built.simulationError) {
    throw new SwapError('This swap would fail on-chain right now (simulation failed). Try a smaller amount.')
  }
  const transaction = getTransactionDecoder().decode(getBase64Encoder().encode(built.swapTransaction))

  const { context } = await client.rpc.getLatestBlockhash({ commitment: 'confirmed' }).send()

  onStep?.('signing')
  const signatureBytes = await signAndSendTransaction(transaction, context.slot)
  const signature = getBase58Decoder().decode(signatureBytes)
  if (!signature) throw new SwapError('The wallet did not return a signature.')

  onStep?.('confirming')
  await waitForConfirmation(client, signature, built.lastValidBlockHeight)
  return signature
}

export async function waitForConfirmation(client: SolanaClient, signature: string, lastValidBlockHeight: number) {
  const sig = toSignature(signature)
  const deadline = Date.now() + CONFIRM_TIMEOUT_MS
  while (Date.now() < deadline) {
    const { value } = await client.rpc.getSignatureStatuses([sig]).send()
    const status = value[0]
    if (status?.err) {
      throw new SwapError('The swap failed on-chain (often slippage: the price moved). Nothing was swapped.', signature)
    }
    if (status && (status.confirmationStatus === 'confirmed' || status.confirmationStatus === 'finalized')) return
    if (!status) {
      const height = await client.rpc.getBlockHeight({ commitment: 'confirmed' }).send()
      if (height > BigInt(lastValidBlockHeight)) {
        throw new SwapError('The swap expired before it landed. Nothing was swapped. Try again.', signature)
      }
    }
    await new Promise((r) => setTimeout(r, CONFIRM_POLL_MS))
  }
  throw new SwapError("Sent, but we couldn't confirm it in time. Check Solscan.", signature)
}
