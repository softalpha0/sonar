import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { CoinGeckoAttribution } from '@/features/sonar/ui/coingecko-attribution'
import { WakeAlarms } from '@/features/wake/ui/wake-alarms'

/** Wake: alarms for dumps on watched tokens (and, below, threshold alerts). */
export function WakeFeatureEntry() {
  return (
    <ShellUiPage>
      <WakeAlarms />
      <CoinGeckoAttribution />
    </ShellUiPage>
  )
}
