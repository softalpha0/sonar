// Keeps local Android builds gentle on a laptop: at most 2 Gradle workers and a 2 GB Gradle heap.
// Written into android/gradle.properties on every prebuild, so the limits survive regenerating android/.
const { withGradleProperties } = require('expo/config-plugins')

const LIMITS = {
  'org.gradle.workers.max': '2',
  'org.gradle.jvmargs': '-Xmx2g -XX:MaxMetaspaceSize=512m',
}

module.exports = function withGradleLimits(config) {
  return withGradleProperties(config, (cfg) => {
    for (const [key, value] of Object.entries(LIMITS)) {
      cfg.modResults = cfg.modResults.filter((item) => !(item.type === 'property' && item.key === key))
      cfg.modResults.push({ type: 'property', key, value })
    }
    return cfg
  })
}
