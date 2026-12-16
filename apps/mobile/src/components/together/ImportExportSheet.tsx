import { useState } from 'react'
import { Platform, View } from 'react-native'
import { useImportActivities, useTogetherApi } from '@/api/together'
import { Button, Divider, Field, Muted, Row, Sheet, Text } from '@/components/ui'
import { todayIso } from '@/lib/dates'
import { haptics } from '@/lib/haptics'
import { space, useColors } from '@/lib/theme'
import { activitiesToCsv, activitiesToMarkdown, exportFilename, parseImportText, type ExportFormat } from './logic'
import { deliverText } from './meta'

const FORMATS: { format: ExportFormat; title: string; body: string; mime: string }[] = [
  { format: 'json', title: 'JSON', body: 'Use this file to import the list again.', mime: 'application/json' },
  { format: 'csv', title: 'CSV', body: 'Open it in a spreadsheet.', mime: 'text/csv' },
  { format: 'markdown', title: 'Markdown', body: 'A document to read or print.', mime: 'text/markdown' },
]

/**
 * Export the list as JSON, CSV or Markdown, or import JSON. There is no file
 * picker: on the web an export downloads, on a phone the share sheet opens.
 * To import, paste the JSON text.
 */
export function ImportExportSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const c = useColors()
  const api = useTogetherApi()
  const importer = useImportActivities()
  const [busy, setBusy] = useState<ExportFormat | null>(null)
  const [exportMessage, setExportMessage] = useState<{ text: string; error?: boolean } | null>(null)
  const [text, setText] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [imported, setImported] = useState<number | null>(null)

  const doExport = async (format: ExportFormat, mime: string) => {
    setBusy(format)
    setExportMessage(null)
    try {
      let body: string
      if (format === 'json') {
        body = JSON.stringify(await api.exportJson(), null, 2)
      } else {
        // The server sends CSV and Markdown as plain text. The app makes the same text from the list.
        const list = await api.list()
        body = format === 'csv' ? activitiesToCsv(list) : activitiesToMarkdown(list)
      }
      const result = await deliverText(body, exportFilename(format, todayIso()), mime)
      if (result !== 'dismissed') setExportMessage({ text: result === 'downloaded' ? 'The file is in your downloads.' : 'The export is ready.' })
    } catch (e) {
      setExportMessage({ text: e instanceof Error ? e.message : 'The export did not work.', error: true })
    } finally {
      setBusy(null)
    }
  }

  const doImport = () => {
    setImported(null)
    const parsed = parseImportText(text)
    if ('errors' in parsed) {
      setErrors(parsed.errors)
      return
    }
    setErrors([])
    importer.mutate(parsed.body, {
      onSuccess: (res) => {
        haptics.success()
        setImported(res.imported)
        setText('')
      },
    })
  }

  const problems = importer.error ? [importer.error.message] : errors

  return (
    <Sheet open={open} onClose={onClose} title="Import or export">
      <View style={{ gap: space.sm }}>
        <Text variant="bodyStrong">Export</Text>
        <Muted>{Platform.OS === 'web' ? 'Download a copy of your list.' : 'Share a copy of your list, or save it to Files.'}</Muted>
        {FORMATS.map((f) => (
          <Row key={f.format} style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <Text>{f.title}</Text>
              <Muted>{f.body}</Muted>
            </View>
            <Button label={Platform.OS === 'web' ? 'Download' : 'Share'} kind="secondary" icon={Platform.OS === 'web' ? 'download-outline' : 'share-outline'} onPress={() => void doExport(f.format, f.mime)} busy={busy === f.format} disabled={!!busy && busy !== f.format} testID={`export-${f.format}`} />
          </Row>
        ))}
        {exportMessage ? (
          <Text variant="small" color={exportMessage.error ? c.error : c.done} role={exportMessage.error ? 'alert' : 'status'}>
            {exportMessage.text}
          </Text>
        ) : null}
      </View>

      <Divider />

      <View style={{ gap: space.sm }}>
        <Text variant="bodyStrong">Import</Text>
        <Muted>Paste the text of a JSON export. Each item needs a title and a category. The import adds the items to your list.</Muted>
        <Field
          label="JSON text"
          value={text}
          onChangeText={(t) => {
            setText(t)
            setErrors([])
            setImported(null)
          }}
          placeholder='{ "activities": [ { "title": "Picnic", "category": "activity" } ] }'
          multiline
          autoCapitalize="none"
          autoCorrect={false}
          style={{ minHeight: 140, fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }), fontSize: 13 }}
          testID="import-text"
        />
        {problems.length ? (
          <View role="alert" style={{ gap: 2 }}>
            {problems.map((p, i) => (
              <Text key={i} variant="small" color={c.error}>
                {p}
              </Text>
            ))}
          </View>
        ) : null}
        {imported !== null ? (
          <Text variant="small" color={c.done} role="status">
            {imported === 1 ? 'Imported 1 item.' : `Imported ${imported} items.`}
          </Text>
        ) : null}
        <Button label="Import" icon="cloud-upload-outline" onPress={doImport} busy={importer.isPending} disabled={!text.trim()} testID="import-activities" />
      </View>
    </Sheet>
  )
}
