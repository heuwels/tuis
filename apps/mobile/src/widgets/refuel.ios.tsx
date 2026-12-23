import { Image, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui'
import { accessibilityLabel, containerBackground, font, foregroundStyle, frame, widgetURL } from '@expo/ui/swift-ui/modifiers'
import { createWidget, type WidgetEnvironment } from 'expo-widgets'

/**
 * The Quick refuel button for the Home Screen and the Lock Screen. A tap opens
 * the same link as the quick action of the app icon.
 *
 * The widget runs on its own, without the app. All that it uses must be inside
 * the function, so the colours of the theme are written here again.
 */
const RefuelWidget = (_props: object, environment: WidgetEnvironment) => {
  'widget'
  const link = widgetURL('tuis://refuel')
  const label = accessibilityLabel('Quick refuel')
  if (environment.widgetFamily === 'accessoryCircular') {
    return (
      <ZStack modifiers={[containerBackground('#00000000', 'widget'), link, label]}>
        <Image systemName="fuelpump.fill" size={24} />
      </ZStack>
    )
  }
  return (
    <VStack alignment="leading" modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'leading' }), containerBackground('#2f5d46', 'widget'), link, label]}>
      <Image systemName="fuelpump.fill" size={34} color="#f7f5f0" />
      <Spacer />
      <Text modifiers={[font({ size: 17, weight: 'semibold' }), foregroundStyle('#f7f5f0')]}>Quick refuel</Text>
    </VStack>
  )
}

export default createWidget('RefuelWidget', RefuelWidget)
