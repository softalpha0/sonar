import notifee, {
  AndroidCategory,
  AndroidImportance,
  AndroidVisibility,
  type Event,
  EventType,
} from '@notifee/react-native'
import { atom } from 'nanostores'
import { createMMKV } from 'react-native-mmkv'

/**
 * Wake's alarm: a high-priority notification that launches the full-screen Alarm screen over the
 * lock screen, rings with our alarm sound, and offers Exit now / Snooze.
 */

// Channel settings can't change after creation on Android, so the ids carry a version.
export const ALARM_CHANNEL = 'wake-alarm-v1'
export const SERVICE_CHANNEL = 'wake-service-v1'
export const ALARM_NOTIFICATION_ID = 'wake-alarm'
const ACTION_EXIT = 'exit'
const ACTION_SNOOZE = 'snooze'

export interface ActiveAlarm {
  mint: string
  symbol: string
  /** "Price -26% in 2 minutes" */
  message: string
  at: number
  /** True when this came from "Replay a real dump" (recorded data), never from live trades. */
  replay: boolean
  /** Overrides "{symbol} is dumping", e.g. for the Test alarm, which must not claim a dump. */
  title?: string
}

export function alarmTitle(alarm: ActiveAlarm): string {
  return alarm.title ?? `${alarm.replay ? 'Replay · ' : ''}${alarm.symbol} is dumping`
}

const storage = createMMKV({ id: 'sonar-wake' })
const ACTIVE_KEY = 'active-alarm'

function loadActive(): ActiveAlarm | null {
  try {
    const raw = storage.getString(ACTIVE_KEY)
    return raw ? (JSON.parse(raw) as ActiveAlarm) : null
  } catch {
    return null
  }
}

/** The alarm waiting to be handled. The root layout opens the Alarm screen while this is set. */
export const $activeAlarm = atom<ActiveAlarm | null>(loadActive())
$activeAlarm.listen((a) => (a ? storage.set(ACTIVE_KEY, JSON.stringify(a)) : storage.remove(ACTIVE_KEY)))

export async function ensureChannels() {
  await notifee.createChannel({
    id: ALARM_CHANNEL,
    name: 'Dump alarms',
    description: 'Rings when a token you watch is dumping.',
    importance: AndroidImportance.HIGH,
    visibility: AndroidVisibility.PUBLIC,
    bypassDnd: true,
    sound: 'sonar_alarm',
    vibration: true,
    // Notifee wants pairs of positive numbers (wait ms, buzz ms); a leading 0 is rejected.
    vibrationPattern: [300, 600, 300, 600],
  })
  await notifee.createChannel({
    id: SERVICE_CHANNEL,
    name: 'Watching tokens',
    description: 'Shown while Sonar watches your tokens in the background.',
    importance: AndroidImportance.LOW,
  })
}

/** Ring the alarm. Also used by Replay, with replay: true and a "Replay" label everywhere. */
export async function fireAlarm(alarm: ActiveAlarm) {
  $activeAlarm.set(alarm)
  await ensureChannels()
  const title = alarmTitle(alarm)
  await notifee.displayNotification({
    id: ALARM_NOTIFICATION_ID,
    title,
    body: alarm.message,
    data: {
      mint: alarm.mint,
      symbol: alarm.symbol,
      message: alarm.message,
      at: String(alarm.at),
      replay: alarm.replay ? '1' : '0',
      ...(alarm.title ? { title: alarm.title } : {}),
    },
    android: {
      channelId: ALARM_CHANNEL,
      category: AndroidCategory.ALARM,
      importance: AndroidImportance.HIGH,
      visibility: AndroidVisibility.PUBLIC,
      sound: 'sonar_alarm',
      loopSound: true,
      ongoing: true,
      autoCancel: false,
      color: '#EF4444',
      pressAction: { id: 'default', launchActivity: 'default' },
      fullScreenAction: { id: 'default', launchActivity: 'default' },
      actions: [
        { title: 'Exit now', pressAction: { id: ACTION_EXIT, launchActivity: 'default' } },
        { title: 'Snooze', pressAction: { id: ACTION_SNOOZE } },
      ],
    },
  })
}

/** Stop the ringing notification. The Alarm screen calls this for both Exit now and Snooze. */
export async function clearAlarm() {
  $activeAlarm.set(null)
  await notifee.cancelNotification(ALARM_NOTIFICATION_ID).catch(() => undefined)
}

function alarmFromData(data: Record<string, unknown> | undefined): ActiveAlarm | null {
  if (!data || typeof data.mint !== 'string') return null
  return {
    mint: data.mint,
    symbol: String(data.symbol ?? ''),
    message: String(data.message ?? ''),
    at: Number(data.at) || Date.now(),
    replay: data.replay === '1',
    title: typeof data.title === 'string' ? data.title : undefined,
  }
}

/** Handles taps on the alarm notification, in the foreground and the background. */
export async function handleAlarmEvent({ type, detail }: Event) {
  if (detail.notification?.id !== ALARM_NOTIFICATION_ID) return
  if (type === EventType.ACTION_PRESS && detail.pressAction?.id === ACTION_SNOOZE) {
    await clearAlarm()
    return
  }
  if (type === EventType.PRESS || type === EventType.ACTION_PRESS) {
    const alarm = alarmFromData(detail.notification?.data)
    if (alarm) $activeAlarm.set(alarm)
  }
}

/** If the app was opened by the alarm (full-screen intent or a tap), make sure the alarm is active. */
export async function restoreAlarmFromLaunch() {
  const initial = await notifee.getInitialNotification().catch(() => null)
  if (initial?.notification.id === ALARM_NOTIFICATION_ID) {
    if (initial.pressAction.id === ACTION_SNOOZE) {
      await clearAlarm()
      return
    }
    const alarm = alarmFromData(initial.notification.data)
    if (alarm) $activeAlarm.set(alarm)
  }
}
