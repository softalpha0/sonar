// Expo config plugin for Wake (AGENTS.md phase 4).
//
// Notifee declares its foreground service as `shortService`, which Android 14+ stops after ~3 minutes.
// Watching tokens for dumps runs for hours, so we redeclare it as `specialUse` (no time limit) and add
// the permissions Android 13/14 ask for: posting notifications, the special-use foreground service,
// and full-screen intents (the alarm that rings over the lock screen).
const fs = require('fs')
const path = require('path')
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins')

const SERVICE = 'app.notifee.core.ForegroundService'
const PERMISSIONS = [
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_SPECIAL_USE',
  'android.permission.USE_FULL_SCREEN_INTENT',
  'android.permission.WAKE_LOCK',
  'android.permission.VIBRATE',
]

/** The alarm sound must live in res/raw for a notification channel to use it ("sonar_alarm"). */
function withAlarmSound(config) {
  return withDangerousMod(config, [
    'android',
    async (cfg) => {
      const from = path.join(cfg.modRequest.projectRoot, 'assets', 'sounds', 'alarm.wav')
      const rawDir = path.join(cfg.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res', 'raw')
      fs.mkdirSync(rawDir, { recursive: true })
      fs.copyFileSync(from, path.join(rawDir, 'sonar_alarm.wav'))
      return cfg
    },
  ])
}

module.exports = function withWakeService(config) {
  config = withAlarmSound(config)
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults
    manifest.manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools'

    // ensurePermissions skips ones already declared (addPermission would duplicate them).
    AndroidConfig.Permissions.ensurePermissions(manifest, PERMISSIONS)

    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest)
    app.service = (app.service ?? []).filter((s) => s.$['android:name'] !== SERVICE)
    app.service.push({
      $: {
        'android:name': SERVICE,
        'android:exported': 'false',
        'android:foregroundServiceType': 'specialUse',
        'tools:replace': 'android:foregroundServiceType',
      },
      property: [
        {
          $: {
            'android:name': 'android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE',
            'android:value': 'Watches the user-selected tokens for sudden crashes and rings an alarm.',
          },
        },
      ],
    })

    // The main activity has to be allowed over the lock screen for the full-screen alarm.
    const main = AndroidConfig.Manifest.getMainActivityOrThrow(manifest)
    main.$['android:showWhenLocked'] = 'true'
    main.$['android:turnScreenOn'] = 'true'

    return cfg
  })
}
