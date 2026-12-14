import { isSolanaAddress } from '@sonar/shared'
import { useLocalSearchParams } from 'expo-router'
import { Text } from 'react-native'

import { ReportFeature } from '@/features/see/report-feature'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'

/** The safety report screen. Mounted in both the See and the Feel stacks, so back returns to where you came from. */
export function ReportRoute() {
  const { mint, alert } = useLocalSearchParams<{ mint?: string; alert?: string }>()
  if (!mint || !isSolanaAddress(mint)) {
    return (
      <ShellUiPage>
        <Text className="py-16 text-center text-neutral-300">That is not a Solana token address.</Text>
      </ShellUiPage>
    )
  }
  return <ReportFeature alert={alert} key={mint} mint={mint} />
}
