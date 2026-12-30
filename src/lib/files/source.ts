export type Source = {
  file: File
  handle?: FileSystemFileHandle
}

export function fileMetadata({ name, size, lastModified }: File) {
  return { name, size, lastModified }
}

function validate(file: File | undefined): Source {
  if (!file || !/\.cbz$/i.test(file.name)) {
    throw new Error('Choose one CBZ file (.cbz).')
  }
  return { file }
}

export function fromDrop(files: FileList): Source {
  return validate(files.length === 1 ? files[0] : undefined)
}

function pickWithInput(): Promise<Source | null> {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.cbz'
  return new Promise<FileList | null>(resolve => {
    input.oncancel = () => resolve(null)
    input.onchange = () => resolve(input.files)
    input.click()
  }).then(files => files?.length ? fromDrop(files) : null)
}

type PickerWindow = Window & {
  showOpenFilePicker?: (options: {
    multiple: boolean
    types: { description: string; accept: Record<string, string[]> }[]
  }) => Promise<FileSystemFileHandle[]>
}

export async function pick(): Promise<Source | null> {
  const browser = window as PickerWindow
  if (!browser.showOpenFilePicker) return pickWithInput()

  let handles: FileSystemFileHandle[]
  try {
    handles = await browser.showOpenFilePicker({
      multiple: false,
      types: [{ description: 'CBZ comics', accept: { 'application/zip': ['.cbz'] } }],
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return null
    throw new Error('Could not open the file picker. Try dropping a CBZ file here.', { cause: error })
  }
  const [handle] = handles
  if (!handle) return null
  const file = await handle.getFile().catch(error => {
    throw new Error('Cannot read this file. Check access and try again.', { cause: error })
  })
  return { ...validate(file), handle }
}
