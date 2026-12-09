// Adds Firebase (needed for push notifications on Android) only when google-services.json is present.
// That file comes from your own Firebase project and is gitignored, so a fresh clone still builds;
// it just won't receive threshold-alert pushes until you add one (see README → Run it yourself).
/* global __dirname */
const fs = require('fs')
const path = require('path')

const GOOGLE_SERVICES = './google-services.json'

module.exports = ({ config }) => {
  if (!fs.existsSync(path.join(__dirname, GOOGLE_SERVICES))) return config
  return { ...config, android: { ...config.android, googleServicesFile: GOOGLE_SERVICES } }
}
