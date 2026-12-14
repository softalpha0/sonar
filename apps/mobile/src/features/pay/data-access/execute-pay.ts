import { toBaseUnits, USDC_MINT, type JupiterQuote } from '@sonar/shared'
import {
  AccountRole,
  address,
  appendTransactionMessageInstructions,
  compileTransaction,
  createTransactionMessage,
  getAddressEncoder,
  getBase58Decoder,
  getProgramDerivedAddress,
  getU64Encoder,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
  type Address,
  type Instruction,
  type SignatureBytes,
  type Transaction,
} from '@solana/kit'

import type { SolanaClient } from '@/features/cluster/data-access/create-solana-client'
import { executeSwap, SwapError, waitForConfirmation, type SwapStep } from '@/features/swap/data-access/execute-swap'

/**
 * Pay a Solana Pay request (AGENTS.md 6.6). Sonar builds the transaction; the customer signs and sends it
 * in their own wallet through Mobile Wallet Adapter. Sonar never holds keys or funds.
 */

const TOKEN_PROGRAM = address('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA')
const ATA_PROGRAM = address('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL')
const SYSTEM_PROGRAM = address('11111111111111111111111111111111')
const USDC = address(USDC_MINT)
const USDC_DECIMALS = 6

type SignAndSend = (tx: Transaction, minContextSlot: bigint) => Promise<SignatureBytes>

/** The associated token account of `owner` for `mint` (classic SPL Token program; USDC lives there). */
export async function associatedTokenAccount(owner: Address, mint: Address = USDC): Promise<Address> {
  const enc = getAddressEncoder()
  const [ata] = await getProgramDerivedAddress({
    programAddress: ATA_PROGRAM,
    seeds: [enc.encode(owner), enc.encode(TOKEN_PROGRAM), enc.encode(mint)],
  })
  return ata
}

/** Create `owner`'s token account for `mint` if it is missing; does nothing if it exists. */
function createAtaIdempotent(payer: Address, ata: Address, owner: Address, mint: Address): Instruction {
  return {
    programAddress: ATA_PROGRAM,
    accounts: [
      { address: payer, role: AccountRole.WRITABLE_SIGNER },
      { address: ata, role: AccountRole.WRITABLE },
      { address: owner, role: AccountRole.READONLY },
      { address: mint, role: AccountRole.READONLY },
      { address: SYSTEM_PROGRAM, role: AccountRole.READONLY },
      { address: TOKEN_PROGRAM, role: AccountRole.READONLY },
    ],
    data: new Uint8Array([1]), // CreateIdempotent
  }
}

/** SPL Token TransferChecked: moves `amount` base units and checks the mint and decimals. */
function transferChecked(
  source: Address,
  mint: Address,
  destination: Address,
  authority: Address,
  amount: bigint,
  decimals: number,
): Instruction {
  const data = new Uint8Array(10)
  data[0] = 12 // TransferChecked
  data.set(getU64Encoder().encode(amount), 1)
  data[9] = decimals
  return {
    programAddress: TOKEN_PROGRAM,
    accounts: [
      { address: source, role: AccountRole.WRITABLE },
      { address: mint, role: AccountRole.READONLY },
      { address: destination, role: AccountRole.WRITABLE },
      { address: authority, role: AccountRole.READONLY_SIGNER },
    ],
    data,
  }
}

/** System Program Transfer: `lamports` from `from` to `to`. */
function transferSol(from: Address, to: Address, lamports: bigint): Instruction {
  const data = new Uint8Array(12)
  data[0] = 2 // Transfer (u32 little-endian)
  data.set(getU64Encoder().encode(lamports), 4)
  return {
    programAddress: SYSTEM_PROGRAM,
    accounts: [
      { address: from, role: AccountRole.WRITABLE_SIGNER },
      { address: to, role: AccountRole.WRITABLE },
    ],
    data,
  }
}

async function sendInstructions(
  client: SolanaClient,
  payer: Address,
  instructions: Instruction[],
  signAndSendTransaction: SignAndSend,
  onStep?: (step: SwapStep) => void,
): Promise<string> {
  onStep?.('building')
  const { value: blockhash, context } = await client.rpc.getLatestBlockhash({ commitment: 'confirmed' }).send()
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayer(payer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
    (m) => appendTransactionMessageInstructions(instructions, m),
  )
  const transaction = compileTransaction(message)
  onStep?.('signing')
  const signature = getBase58Decoder().decode(await signAndSendTransaction(transaction, context.slot))
  if (!signature) throw new SwapError('The wallet did not return a signature.')
  onStep?.('confirming')
  await waitForConfirmation(client, signature, Number(blockhash.lastValidBlockHeight))
  return signature
}

export interface PayArgs {
  client: SolanaClient
  owner: string
  merchant: string
  signAndSendTransaction: SignAndSend
  onStep?: (step: SwapStep) => void
}

/** Pay USDC straight from the customer's USDC. Creates the merchant's USDC account if needed. */
export async function payUsdcDirect({ usdc, ...a }: PayArgs & { usdc: string }): Promise<string> {
  const owner = address(a.owner)
  const merchant = address(a.merchant)
  const [from, to] = await Promise.all([associatedTokenAccount(owner), associatedTokenAccount(merchant)])
  const amount = BigInt(toBaseUnits(usdc, USDC_DECIMALS))
  return sendInstructions(
    a.client,
    owner,
    [createAtaIdempotent(owner, to, merchant, USDC), transferChecked(from, USDC, to, owner, amount, USDC_DECIMALS)],
    a.signAndSendTransaction,
    a.onStep,
  )
}

/** Pay SOL straight from the customer's SOL (a Solana Pay request with no spl-token). */
export async function paySolDirect({ sol, ...a }: PayArgs & { sol: string }): Promise<string> {
  const owner = address(a.owner)
  const lamports = BigInt(toBaseUnits(sol, 9))
  return sendInstructions(
    a.client,
    owner,
    [transferSol(owner, address(a.merchant), lamports)],
    a.signAndSendTransaction,
    a.onStep,
  )
}

async function accountExists(client: SolanaClient, account: Address): Promise<boolean> {
  const { value } = await client.rpc.getAccountInfo(account, { encoding: 'base64', commitment: 'confirmed' }).send()
  return value !== null
}

/**
 * Pay USDC with another token: a Jupiter ExactOut swap whose output (exactly the asked USDC) goes straight
 * into the merchant's USDC account. If the merchant has never held USDC, the customer's wallet first
 * signs a small transaction that opens that account (about 0.002 SOL of rent, paid once).
 */
export async function payUsdcWithSwap({ quote, ...a }: PayArgs & { quote: JupiterQuote }): Promise<string> {
  const owner = address(a.owner)
  const merchant = address(a.merchant)
  const merchantUsdc = await associatedTokenAccount(merchant)
  if (!(await accountExists(a.client, merchantUsdc))) {
    await sendInstructions(
      a.client,
      owner,
      [createAtaIdempotent(owner, merchantUsdc, merchant, USDC)],
      a.signAndSendTransaction,
      a.onStep,
    )
  }
  return executeSwap({
    quote,
    owner: a.owner,
    client: a.client,
    signAndSendTransaction: a.signAndSendTransaction,
    onStep: a.onStep,
    destinationTokenAccount: merchantUsdc,
  })
}

/** USDC balance of an owner's USDC account in whole USDC (0 when the account doesn't exist yet). */
export async function usdcBalance(client: SolanaClient, owner: string): Promise<number> {
  const ata = await associatedTokenAccount(address(owner))
  try {
    const { value } = await client.rpc.getTokenAccountBalance(ata, { commitment: 'confirmed' }).send()
    return Number(value.uiAmountString ?? '0')
  } catch {
    return 0
  }
}

