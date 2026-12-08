import { useIsFocused } from 'expo-router'
import { Text, View } from 'react-native'

import { SeeTokenMode } from '@/features/see/ui/see-token-mode'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { CoinGeckoAttribution } from '@/features/sonar/ui/coingecko-attribution'

/** See: point the camera at things. Token mode checks a token before you buy. */
export function SeeFeatureEntry() {
  const focused = useIsFocused()
  return (
    <ShellUiPage>
      <View className="gap-1">
        <Text className="text-lg font-semibold text-white">Scan before you buy</Text>
        <Text className="text-sm text-neutral-400">
          Scan a token QR code or paste its address to get a safety report.
        </Text>
      </View>
      <SeeTokenMode active={focused} />
      <CoinGeckoAttribution />
    </ShellUiPage>
  )
}
