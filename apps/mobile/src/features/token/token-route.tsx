import { isSolanaAddress } from '@sonar/shared'
import { useLocalSearchParams } from 'expo-router'
import { Text } from 'react-native'

import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { TokenFeature } from '@/features/token/token-feature'

/** The token page. Mounted in both the Feel and the See stacks, so back returns to where you came from. */
export function TokenRoute() {
  const { mint } = useLocalSearchParams<{ mint?: string }>()
  if (!mint || !isSolanaAddress(mint)) {
    return (
      <ShellUiPage>
        <Text className="py-16 text-center text-neutral-300">That is not a Solana token address.</Text>
      </ShellUiPage>
    )
  }
  return <TokenFeature key={mint} mint={mint} />
}
