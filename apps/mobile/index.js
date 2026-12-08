// index.js
import './polyfill'

import notifee from '@notifee/react-native'

import { handleAlarmEvent } from './src/features/wake/data-access/wake-alarm'
import { registerWakeService } from './src/features/wake/data-access/wake-service'

// Wake: the foreground service runner and alarm taps while the app is in the background.
// Notifee requires both to be registered before the app renders, outside React.
registerWakeService()
notifee.onBackgroundEvent(handleAlarmEvent)

// Imported last on purpose: the registrations above must run before the app starts.
require('expo-router/entry')
