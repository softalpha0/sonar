import type { Candle } from '@sonar/shared'
import { View } from 'react-native'
import Svg, { Polyline } from 'react-native-svg'

/** Small price line from minute candles (close prices). Green if up over the window, red if down. */
export function Sparkline({
  candles,
  width = 320,
  height = 48,
}: {
  candles: Candle[]
  width?: number
  height?: number
}) {
  if (candles.length < 2) return <View style={{ width, height }} />
  const closes = candles.map((c) => c[4])
  const min = Math.min(...closes)
  const max = Math.max(...closes)
  const span = max - min || 1
  const pad = 2
  const points = closes
    .map((v, i) => {
      const x = pad + (i / (closes.length - 1)) * (width - pad * 2)
      const y = pad + (1 - (v - min) / span) * (height - pad * 2)
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
  const up = closes[closes.length - 1]! >= closes[0]!
  return (
    <Svg width={width} height={height}>
      <Polyline
        points={points}
        fill="none"
        stroke={up ? '#22C55E' : '#EF4444'}
        strokeWidth={2}
        strokeLinejoin="round"
      />
    </Svg>
  )
}
