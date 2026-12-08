// Generates the Feel sound samples into assets/sounds/ as 16-bit mono WAV files.
// Pure synthesis (sine waves + a little noise), so the sounds are ours: no licence to track.
// Run from apps/mobile: node scripts/make-sounds.mjs
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const RATE = 44_100
const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'sounds')

/** Seeded noise so every run produces identical files (clean git diffs). */
let seed = 42
const noise = () => {
  seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648
  return (seed / 2_147_483_648) * 2 - 1
}

function wav(samples) {
  const data = Buffer.alloc(samples.length * 2)
  samples.forEach((s, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32_767), i * 2))
  const header = Buffer.alloc(44)
  header.write('RIFF', 0)
  header.writeUInt32LE(36 + data.length, 4)
  header.write('WAVE', 8)
  header.write('fmt ', 12)
  header.writeUInt32LE(16, 16) // fmt chunk size
  header.writeUInt16LE(1, 20) // PCM
  header.writeUInt16LE(1, 22) // mono
  header.writeUInt32LE(RATE, 24)
  header.writeUInt32LE(RATE * 2, 28) // byte rate
  header.writeUInt16LE(2, 32) // block align
  header.writeUInt16LE(16, 34) // bits per sample
  header.write('data', 36)
  header.writeUInt32LE(data.length, 40)
  return Buffer.concat([header, data])
}

/** Render `ms` of audio from a function of time in seconds. Short fade-in/out avoids pops. */
function render(ms, fn) {
  const n = Math.round((RATE * ms) / 1000)
  const fade = Math.round(RATE * 0.002)
  return Array.from({ length: n }, (_, i) => {
    const edge = Math.min(1, i / fade, (n - 1 - i) / fade)
    return fn(i / RATE) * edge
  })
}

/** Short woody click. `pitch` scales the frequency (0.5 = sellers dominate, 2 = buyers). */
const click = (pitch) =>
  render(28, (t) => {
    const f = 1_300 * pitch
    const body = Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 220)
    const tick = noise() * Math.exp(-t * 1_400) * 0.5
    return (body + tick) * 0.8
  })

/** Bright two-tone ping for a big buy. */
const ping = () =>
  render(220, (t) => {
    const a = Math.sin(2 * Math.PI * 2_093 * t) // C7
    const b = Math.sin(2 * Math.PI * 3_136 * t) * 0.5 // G7
    return (a + b) * Math.exp(-t * 18) * 0.6
  })

/**
 * Deep thud for a big sell. Phone speakers can't play much below ~150 Hz, so the pitch
 * sweeps 180 → 70 Hz with a second harmonic to stay audible; the long vibration does the rest.
 */
const thud = () => {
  let phase = 0
  return render(420, (t) => {
    const f = 70 + 110 * Math.exp(-t * 14)
    phase += (2 * Math.PI * f) / RATE
    const body = Math.sin(phase) + 0.45 * Math.sin(2 * phase)
    const hit = noise() * Math.exp(-t * 90) * 0.35
    return (body * Math.exp(-t * 7) + hit) * 0.75
  })
}

/**
 * Wake alarm: two-tone beeps (880 / 1175 Hz), 1.6 s, made to loop. Loud and unlike a normal
 * notification. Copied into the Android app as res/raw/sonar_alarm.wav by plugins/with-wake-service.js.
 */
const alarm = () =>
  render(1_600, (t) => {
    const beat = Math.floor(t / 0.2)
    const inBeep = t % 0.2 < 0.16
    if (!inBeep) return 0
    const f = beat % 2 ? 1_175 : 880
    return (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(2 * Math.PI * 2 * f * t)) * 0.7
  })

/** Must match CLICK_PITCHES in src/features/feel/data-access/feel-sound.ts */
const CLICK_PITCHES = [0.5, 0.71, 1, 1.41, 2]

mkdirSync(outDir, { recursive: true })
CLICK_PITCHES.forEach((p, i) => writeFileSync(join(outDir, `click-${i}.wav`), wav(click(p))))
writeFileSync(join(outDir, 'ping.wav'), wav(ping()))
writeFileSync(join(outDir, 'thud.wav'), wav(thud()))
writeFileSync(join(outDir, 'alarm.wav'), wav(alarm()))
console.log(`Wrote ${CLICK_PITCHES.length + 3} sounds to ${outDir}`)
