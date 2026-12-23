import { Column, Image, Text } from '@expo/ui/jetpack-compose'
import { background, cornerRadius, fillMaxSize, openURL, paddingAll, size } from '@expo/ui/jetpack-compose/modifiers'
import { createWidget } from 'expo-widgets'

/**
 * The Quick refuel button for the home screen. A tap opens the same link as
 * the shortcut of the app icon. plugins/withRefuelShortcut.js makes the icon.
 *
 * The widget runs on its own, without the app. All that it uses must be inside
 * the function, so the colours of the theme are written here again.
 */
const RefuelWidget = () => {
  'widget'
  return (
    <Column
      horizontalAlignment="center"
      verticalArrangement="center"
      modifiers={[fillMaxSize(), background('#2f5d46'), cornerRadius(20), openURL('tuis://refuel'), paddingAll(4)]}>
      <Image source={{ uri: 'shortcut_refuel' }} contentDescription={null} modifiers={[size(32, 32)]} />
      <Text color="#f7f5f0" maxLines={1} style={{ fontSize: 13, textAlign: 'center' }}>
        Quick refuel
      </Text>
    </Column>
  )
}

export default createWidget('RefuelWidget', RefuelWidget)
