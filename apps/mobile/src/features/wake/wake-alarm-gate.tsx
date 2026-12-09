import notifee from '@notifee/react-native'
import { useStore } from '@nanostores/react'
import { useEffect } from 'react'
import { Modal } from 'react-native'

import { AlarmScreen } from '@/features/wake/alarm-screen'
import { $activeAlarm, handleAlarmEvent, restoreAlarmFromLaunch } from '@/features/wake/data-access/wake-alarm'

/**
 * Shows the full-screen alarm on top of everything while an alarm is waiting: from the lock
 * screen, a notification tap, or while in the app. It is a layer, not a route, so handling the
 * alarm never moves you around the app.
 */
export function WakeAlarmGate() {
  const alarm = useStore($activeAlarm)

  useEffect(() => {
    void restoreAlarmFromLaunch()
    return notifee.onForegroundEvent((event) => void handleAlarmEvent(event))
  }, [])

  return (
    <Modal
      animationType="fade"
      // The back button must not dismiss an alarm: Exit now or Snooze does.
      onRequestClose={() => undefined}
      statusBarTranslucent
      visible={alarm !== null}
    >
      <AlarmScreen />
    </Modal>
  )
}
