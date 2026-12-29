import { Ionicons } from '@expo/vector-icons'
import { Image } from 'expo-image'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, View } from 'react-native'
import { useTitleDetails, useTitleSearch } from '@/api/together'
import { Button, IconButton, Muted, Row, Text } from '@/components/ui'
import { radius, space, useColors } from '@/lib/theme'
import { mediaLine, searchText, tmdbImage, type Media, type TitleMatch } from './media'

/** A poster with the shape of a film poster, or an icon when there is none. */
export function Poster({ path, width = 48 }: { path: string | null; width?: number }) {
  const c = useColors()
  const uri = tmdbImage(path, width > 100 ? 'w342' : 'w185')
  const box = { width, height: width * 1.5, borderRadius: radius.md, backgroundColor: c.surface2 }
  if (uri) return <Image source={{ uri }} style={box} contentFit="cover" accessibilityIgnoresInvertColors />
  return (
    <View style={[box, { alignItems: 'center', justifyContent: 'center' }]}>
      <Ionicons name="film-outline" size={width * 0.45} color={c.muted} />
    </View>
  )
}

/**
 * Find the film or show for an idea. The title of the form is the search.
 * With a choice, it shows the choice and a button to remove it.
 */
export function TitlePicker({ title, value, onChange }: { title: string; value: Media | null; onChange: (media: Media | null) => void }) {
  const c = useColors()
  const [q, setQ] = useState(searchText(title))
  useEffect(() => {
    const t = setTimeout(() => setQ(searchText(title)), 400)
    return () => clearTimeout(t)
  }, [title])
  const search = useTitleSearch(q, !value)
  const details = useTitleDetails()

  if (value) {
    return (
      <Row gap={space.md} style={{ padding: space.md, borderRadius: radius.md, backgroundColor: c.accentSoft }}>
        <Poster path={value.posterPath} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="bodyStrong">{value.title}</Text>
          <Muted>{mediaLine(value)}</Muted>
        </View>
        <IconButton icon="close" label="Remove the film details" onPress={() => onChange(null)} />
      </Row>
    )
  }

  // An older server has no title search.
  if (search.missing) return null
  if (search.data && !search.data.configured) return <Muted>To get posters and film details, add a TMDB key to your Tuis server.</Muted>
  if (q.length < 2) return <Muted>Type a title to find the film or show.</Muted>

  const pick = (match: TitleMatch) => details.mutate(match, { onSuccess: onChange })
  const results = search.data?.results ?? []
  return (
    <View style={{ gap: space.xs }} role="group" aria-label="Matches from TMDB">
      <Row>
        <Text variant="label" color={c.textSoft}>
          Matches from TMDB
        </Text>
        {search.isFetching || details.isPending ? <ActivityIndicator size="small" color={c.muted} /> : null}
      </Row>
      {search.isError ? (
        <Row style={{ flexWrap: 'wrap' }}>
          <Text variant="small" color={c.error} role="alert" style={{ flexShrink: 1 }}>
            {search.error?.message}
          </Text>
          <Button label="Try again" kind="ghost" onPress={() => void search.refetch()} />
        </Row>
      ) : null}
      {details.error ? (
        <Text variant="small" color={c.error} role="alert">
          {details.error.message}
        </Text>
      ) : null}
      {search.data && !results.length && !search.isFetching ? <Muted>No matches. You can still save the title.</Muted> : null}
      {results.map((m) => (
        <Pressable
          key={`${m.type}-${m.id}`}
          onPress={() => pick(m)}
          disabled={details.isPending}
          role="button"
          accessibilityLabel={`${m.title}, ${mediaLine(m)}`}
          style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.sm, borderRadius: radius.md, backgroundColor: c.surface2 }, pressed && { opacity: 0.8 }]}>
          <Poster path={m.posterPath} width={40} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="bodyStrong" numberOfLines={1}>
              {m.title}
            </Text>
            <Muted>{mediaLine(m)}</Muted>
            {m.overview ? <Muted numberOfLines={2}>{m.overview}</Muted> : null}
          </View>
        </Pressable>
      ))}
    </View>
  )
}
