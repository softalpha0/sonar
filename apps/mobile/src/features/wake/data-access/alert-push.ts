import Constants from 'expo-constants'
import * as Notifications from 'expo-notifications'
import { AndroidImportance } from 'expo-notifications'

/**
 * Threshold alerts arrive as Expo push notifications sent by the proxy's cron job, so they work with
 * the app closed. The proxy sends them on channel "alerts" with category "sonar-alert" (a Swap button);
 * both names must match apps/proxy/src/cron.ts.
 */
export const ALERT_CHANNEL = 'alerts'
export const ALERT_CATEGORY = 'sonar-alert'
export const ALERT_ACTION_SWAP = 'swap'

export type PushResult = { token: string } | { problem: string }

async function setUpChannelAndCategory() {
  await Notifications.setNotificationChannelAsync(ALERT_CHANNEL, {
    name: 'Price and liquidity alerts',
    description: 'Your threshold alerts: price above or below, liquidity below, top-10 holders above.',
    importance: AndroidImportance.HIGH,
  })
  await Notifications.setNotificationCategoryAsync(ALERT_CATEGORY, [
    { identifier: ALERT_ACTION_SWAP, buttonTitle: 'Swap', options: { opensAppToForeground: true } },
  ])
}

/**
 * Asks for notification permission (in context, from the Alerts section) and gets this phone's Expo
 * push token. Push needs an EAS project id and Firebase set up in the build; without them this returns
 * a plain explanation instead of failing.
 */
export async function getAlertPushToken(): Promise<PushResult> {
  await setUpChannelAndCategory()
  let perm = await Notifications.getPermissionsAsync()
  if (!perm.granted) perm = await Notifications.requestPermissionsAsync()
  if (!perm.granted) return { problem: 'Allow notifications for Sonar so alerts can reach you.' }

  const projectId =
    (Constants.expoConfig?.extra?.eas as { projectId?: string } | undefined)?.projectId ??
    Constants.easConfig?.projectId
  if (!projectId) {
    return {
      problem:
        'Push is not set up in this build yet (no EAS project id). Alerts are saved but cannot reach this phone.',
    }
  }
  try {
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId })
    return { token: data }
  } catch {
    return {
      problem:
        'Push is not set up in this build yet (Firebase is missing). Alerts are saved but cannot reach this phone.',
    }
  }
}
