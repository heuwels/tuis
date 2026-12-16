import { Ionicons } from '@expo/vector-icons'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { View } from 'react-native'
import { useSettingsApi } from '@/api/settings'
import { signInError } from '@/components/settings/logic'
import { Button, Field, Muted, Text } from '@/components/ui'
import { radius, space, useColors } from '@/lib/theme'

/**
 * The browser sign-in for a server with a password. The server sets a
 * session cookie. The app then loads its data again.
 */
export function SignIn({ server }: { server: string }) {
  const c = useColors()
  const api = useSettingsApi()
  const queryClient = useQueryClient()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    if (!password || busy) return
    setBusy(true)
    setError(null)
    try {
      await api.session.signIn(password)
      await queryClient.resetQueries()
    } catch (e) {
      setError(signInError(e))
      setBusy(false)
    }
  }

  return (
    <View style={{ gap: space.lg }} testID="sign-in">
      <View style={{ width: 56, height: 56, borderRadius: radius.lg, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="lock-closed-outline" size={28} color={c.accent} />
      </View>
      <Text variant="title" role="heading">
        Sign in to Tuis
      </Text>
      <Muted variant="body">{`Type the password of the server at ${server}.`}</Muted>
      <Field
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
        autoCapitalize="none"
        autoFocus
        onSubmitEditing={submit}
        returnKeyType="go"
        error={error}
        testID="password"
      />
      <Button label="Sign in" onPress={submit} busy={busy} disabled={!password} testID="sign-in-submit" />
    </View>
  )
}
