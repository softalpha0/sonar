import notifee from '@notifee/react-native'
import { useStore } from '@nanostores/react'
import { usePathname, useRouter } from 'expo-router'
import { useEffect } from 'react'

import { $activeAlarm, handleAlarmEvent, restoreAlarmFromLaunch } from '@/features/wake/data-access/wake-alarm'

/** Opens the Alarm screen whenever an alarm is waiting: from the lock screen, a tap, or while in the app. */
export function WakeAlarmGate() {
  const router = useRouter()
  const pathname = usePathname()
  const alarm = useStore($activeAlarm)

  useEffect(() => {
    void restoreAlarmFromLaunch()
    return notifee.onForegroundEvent((event) => void handleAlarmEvent(event))
  }, [])

  useEffect(() => {
    if (alarm && pathname !== '/alarm') router.push('/alarm')
  }, [alarm, pathname, router])

  return null
}
