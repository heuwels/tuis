import { useState } from 'react'
import { View } from 'react-native'
import { space, useColors } from '@/lib/theme'
import { Chip, Field, Muted, Row, Text } from '../ui'
import { FILTER_FROM, filterOptions, type Option } from './options'

/** Choose one item or none, with chips. A long list gets a filter field. */
export function OptionPicker({
  label,
  options,
  value,
  onChange,
  noneLabel = 'None',
  filterLabel,
}: {
  label: string
  options: Option[]
  value: number | null
  onChange: (value: number | null) => void
  noneLabel?: string
  filterLabel: string
}) {
  const c = useColors()
  const [text, setText] = useState('')
  const long = options.length > FILTER_FROM
  const { shown, hidden } = filterOptions(options, long ? text : '', value, long ? FILTER_FROM : options.length)

  return (
    <View style={{ gap: space.sm }}>
      <Text variant="label" color={c.textSoft}>
        {label}
      </Text>
      {long && <Field placeholder={filterLabel} value={text} onChangeText={setText} accessibilityLabel={filterLabel} autoCapitalize="none" />}
      <Row style={{ flexWrap: 'wrap' }}>
        <Chip label={noneLabel} selected={value === null} onPress={() => onChange(null)} />
        {shown.map((o) => (
          <Chip key={o.id} label={o.hint ? `${o.label} (${o.hint})` : o.label} selected={value === o.id} onPress={() => onChange(o.id)} />
        ))}
      </Row>
      {hidden > 0 && <Muted>{`${hidden} more. Type to find them.`}</Muted>}
    </View>
  )
}
