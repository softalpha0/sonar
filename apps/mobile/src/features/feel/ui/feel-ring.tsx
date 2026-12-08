import { useEffect } from 'react'
import { Text, View } from 'react-native'
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'

const SELL = '#EF4444'
const NEUTRAL = '#208AEF'
const BUY = '#22C55E'

/**
 * The big Feel ring. It beats at the click rate (same 1–12 per second as the sound),
 * swells with heat, and turns green when buys dominate, red when sells do.
 */
export function FeelRing({
  clickRate,
  heat,
  buyShare,
  quiet,
  label,
  sublabel,
  size = 240,
}: {
  clickRate: number
  heat: number
  buyShare: number
  quiet: boolean
  label: string
  sublabel?: string
  size?: number
}) {
  const rate = useSharedValue(clickRate)
  const intensity = useSharedValue(heat)
  const share = useSharedValue(buyShare)
  const phase = useSharedValue(0)
  const active = useSharedValue(quiet ? 0 : 1)

  useEffect(() => {
    rate.value = clickRate
    intensity.value = withTiming(heat, { duration: 400 })
    share.value = withTiming(buyShare, { duration: 400 })
    active.value = withTiming(quiet ? 0 : 1, { duration: 600 })
  }, [clickRate, heat, buyShare, quiet, rate, intensity, share, active])

  // Advance the beat phase every frame: one full cycle per click.
  useFrameCallback((frame) => {
    const dt = (frame.timeSincePreviousFrame ?? 16) / 1000
    phase.value = (phase.value + dt * rate.value) % 1
  })

  const ringStyle = useAnimatedStyle(() => {
    // Sharp attack, slow decay, like a heartbeat.
    const beat = Math.exp(-phase.value * 6)
    const scale = 1 + active.value * (0.03 + 0.09 * intensity.value) * beat
    const color = interpolateColor(share.value, [0, 0.5, 1], [SELL, NEUTRAL, BUY])
    return {
      transform: [{ scale }],
      borderColor: color,
      opacity: 0.35 + 0.65 * active.value,
      shadowColor: color,
    }
  })

  const glowStyle = useAnimatedStyle(() => {
    const beat = Math.exp(-phase.value * 4)
    const color = interpolateColor(share.value, [0, 0.5, 1], [SELL, NEUTRAL, BUY])
    return {
      backgroundColor: color,
      opacity: active.value * (0.06 + 0.22 * intensity.value) * beat,
      transform: [{ scale: 1 + 0.15 * beat * active.value }],
    }
  })

  return (
    <View style={{ width: size, height: size }} className="items-center justify-center self-center">
      <Animated.View
        style={[{ position: 'absolute', width: size * 0.8, height: size * 0.8, borderRadius: size }, glowStyle]}
      />
      <Animated.View
        style={[
          {
            position: 'absolute',
            width: size * 0.82,
            height: size * 0.82,
            borderRadius: size,
            borderWidth: 6,
            elevation: 12,
          },
          ringStyle,
        ]}
      />
      <Text className="text-4xl font-bold text-white">{label}</Text>
      {sublabel ? <Text className="mt-1 text-sm text-neutral-400">{sublabel}</Text> : null}
    </View>
  )
}
