import { Redirect, useRouter } from 'expo-router'
import { Tabs } from 'expo-router/js-tabs'
import { Pressable, View } from 'react-native'
import { IdentityGate } from '@/components/IdentityGate'
import { NavBar } from '@/components/NavBar'
import { Avatar, Chip, Loading } from '@/components/ui'
import { useConnection } from '@/lib/connection'
import { IdentityProvider, useIdentity } from '@/lib/identity'
import { fonts, space, useColors, useLayoutClass } from '@/lib/theme'

function HeaderRight() {
  const router = useRouter()
  const { connection } = useConnection()
  const { user } = useIdentity()
  const layout = useLayoutClass()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginRight: space.lg }}>
      {connection?.mode === 'demo' && <Chip label="Demo" icon="sparkles-outline" />}
      {layout === 'compact' && user && (
        <Pressable onPress={() => router.push('/settings')} accessibilityRole="button" accessibilityLabel="Settings" hitSlop={8}>
          <Avatar name={user.name} color={user.color} size={32} />
        </Pressable>
      )}
    </View>
  )
}

function AppTabs() {
  const c = useColors()
  const layout = useLayoutClass()
  return (
    <Tabs
      tabBar={(props) => <NavBar {...props} />}
      screenOptions={{
        tabBarPosition: layout === 'compact' ? 'bottom' : 'left',
        headerStyle: { backgroundColor: c.bg },
        headerShadowVisible: false,
        headerTitleAlign: 'left',
        headerTitleStyle: { fontFamily: fonts.bold, fontSize: layout === 'compact' ? 22 : 26, color: c.text },
        headerRight: () => <HeaderRight />,
        sceneStyle: { backgroundColor: c.bg },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="chores" options={{ title: 'Chores' }} />
      <Tabs.Screen name="shopping" options={{ title: 'Shopping' }} />
      <Tabs.Screen name="meals" options={{ title: 'Meals' }} />
      <Tabs.Screen name="recipes" options={{ title: 'Recipes', headerShown: false }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  )
}

export default function AppLayout() {
  const { ready, connection } = useConnection()
  if (!ready) return <Loading />
  if (!connection) return <Redirect href="/connect" />
  return (
    <IdentityProvider>
      <IdentityGate>
        <AppTabs />
      </IdentityGate>
    </IdentityProvider>
  )
}
