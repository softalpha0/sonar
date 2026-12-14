import { CURRENCIES } from '@sonar/shared'
import { Pressable, ScrollView, Text } from 'react-native'

/** A horizontal row of the 20 supported currencies. Used by See → Price and See → Pay. */
export function CurrencyRow({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
      {CURRENCIES.map((c) => (
        <Pressable
          key={c.code}
          accessibilityLabel={c.name}
          accessibilityRole="button"
          className={`rounded-full px-4 py-2 ${value === c.code ? 'bg-sky-600' : 'bg-neutral-800'}`}
          onPress={() => onChange(c.code)}
        >
          <Text className="text-sm text-white">
            {c.symbol} {c.code.toUpperCase()}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  )
}
