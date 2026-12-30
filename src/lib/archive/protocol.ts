export type Command =
  | { type: 'open'; file: File }
  | { type: 'page'; index: number }
  | { type: 'close' }

export type Request = Command & { id: number }
export type Reply = { id: number } & ({ value: number | Blob } | { error: string })
