import type { PickedFile } from '@/api/uploads'

/** Open the file picker of the browser. Null when the person closes it. See pickFile.native.ts. */
export function pickFile(types: string[]): Promise<PickedFile | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = types.join(',')
    input.style.display = 'none'
    const done = (file: PickedFile | null) => {
      input.remove()
      resolve(file)
    }
    input.onchange = () => {
      const file = input.files?.[0]
      done(file ? { uri: URL.createObjectURL(file), name: file.name, type: file.type, file } : null)
    }
    input.oncancel = () => done(null)
    // Safari opens the picker only for an input that is in the page.
    document.body.appendChild(input)
    input.click()
  })
}
