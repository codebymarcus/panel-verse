import { comicAccept, comicExtensions, comicFormats, formatOf } from '@/lib/pages/formats'
export type Source = {
  file: File
  handle?: FileSystemFileHandle
  linkedBookId?: string
  relocated?: boolean
}

type ReadHandle = FileSystemHandle & {
  queryPermission?(options: { mode: 'read' }): Promise<PermissionState>
  requestPermission?(options: { mode: 'read' }): Promise<PermissionState>
}

export async function canRead(handle: ReadHandle) {
  return !handle.queryPermission || await handle.queryPermission({ mode: 'read' }) === 'granted'
}

// Only call from a user action. Background previews must never request access.
export async function reopen(handle: FileSystemFileHandle & ReadHandle): Promise<Source> {
  try {
    let permission = await handle.queryPermission?.({ mode: 'read' })
    if (permission === 'prompt') permission = await handle.requestPermission?.({ mode: 'read' })
    if (permission === 'denied' || permission === 'prompt') throw new Error('Access denied')
    return await selectedSource(handle)
  } catch (cause) {
    throw new Error('Access is unavailable. Choose Locate to select the original comic again.', { cause })
  }
}

export function fileMetadata({ name, size, lastModified }: File) {
  return { name, size, lastModified }
}

function validate(file: File | undefined): Source {
  if (!file || !formatOf(file.name)) {
    throw new Error(`Choose one ${comicFormats} file.`)
  }
  return { file }
}

export function fromDrop(files: FileList): Source {
  return validate(files.length === 1 ? files[0] : undefined)
}

function pickWithInput(multiple: boolean): Promise<File[]> {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = comicExtensions.join(',')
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
      types: [{ description: comicFormats + ' comics', accept: comicAccept }],
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return []
    throw new Error('Could not open the file picker. Try dropping a comic here.', { cause: error })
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
