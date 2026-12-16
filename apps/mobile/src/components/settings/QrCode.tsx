import { useMemo } from 'react'
import { View } from 'react-native'
import Svg, { Path, Rect } from 'react-native-svg'
import { qrPath } from './logic'

/**
 * A QR code drawn with react-native-svg, so it works on iOS, Android and the
 * web. It is always black on white, also in dark mode, because scanners need
 * that contrast.
 */
export function QrCode({ value, size = 240, label }: { value: string; size?: number; label: string }) {
  const qr = useMemo(() => qrPath(value), [value])
  // A whole number of pixels for each module, so the edges stay sharp.
  const px = Math.max(1, Math.floor(size / qr.size)) * qr.size
  return (
    <View role="img" aria-label={label} style={{ width: px, height: px, borderRadius: 12, overflow: 'hidden', backgroundColor: '#ffffff' }}>
      <Svg width={px} height={px} viewBox={`0 0 ${qr.size} ${qr.size}`}>
        <Rect x={0} y={0} width={qr.size} height={qr.size} fill="#ffffff" />
        <Path d={qr.path} fill="#000000" />
      </Svg>
    </View>
  )
}
