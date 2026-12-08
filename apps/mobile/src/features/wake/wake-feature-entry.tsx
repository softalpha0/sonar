import { View } from 'react-native'

import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { CoinGeckoAttribution } from '@/features/sonar/ui/coingecko-attribution'
import { WakeAlarms } from '@/features/wake/ui/wake-alarms'
import { WakeAlerts } from '@/features/wake/ui/wake-alerts'

/** Wake: alarms for dumps on watched tokens and threshold alerts. */
export function WakeFeatureEntry() {
  return (
    <ShellUiPage>
      <WakeAlarms />
      <View className="h-px bg-neutral-800" />
      <WakeAlerts />
      <CoinGeckoAttribution />
    </ShellUiPage>
  )
}
