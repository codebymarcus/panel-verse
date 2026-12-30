export async function reduceThumbnail(blob: Blob, signal: AbortSignal, width = 144, height = 192) {
  const image = await createImageBitmap(blob)
  try {
    if (signal.aborted) return null
    const scale = Math.min(1, width / image.width, height / image.height)
    const canvas = new OffscreenCanvas(
      Math.max(1, Math.round(image.width * scale)),
      Math.max(1, Math.round(image.height * scale)),
    )
    const context = canvas.getContext('2d')
    if (!context) return null
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas.convertToBlob({ type: 'image/webp', quality: .8 })
  } finally {
    image.close()
  }
}
