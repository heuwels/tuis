import { Ionicons } from '@expo/vector-icons'
import { useState } from 'react'
import { Platform, Pressable, Share, View } from 'react-native'
import { useCreateToken, useDeleteToken, useTokens, type AccessToken } from '@/api/settings'
import { confirm } from '@/components/chores/ChoreSheets'
import { Button, Card, Checkbox, Chip, ChipRow, Divider, EmptyState, ErrorState, Field, IconButton, Loading, Muted, Row, Sheet, Text } from '@/components/ui'
import { addDays, todayIso } from '@/lib/dates'
import { haptics } from '@/lib/haptics'
import { radius, space, useColors, useLayoutClass } from '@/lib/theme'
import { ALL_SCOPES, SCOPE_GROUPS, expiryFromText, formatServerDate, isPast, parseScopes, parseServerDate, scopeSummary } from './logic'
import { BrowserOnly, SectionTitle, showError, useBrowserAccess } from './shared'

const EXPIRY_CHOICES = [
  { label: 'Never', days: null },
  { label: '30 days', days: 30 },
  { label: '90 days', days: 90 },
  { label: '1 year', days: 365 },
] as const

export function copyText(text: string): Promise<boolean> {
  if (Platform.OS === 'web') {
    return navigator.clipboard
      .writeText(text)
      .then(() => true)
      .catch(() => false)
  }
  return Share.share({ message: text })
    .then(() => true)
    .catch(() => false)
}

function NewTokenView({ token, onDone }: { token: string; onDone: () => void }) {
  const c = useColors()
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    if (await copyText(token)) {
      setCopied(true)
      haptics.success()
    }
  }
  return (
    <View style={{ gap: space.md }}>
      <Text>Copy this token now. Tuis does not show it again.</Text>
      <View style={{ backgroundColor: c.surface2, borderRadius: radius.md, padding: space.md }}>
        <Text selectable style={{ fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', fontSize: 13 }} testID="new-token">
          {token}
        </Text>
      </View>
      <Button label={copied ? (Platform.OS === 'web' ? 'Copied' : 'Shared') : Platform.OS === 'web' ? 'Copy the token' : 'Share the token'} icon={copied ? 'checkmark' : Platform.OS === 'web' ? 'copy-outline' : 'share-outline'} kind="secondary" onPress={copy} testID="copy-token" />
      <Button label="Done" onPress={onDone} />
    </View>
  )
}

function CreateTokenSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const c = useColors()
  const layout = useLayoutClass()
  const create = useCreateToken()
  const [name, setName] = useState('')
  const [scopes, setScopes] = useState<Set<string>>(() => new Set())
  const [expiry, setExpiry] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [token, setToken] = useState<string | null>(null)

  const toggle = (scope: string) =>
    setScopes((prev) => {
      const next = new Set(prev)
      if (next.has(scope)) next.delete(scope)
      else next.add(scope)
      return next
    })
  const toggleGroup = (group: readonly string[]) =>
    setScopes((prev) => {
      const all = group.every((s) => prev.has(s))
      const next = new Set(prev)
      for (const s of group) {
        if (all) next.delete(s)
        else next.add(s)
      }
      return next
    })

  const submit = async () => {
    const trimmed = name.trim()
    if (!trimmed) return setError('Type a name for the token.')
    if (scopes.size === 0) return setError('Choose one or more scopes.')
    const exp = expiryFromText(expiry)
    if ('error' in exp) return setError(exp.error)
    setError(null)
    try {
      const result = await create.mutateAsync({ name: trimmed, scopes: [...scopes], expiresAt: exp.value })
      setToken(result.token)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Tuis cannot make the token.')
    }
  }

  if (token) {
    return (
      <Sheet open={open} onClose={onClose} title="The token is ready">
        <NewTokenView token={token} onDone={onClose} />
      </Sheet>
    )
  }

  return (
    <Sheet open={open} onClose={onClose} title="New access token" footer={<Button label="Make the token" onPress={submit} busy={create.isPending} disabled={scopes.size === 0 || !name.trim()} testID="create-token" />}>
      <Field label="Name" value={name} onChangeText={setName} placeholder="For example, CLI or Home Assistant" autoFocus testID="token-name" />
      <View style={{ gap: space.sm }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text variant="label" color={c.textSoft}>
            Scopes
          </Text>
          <Button label={scopes.size === ALL_SCOPES.length ? 'Clear all' : 'Select all'} kind="ghost" onPress={() => setScopes(scopes.size === ALL_SCOPES.length ? new Set() : new Set(ALL_SCOPES))} />
        </Row>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {SCOPE_GROUPS.map((g) => (
            <View key={g.key} style={{ width: layout === 'compact' ? '100%' : '48%', borderWidth: 1, borderColor: c.line, borderRadius: radius.md, padding: space.sm, gap: space.xs }}>
              <Pressable onPress={() => toggleGroup(g.scopes)} role="button" aria-label={`All ${g.label} scopes`}>
                <Text variant="bodyStrong">{g.label}</Text>
              </Pressable>
              <Row gap={space.lg}>
                {g.scopes.map((s) => (
                  <Row key={s} gap={space.sm}>
                    <Checkbox checked={scopes.has(s)} onPress={() => toggle(s)} label={s} />
                    <Text variant="small">{s.split(':')[1]}</Text>
                  </Row>
                ))}
              </Row>
            </View>
          ))}
        </View>
      </View>
      <View style={{ gap: space.sm }}>
        <Field label="Expires (YYYY-MM-DD, empty for never)" value={expiry} onChangeText={setExpiry} placeholder="Never" autoCapitalize="none" testID="token-expiry" />
        <ChipRow>
          {EXPIRY_CHOICES.map((choice) => {
            const value = choice.days === null ? '' : addDays(todayIso(), choice.days)
            return <Chip key={choice.label} label={choice.label} selected={expiry === value} onPress={() => setExpiry(value)} />
          })}
        </ChipRow>
      </View>
      {error ? (
        <Text color={c.error} role="alert">
          {error}
        </Text>
      ) : null}
    </Sheet>
  )
}

function TokenRow({ token, onDelete }: { token: AccessToken; onDelete: () => void }) {
  const c = useColors()
  const scopes = parseScopes(token.scopes)
  const device = token.name.startsWith('Device: ')
  const expires = parseServerDate(token.expiresAt)
  const expired = expires !== null && isPast(expires)
  const dates = [
    `Made ${formatServerDate(token.createdAt) ?? 'now'}`,
    token.lastUsedAt ? `last used ${formatServerDate(token.lastUsedAt)}` : 'not used yet',
    expires ? (expired ? 'expired' : `expires ${formatServerDate(token.expiresAt)}`) : null,
  ].filter(Boolean)
  return (
    <Row gap={space.md} style={{ alignItems: 'flex-start', paddingVertical: space.sm }}>
      <Ionicons name={device ? 'phone-portrait-outline' : 'key-outline'} size={22} color={expired ? c.muted : c.accent} style={{ marginTop: 2 }} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {device ? token.name.slice('Device: '.length) : token.name}
        </Text>
        <Muted>{device ? 'A paired device' : scopeSummary(scopes)}</Muted>
        <Text variant="small" color={expired ? c.late : c.muted}>
          {dates.join(' · ')}
        </Text>
      </View>
      <IconButton icon="trash-outline" label={`Delete ${token.name}`} color={c.error} onPress={onDelete} />
    </Row>
  )
}

/** Personal access tokens for the CLI and other tools, and the tokens of paired devices. */
export function TokensSection() {
  const access = useBrowserAccess()
  const tokens = useTokens(access.allowed)
  const remove = useDeleteToken()
  const [creating, setCreating] = useState(false)

  const onDelete = async (token: AccessToken) => {
    const ok = await confirm(`Delete "${token.name}"?`, 'An app or device that uses this token loses access at once. You cannot undo this.', 'Delete')
    if (!ok) return
    try {
      await remove.mutateAsync(token.id)
    } catch (e) {
      showError('Tuis cannot delete the token', e)
    }
  }

  return (
    <View style={{ gap: space.lg }}>
      <SectionTitle
        title="Access tokens"
        body="A token lets the CLI, Home Assistant or a paired device use the API. Each token can use only its scopes."
        action={access.allowed ? <Button label="New" icon="add" onPress={() => setCreating(true)} testID="new-token" /> : undefined}
      />
      {!access.allowed ? (
        <BrowserOnly access={access} what="manage access tokens" />
      ) : tokens.isPending ? (
        <Loading />
      ) : tokens.isError ? (
        <ErrorState error={tokens.error} onRetry={() => tokens.refetch()} />
      ) : tokens.data.length === 0 ? (
        <EmptyState icon="key-outline" title="No tokens yet" body="Make a token to use the CLI, or pair a device." />
      ) : (
        <Card style={{ gap: 0, paddingVertical: space.xs }}>
          {tokens.data.map((t, i) => (
            <View key={t.id}>
              {i > 0 && <Divider />}
              <TokenRow token={t} onDelete={() => onDelete(t)} />
            </View>
          ))}
        </Card>
      )}
      <CreateTokenSheet key={creating ? 'open' : 'closed'} open={creating} onClose={() => setCreating(false)} />
    </View>
  )
}

