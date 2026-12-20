import { View } from 'react-native'
import { Text } from '@/components/ui'
import { boldRuns, parseMarkdown } from '@/lib/projects'
import { fonts, space, useColors } from '@/lib/theme'

function Runs({ text }: { text: string }) {
  return (
    <>
      {boldRuns(text).map((r, i) =>
        r.bold ? (
          <Text key={i} style={{ fontFamily: fonts.semibold }}>
            {r.text}
          </Text>
        ) : (
          r.text
        ),
      )}
    </>
  )
}

/** The small part of Markdown that a plan uses: headings, paragraphs, lists and **bold**. */
export function Markdown({ source, muted }: { source: string | null | undefined; muted?: boolean }) {
  const c = useColors()
  const color = muted ? c.textSoft : c.text
  return (
    <View style={{ gap: space.sm }}>
      {parseMarkdown(source).map((block, i) => {
        if (block.type === 'heading') {
          return (
            <Text key={i} variant="bodyStrong" color={color} accessibilityRole="header">
              {block.text}
            </Text>
          )
        }
        if (block.type === 'paragraph') {
          return (
            <Text key={i} color={color}>
              <Runs text={block.text} />
            </Text>
          )
        }
        return (
          <View key={i} style={{ gap: 4 }}>
            {block.items.map((item, j) => (
              <View key={j} style={{ flexDirection: 'row', gap: space.sm }}>
                <Text color={c.muted} style={{ width: block.ordered ? 22 : 12 }}>
                  {block.ordered ? `${j + 1}.` : '•'}
                </Text>
                <Text color={color} style={{ flex: 1 }}>
                  <Runs text={item} />
                </Text>
              </View>
            ))}
          </View>
        )
      })}
    </View>
  )
}
