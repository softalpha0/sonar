/**
 * Builds the app's C++ code with CMake 3.31 instead of the default 3.22.1.
 *
 * Why: on Windows, React Native's codegen creates object files with paths over 260 characters
 * (e.g. react-native-gesture-handler, 328 characters). CMake 3.22.1 ships ninja 1.10, which cannot use
 * long paths even with Windows long paths enabled; the ninja in CMake 3.31 can.
 * Gradle installs this CMake version from the Android SDK if it is missing.
 * Needs Windows "LongPathsEnabled" = 1 (see README, Run it yourself). Harmless on macOS/Linux.
 */
const { withAppBuildGradle } = require('expo/config-plugins')

const CMAKE_VERSION = '3.31.6'
const MARKER = '// sonar: cmake version'

module.exports = function withCmakeVersion(config) {
  return withAppBuildGradle(config, (cfg) => {
    const src = cfg.modResults.contents
    if (src.includes(MARKER)) return cfg
    cfg.modResults.contents = src.replace(
      /\nandroid\s*\{\n/,
      `\nandroid {\n    ${MARKER}\n    externalNativeBuild {\n        cmake {\n            version "${CMAKE_VERSION}"\n        }\n    }\n`,
    )
    if (!cfg.modResults.contents.includes(MARKER)) {
      throw new Error('with-cmake-version: could not find the android { block in app/build.gradle')
    }
    return cfg
  })
}
