/**
 * Turns a Mobile Wallet Adapter error into a sentence a person can act on.
 * The raw errors are Java exception names ("LocalAssociationScenario$ConnectionFailedException:
 * Unable to connect to websocket server"), which mean nothing to a user.
 */
export function walletErrorMessage(
  error: unknown,
  cancelled = 'You cancelled in the wallet. Try again when ready.',
): string {
  const message = rawMessage(error)
  const code = error !== null && typeof error === 'object' && 'code' in error ? String(error.code) : ''
  const text = `${code} ${message}`

  if (/declin|reject|cancel/i.test(text)) return cancelled
  if (/WALLET_NOT_FOUND|no.*wallet|not found|ActivityNotFound/i.test(text)) {
    return 'No wallet app answered. Install a Solana wallet (or the Fake Wallet for testing) and try again.'
  }
  if (/websocket|ConnectionFailed|Timed out|association|Session not established|Disconnected/i.test(text)) {
    return "Your wallet app didn't answer in time. Open the wallet, unlock it, come back and tap Try again. If it keeps failing, try another wallet."
  }
  if (!message || /Exception|java\.|kotlin\.|\$/.test(message)) {
    return "The wallet couldn't finish the request. Tap Try again."
  }
  return message
}

function rawMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (error !== null && typeof error === 'object' && 'message' in error) return String(error.message)
  return typeof error === 'string' ? error : ''
}
