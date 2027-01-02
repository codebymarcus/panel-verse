import { GoogleDriveProvider, type DriveAction } from '@/lib/providers/google-drive'

export type { DriveAction }
export const drive = /* @__PURE__ */ new GoogleDriveProvider()
