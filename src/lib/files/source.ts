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

function pickWithInput(multiple: boolean): Promise<File[]> {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.cbz'
  input.multiple = multiple
  return new Promise<FileList | null>(resolve => {
    input.oncancel = () => resolve(null)
    input.onchange = () => resolve(input.files)
    input.click()
  }).then(files => Array.from(files ?? []))
}

type PickerWindow = Window & {
  showOpenFilePicker?: (options: {
    multiple: boolean
    types: { description: string; accept: Record<string, string[]> }[]
  }) => Promise<FileSystemFileHandle[]>
}

export async function pickFiles(multiple: boolean): Promise<(File | FileSystemFileHandle)[]> {
  const browser = window as PickerWindow
  if (!browser.showOpenFilePicker) return pickWithInput(multiple)

  try {
    return await browser.showOpenFilePicker({
      multiple,
      types: [{ description: 'CBZ comics', accept: { 'application/zip': ['.cbz'] } }],
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return []
    throw new Error('Could not open the file picker. Try dropping a CBZ file here.', { cause: error })
  }
}

export async function selectedSource(handle: File | FileSystemFileHandle): Promise<Source> {
  if (handle instanceof File) return validate(handle)
  const file = await handle.getFile().catch(error => {
    throw new Error('Cannot read this file. Check access and try again.', { cause: error })
  })
  return { ...validate(file), handle }
}

export async function pick(): Promise<Source | null> {
  const [selected] = await pickFiles(false)
  return selected ? selectedSource(selected) : null
}
