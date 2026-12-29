import { Ionicons } from '@expo/vector-icons'
import type { QueryKey } from '@tanstack/react-query'
import * as WebBrowser from 'expo-web-browser'
import { useState } from 'react'
import { Platform, Pressable, View } from 'react-native'
import { FILE_KINDS, useFiles, type FileInfo, type FileKind } from '@/api/files'
import { UPLOAD_TYPES, type PickedFile } from '@/api/uploads'
import { confirm } from '@/components/chores/ChoreSheets'
import { Button, Card, Chip, Divider, IconButton, Muted, Row, SectionHeader, Sheet, Text } from '@/components/ui'
import { haptics } from '@/lib/haptics'
import { canTakePhoto, choosePhoto, takePhoto } from '@/lib/photos'
import { pickFile } from '@/lib/pickFile'
import { space, useColors } from '@/lib/theme'
import { KIND_ICONS, KIND_LABELS, sizeText } from './logic'

const TYPES = [...new Set(Object.values(UPLOAD_TYPES))]

/** The documents of a record: open, add and delete. */
export function FileSection({ files, record, refresh }: { files: FileInfo[]; record: string; refresh: QueryKey }) {
  const c = useColors()
  const { add, remove, link } = useFiles(record, refresh)
  const [adding, setAdding] = useState(false)
  const [kind, setKind] = useState<FileKind>('manual')
  const [problem, setProblem] = useState<string | null>(null)

  const open = async (file: FileInfo) => {
    // A browser blocks a window that opens after a wait, so open it first.
    const tab = Platform.OS === 'web' ? window.open('', '_blank') : null
    try {
      const url = await link.mutateAsync(file.id)
      if (Platform.OS !== 'web') await WebBrowser.openBrowserAsync(url)
      else if (tab) tab.location.href = url
      else window.location.assign(url)
    } catch {
      // The screen shows the error of the link.
      tab?.close()
    }
  }

  const del = async (file: FileInfo) => {
    if (await confirm(`Delete “${file.name}”?`, 'You cannot undo this.', 'Delete')) remove.mutate(file.id)
  }

  const start = () => {
    setProblem(null)
    add.reset()
    setAdding(true)
  }

  const choose = (pick: () => Promise<PickedFile | null>) => async () => {
    setProblem(null)
    try {
      const file = await pick()
      if (!file) return
      add.mutate(
        { file, kind },
        {
          onSuccess: () => {
            haptics.success()
            setAdding(false)
          },
        },
      )
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Tuis can’t open this file.')
    }
  }

  const listError = remove.error?.message ?? link.error?.message
  const addError = problem ?? add.error?.message
  return (
    <View style={{ gap: space.sm }}>
      <SectionHeader title="Documents" count={files.length} action={<Button label="Add a document" kind="ghost" icon="add" onPress={start} testID="add-file" />} />
      {files.length === 0 ? (
        <Muted>No documents yet. Add the manual, the warranty or the receipt.</Muted>
      ) : (
        <Card style={{ padding: 0, gap: 0 }}>
          {files.map((f, i) => (
            <View key={f.id}>
              {i > 0 && <Divider />}
              <Row style={{ paddingRight: space.xs }}>
                <Pressable
                  onPress={() => void open(f)}
                  role="link"
                  accessibilityLabel={`Open ${f.name}`}
                  style={({ pressed }) => [{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, minHeight: 56 }, pressed && { opacity: 0.7 }]}>
                  <Ionicons name={KIND_ICONS[f.kind] ?? KIND_ICONS.other} size={20} color={c.accent} />
                  <View style={{ flex: 1 }}>
                    <Text variant="bodyStrong" numberOfLines={1}>
                      {f.name}
                    </Text>
                    <Muted>{`${KIND_LABELS[f.kind] ?? KIND_LABELS.other} · ${sizeText(f.size)}`}</Muted>
                  </View>
                </Pressable>
                <IconButton icon="trash-outline" label={`Delete ${f.name}`} onPress={() => void del(f)} color={c.muted} />
              </Row>
            </View>
          ))}
        </Card>
      )}
      {listError ? (
        <Muted role="alert" style={{ color: c.error }}>
          {listError}
        </Muted>
      ) : null}

      <Sheet open={adding} onClose={() => setAdding(false)} title="Add a document">
        <View style={{ gap: space.xs }} role="group" aria-label="Type of document">
          <Text variant="label" color={c.textSoft}>
            Type of document
          </Text>
          <Row style={{ flexWrap: 'wrap' }}>
            {FILE_KINDS.map((k) => (
              <Chip key={k} label={KIND_LABELS[k]} selected={kind === k} onPress={() => setKind(k)} />
            ))}
          </Row>
        </View>
        <Button label={add.isPending ? 'Uploading…' : 'Choose a file'} icon="document-outline" onPress={choose(() => pickFile(TYPES))} busy={add.isPending} testID="choose-file" />
        {canTakePhoto && !add.isPending ? (
          <>
            <Button label="Take a photo" kind="secondary" icon="camera-outline" onPress={choose(() => takePhoto())} />
            <Button label="Choose a photo" kind="secondary" icon="image-outline" onPress={choose(() => choosePhoto())} />
          </>
        ) : null}
        <Muted>PDF, JPEG, PNG, WebP or GIF.</Muted>
        {addError ? (
          <Muted role="alert" style={{ color: c.error }}>
            {addError}
          </Muted>
        ) : null}
      </Sheet>
    </View>
  )
}
