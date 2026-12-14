import { Stack } from 'expo-router/stack'

import { useTheme } from '@/features/shell/data-access/use-theme'
import { ShellUiHeaderTitle } from '@/features/shell/ui/shell-ui-page-header'

// Keeps the See camera underneath the report even when the report is opened straight from a
// push notification, so the header back arrow and Android back always lead to See, not out of the app.
export const unstable_settings = { initialRouteName: 'index' }

export default function SeeLayout() {
  const { foregroundColor, navigationHeaderOptions, tintColor } = useTheme()

  return (
    <Stack screenOptions={{ gestureEnabled: true, ...navigationHeaderOptions }}>
      <Stack.Screen
        name="index"
        options={{
          headerTitle: () => (
            <ShellUiHeaderTitle
              foregroundColor={foregroundColor}
              icon="scan-outline"
              tintColor={tintColor}
              title="See"
            />
          ),
          title: 'See',
        }}
      />
      <Stack.Screen name="report" options={{ title: 'Safety report' }} />
      <Stack.Screen name="token" options={{ title: 'Token' }} />
    </Stack>
  )
}
