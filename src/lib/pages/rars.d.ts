// Only the internal bindings used from the pinned browser build.
declare module 'rars-decoder' {
  export default function init(options?: { module_or_path: BufferSource }): Promise<unknown>
  interface Member {
    name: string
    size: number
    isDirectory: boolean
    isLink: boolean
    isEncrypted: boolean
    isSplitBefore: boolean
    isSplitAfter: boolean
    free(): void
  }
  type Limits = Record<string, number | boolean>
  export class RarFile {
    constructor(input: Uint8Array, password: undefined, limits: Limits)
    needsPassword: boolean
    isVolume: boolean
    truncation(): unknown
    entries(): Member[]
    readAt(index: number, password: undefined, limits: Limits): Uint8Array<ArrayBuffer>
    free(): void
  }
}
