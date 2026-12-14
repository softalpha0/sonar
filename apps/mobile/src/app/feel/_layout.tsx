import { Stack } from 'expo-router/stack'

import { useTheme } from '@/features/shell/data-access/use-theme'
import { ShellUiHeaderTitle } from '@/features/shell/ui/shell-ui-page-header'

// Keeps the Feel screen under a report opened from a list on Home, so back lands on Feel.
export const unstable_settings = { initialRouteName: 'index' }

export default function FeelLayout() {
  const { foregroundColor, navigationHeaderOptions, tintColor } = useTheme()

  return (
    <Stack screenOptions={{ gestureEnabled: true, ...navigationHeaderOptions }}>
      <Stack.Screen
        name="index"
        options={{
          headerTitle: () => (
            <ShellUiHeaderTitle
              foregroundColor={foregroundColor}
              icon="pulse-outline"
              tintColor={tintColor}
              title="Feel"
            />
          ),
          title: 'Feel',
        }}
      />
      <Stack.Screen name="report" options={{ title: 'Safety report' }} />
      <Stack.Screen name="token" options={{ title: 'Token' }} />
    </Stack>
  )
}
