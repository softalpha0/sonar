// Draws Sonar's app icon, Android adaptive icon layers, splash image and favicon.
// A dot with three rings fading outward (a sonar ping), sky blue on the app's dark background.
// Run from apps/mobile:  node scripts/make-icons.mjs
import { Buffer } from 'node:buffer'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const OUT = new URL('../assets/images/', import.meta.url)
const BG = '#0B0F14'
const BLUE = '#0EA5E9'
const DOT = '#38BDF8'

/** The mark on a 1024 canvas. `scale` shrinks it around the centre (adaptive icons crop the edges). */
function mark({ scale = 1, color = BLUE, dot = DOT, fade = true } = {}) {
  const rings = [
    { r: 165, o: 1 },
    { r: 265, o: fade ? 0.6 : 1 },
    { r: 365, o: fade ? 0.3 : 1 },
  ]
  return `<g transform="translate(512 512) scale(${scale})">
    <circle r="70" fill="${dot}"/>
    ${rings.map((g) => `<circle r="${g.r}" fill="none" stroke="${color}" stroke-width="44" stroke-opacity="${g.o}"/>`).join('')}
  </g>`
}

const svg = (body, background) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
    ${background ? `<rect width="1024" height="1024" fill="${background}"/>` : ''}${body}</svg>`)

async function write(name, body, size, background) {
  await sharp(svg(body, background))
    .resize(size, size)
    .png()
    .toFile(fileURLToPath(new URL(name, OUT)))
  console.log('wrote', name, `${size}x${size}`)
}

// Full icon (Play Store, legacy launchers): mark with room around it on the dark background.
await write('icon.png', mark({ scale: 0.95 }), 1024, BG)
// Adaptive icon: launchers crop to the centre ~61%, so the mark is smaller on the foreground layer.
await write('android-icon-foreground.png', mark({ scale: 0.72 }), 512)
await write('android-icon-background.png', '', 512, BG)
// Themed (monochrome) icon: Android tints it, so one solid colour.
await write('android-icon-monochrome.png', mark({ scale: 0.72, color: '#FFFFFF', dot: '#FFFFFF', fade: false }), 432)
// Splash: transparent mark, shown on the dark splash background set in app.json.
await write('splash-icon.png', mark({ scale: 1 }), 512)
await write('favicon.png', mark({ scale: 1 }), 48, BG)
