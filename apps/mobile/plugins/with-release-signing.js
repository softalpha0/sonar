// Signs release builds with Sonar's own key instead of Expo's default debug key.
//
// The keystore lives OUTSIDE the repository. Its path and passwords come from Gradle properties in
// %USERPROFILE%\.gradle\gradle.properties (outside every repo) or from environment variables:
//   sonarKeystorePath  / SONAR_KEYSTORE_PATH
//   sonarKeystorePwd   / SONAR_KEYSTORE_PWD
//   sonarKeyAlias      / SONAR_KEY_ALIAS      (default "sonar")
//   sonarKeyPwd        / SONAR_KEY_PWD        (default: same as the keystore password)
// If they are not set, the release APK comes out unsigned (never silently debug-signed), and debug
// builds are not affected. Re-applied on every prebuild, so it cannot be lost.
// Also turns R8 code shrinking off for release builds. Expo's template turns it on, and it strips
// classes that libraries load by name at runtime (Notifee's WorkManager database crashed the first
// release build on launch; Mobile Wallet Adapter and ML Kit do the same kind of lookup).
const { withAppBuildGradle, withGradleProperties } = require('expo/config-plugins')

const MARKER = '// sonar: release signing'

const SIGNING_CONFIG = `
        ${MARKER}
        sonarRelease {
            def sonarKeystorePath = findProperty("sonarKeystorePath") ?: System.getenv("SONAR_KEYSTORE_PATH")
            if (sonarKeystorePath) {
                def sonarStorePwd = findProperty("sonarKeystorePwd") ?: System.getenv("SONAR_KEYSTORE_PWD")
                storeFile file(sonarKeystorePath)
                storePassword sonarStorePwd
                keyAlias findProperty("sonarKeyAlias") ?: System.getenv("SONAR_KEY_ALIAS") ?: "sonar"
                keyPassword findProperty("sonarKeyPwd") ?: System.getenv("SONAR_KEY_PWD") ?: sonarStorePwd
            }
        }`

const RELEASE_PROPERTIES = {
  'android.enableMinifyInReleaseBuilds': 'false',
  'android.enableShrinkResourcesInReleaseBuilds': 'false',
}

function withNoShrinking(config) {
  return withGradleProperties(config, (cfg) => {
    for (const [key, value] of Object.entries(RELEASE_PROPERTIES)) {
      cfg.modResults = cfg.modResults.filter((item) => !(item.type === 'property' && item.key === key))
      cfg.modResults.push({ type: 'property', key, value })
    }
    return cfg
  })
}

module.exports = function withReleaseSigning(config) {
  config = withNoShrinking(config)
  return withAppBuildGradle(config, (cfg) => {
    let src = cfg.modResults.contents
    if (src.includes(MARKER)) return cfg

    // 1. Add the sonarRelease entry next to Expo's debug entry.
    const before = src
    src = src.replace(/(\n\s*signingConfigs\s*\{)/, `$1${SIGNING_CONFIG}`)
    if (src === before) throw new Error('with-release-signing: no signingConfigs block in app/build.gradle')

    // 2. In the release build type only, swap Expo's debug signing for ours.
    const release = /(\n\s*release\s*\{[^}]*?)signingConfig signingConfigs\.debug/
    if (!release.test(src)) throw new Error('with-release-signing: release block has no debug signingConfig to replace')
    src = src.replace(release, '$1signingConfig signingConfigs.sonarRelease')

    cfg.modResults.contents = src
    return cfg
  })
}
