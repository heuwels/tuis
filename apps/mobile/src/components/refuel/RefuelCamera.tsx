import { CameraView, useCameraPermissions } from 'expo-camera'
import { useEffect, useRef, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Button, IconButton, Muted, Screen, Text } from '@/components/ui'
import { haptics } from '@/lib/haptics'
import { space, useColors } from '@/lib/theme'

export type PhotoStep = 'dash' | 'pump'

const STEPS: Record<PhotoStep, { title: string; hint: string }> = {
  dash: { title: 'Photo 1 of 2: the odometer', hint: 'Fill the frame with the odometer on the dash.' },
  pump: { title: 'Photo 2 of 2: the pump', hint: 'Fill the frame with the numbers on the pump or the receipt.' },
}

/** The camera for one photo of a fill-up. Each photo is optional. */
export function RefuelCamera({ step, car, onPhoto, onSkip, onType, onClose }: { step: PhotoStep; car: string; onPhoto: (uri: string) => void; onSkip: () => void; onType: () => void; onClose: () => void }) {
  const c = useColors()
  const [permission, request] = useCameraPermissions()
  const camera = useRef<CameraView>(null)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const ask = permission?.status === 'undetermined'
  useEffect(() => {
    if (ask) void request()
  }, [ask, request])

  if (!permission || ask) return <Screen>{null}</Screen>
  if (!permission.granted) {
    return (
      <Screen>
        <Text variant="heading">Camera access</Text>
        <Muted variant="body">Tuis reads the odometer and the pump from your photos. You can also type the numbers.</Muted>
        {permission.canAskAgain && <Button label="Allow the camera" onPress={request} />}
        <Button label="Type the numbers" kind="secondary" onPress={onType} />
      </Screen>
    )
  }

  const take = async () => {
    if (!ready || busy) return
    setBusy(true)
    setProblem(null)
    try {
      const photo = await camera.current?.takePictureAsync({ quality: 0.6 })
      if (!photo) throw new Error()
      haptics.tap()
      onPhoto(photo.uri)
    } catch {
      setProblem('The camera did not take the photo. Try again, or type the numbers.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" onCameraReady={() => setReady(true)} onMountError={() => setProblem('The camera is not available. Type the numbers.')} />
      <SafeAreaView style={{ flex: 1, justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, backgroundColor: c.overlay }}>
          <IconButton icon="close" label="Close" color="#fff" onPress={onClose} />
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong" color="#fff">
              {STEPS[step].title}
            </Text>
            <Text variant="small" color="#fff">
              {car}
            </Text>
          </View>
        </View>
        <View style={{ gap: space.lg, padding: space.lg, alignItems: 'center', backgroundColor: c.overlay }}>
          <Text color="#fff" style={{ textAlign: 'center' }} role={problem ? 'alert' : undefined}>
            {problem ?? STEPS[step].hint}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', justifyContent: 'space-between' }}>
            <CameraLink label="Type it" onPress={onType} />
            <Pressable
              onPress={take}
              disabled={!ready || busy}
              accessibilityRole="button"
              accessibilityLabel="Take the photo"
              testID="refuel-shutter"
              style={{ width: 76, height: 76, borderRadius: 38, borderWidth: 4, borderColor: '#fff', padding: 5, opacity: ready && !busy ? 1 : 0.5 }}>
              <View style={{ flex: 1, borderRadius: 38, backgroundColor: '#fff' }} />
            </Pressable>
            <CameraLink label="Skip" onPress={onSkip} />
          </View>
        </View>
      </SafeAreaView>
    </View>
  )
}

function CameraLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ minWidth: 80, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
      <Text variant="bodyStrong" color="#fff">
        {label}
      </Text>
    </Pressable>
  )
}
