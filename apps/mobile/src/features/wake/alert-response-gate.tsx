import * as Notifications from 'expo-notifications'
import { isSolanaAddress } from '@sonar/shared'
import { useRouter } from 'expo-router'
import { useEffect } from 'react'

/**
 * A threshold alert push was tapped (or its Swap button): open that token's Report with the alert
 * shown and Buy / Sell ready. Works when the push launched the app, too.
 */
export function AlertResponseGate() {
  const router = useRouter()
  const last = Notifications.useLastNotificationResponse()

  useEffect(() => {
    if (!last) return
    const content = last.notification.request.content
    const data = content.data as { kind?: string; mint?: string } | null
    if (data?.kind !== 'thresholdAlert' || !data.mint || !isSolanaAddress(data.mint)) return
    router.push({ pathname: '/see/report', params: { mint: data.mint, alert: content.body ?? 'Alert' } })
    void Notifications.clearLastNotificationResponseAsync()
  }, [last, router])

  return null
}
