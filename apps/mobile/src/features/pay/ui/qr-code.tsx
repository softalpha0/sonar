import encodeQR from 'qr'
import { useMemo } from 'react'
import { View } from 'react-native'
import Svg, { Path, Rect } from 'react-native-svg'

/** A QR code drawn as one SVG path (dark modules on white, with the standard quiet zone). */
export function QrCode({ value, size = 260 }: { value: string; size?: number }) {
  const { path, count } = useMemo(() => {
    const grid = encodeQR(value, 'raw', { ecc: 'medium', border: 2 })
    let d = ''
    grid.forEach((row, y) =>
      row.forEach((on, x) => {
        if (on) d += `M${x} ${y}h1v1h-1z`
      }),
    )
    return { path: d, count: grid.length }
  }, [value])

  return (
    <View className="self-center overflow-hidden rounded-2xl bg-white p-2">
      <Svg height={size} viewBox={`0 0 ${count} ${count}`} width={size}>
        <Rect fill="#ffffff" height={count} width={count} x={0} y={0} />
        <Path d={path} fill="#000000" />
      </Svg>
    </View>
  )
}
