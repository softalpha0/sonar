import { Linking, Pressable, Text } from 'react-native'

const URL = 'https://www.coingecko.com/en/api'

/** Required on every screen that shows CoinGecko data (brand.coingecko.com attribution guide). */
export function CoinGeckoAttribution() {
  return (
    <Pressable
      accessibilityRole="link"
      className="items-center py-3"
      hitSlop={8}
      onPress={() => Linking.openURL(URL).catch(() => undefined)}
    >
      <Text className="text-xs text-neutral-400">
        Data by <Text className="text-neutral-200 underline">CoinGecko API</Text>
      </Text>
    </Pressable>
  )
}
