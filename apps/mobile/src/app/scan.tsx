import { CameraView, useCameraPermissions } from 'expo-camera'
import { useRouter } from 'expo-router'
import { useRef } from 'react'
import { StyleSheet, View } from 'react-native'
import { parsePairingLink } from '@/api/http'
import { Button, Muted, Screen, Text } from '@/components/ui'
import { space, useColors } from '@/lib/theme'

export default function ScanScreen() {
  const c = useColors()
  const router = useRouter()
  const [permission, requestPermission] = useCameraPermissions()
  const handled = useRef(false)

  if (!permission) return <Screen>{null}</Screen>
  if (!permission.granted) {
    return (
      <Screen>
        <Text variant="heading">Camera access</Text>
        <Muted variant="body">Tuis uses the camera only to read the pairing code. You can also type the server address and the code.</Muted>
        <Button label="Allow the camera" onPress={requestPermission} />
        <Button label="Type the code" kind="ghost" onPress={() => router.back()} />
      </Screen>
    )
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={({ data }) => {
          if (handled.current) return
          const link = parsePairingLink(data)
          if (!link) return
          handled.current = true
          router.replace({ pathname: '/pair', params: { server: link.server, code: link.code } })
        }}
      />
      <View style={{ position: 'absolute', bottom: space.xxl * 2, left: space.lg, right: space.lg, alignItems: 'center' }}>
        <View style={{ backgroundColor: c.overlay, borderRadius: 12, padding: space.md }}>
          <Text color="#fff" style={{ textAlign: 'center' }}>
            Point the camera at the QR code in Settings on your Tuis server.
          </Text>
        </View>
      </View>
    </View>
  )
}
