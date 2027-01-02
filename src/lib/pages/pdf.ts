import { AnnotationMode, getDocument, type PDFDocumentLoadingTask, type PDFPageProxy, type RenderTask } from 'pdfjs-dist'
import { createPdfWorker } from './pdf.worker'
import type { PageSource } from './source'

const pixels = 24_000_000
const maxSide = 8192
const asset = (folder: string) => new URL('pdf/' + folder + '/', document.baseURI).href

function viewportFor(page: PDFPageProxy) {
  const { width, height } = page.getViewport({ scale: 1 })
  const scale = Math.min(2, maxSide / Math.max(width, height), Math.sqrt(pixels / (width * height)))
  const viewport = page.getViewport({ scale })
  const w = Math.floor(viewport.width)
  const h = Math.floor(viewport.height)
  if (!(w > 0 && h > 0 && w <= maxSide && h <= maxSide && w * h <= pixels)) {
    throw new Error('This PDF page has unsupported dimensions.')
  }
  return viewport
}

export async function openPdf(file: File, signal?: AbortSignal): Promise<PageSource> {
  signal?.throwIfAborted()
  if (!file.size) throw new Error('This PDF is empty. Choose another file.')
  if (file.size > 256 * 1024 ** 2) throw new Error('Choose a PDF within the 256 MiB limit.')

  const lifetime = new AbortController()
  const stopped = lifetime.signal
  let loading: PDFDocumentLoadingTask | undefined
  let active: RenderTask | undefined
  const decoder = createPdfWorker(() => stop(new Error('The PDF worker failed. Try reopening the file.')))

  function close() { stop(new Error('PDF closed')) }
  function stop(reason: Error) {
    if (stopped.aborted) return
    lifetime.abort(reason)
    signal?.removeEventListener('abort', close)
    active?.cancel()
    if (!loading) return decoder.close()
    // Let PDF.js clear its document fonts and caches before terminating the port.
    // A stuck worker must not keep the session alive indefinitely.
    const timeout = setTimeout(decoder.close, 500)
    const finish = () => {
      clearTimeout(timeout)
      decoder.close()
    }
    void loading.destroy().then(finish, finish)
  }

  // A terminated worker may never resolve its outstanding RPCs.
  async function wait<T>(work: Promise<T>): Promise<T> {
    stopped.throwIfAborted()
    let rejectWait!: () => void
    const cancelled = new Promise<never>((_, reject) => {
      rejectWait = () => reject(stopped.reason)
      stopped.addEventListener('abort', rejectWait, { once: true })
    })
    try { return await Promise.race([work, cancelled]) }
    finally { stopped.removeEventListener('abort', rejectWait) }
  }

  signal?.addEventListener('abort', close, { once: true })
  try {
    const data = await wait(file.arrayBuffer())
    stopped.throwIfAborted()
    loading = getDocument({
      data, worker: decoder.worker,
      cMapUrl: asset('cmaps'), cMapPacked: true, standardFontDataUrl: asset('standard_fonts'),
      wasmUrl: asset('wasm'), iccUrl: asset('iccs'), useWorkerFetch: true,
      useSystemFonts: false, enableXfa: false, useWasm: true, stopAtErrors: true,
      maxImageSize: pixels, canvasMaxAreaInBytes: pixels * 4,
    })
    const doc = await wait(loading.promise)
    stopped.throwIfAborted()
    if (!doc.numPages) throw new Error('No PDF pages')

    const oversizePages = new Set<number>()
    const tooLarge = 'This PDF page contains an image over 24 million pixels. Choose a smaller copy.'
    async function render(index: number) {
      stopped.throwIfAborted()
      if (oversizePages.has(index)) throw new Error(tooLarge)
      decoder.beginPage()
      const page = await wait(doc.getPage(index + 1))
      const canvas = document.createElement('canvas')
      try {
        stopped.throwIfAborted()
        const viewport = viewportFor(page)
        canvas.width = Math.floor(viewport.width)
        canvas.height = Math.floor(viewport.height)
        active = page.render({ canvas, viewport, annotationMode: AnnotationMode.DISABLE })
        try {
          await wait(active.promise)
        } catch (error) {
          stopped.throwIfAborted()
          if (decoder.oversized || (error instanceof Error && /image exceeded maximum/i.test(error.message))) {
            oversizePages.add(index)
            throw new Error(tooLarge, { cause: error })
          }
          throw new Error('Cannot render this PDF page. Try an undamaged copy.', { cause: error })
        }
        if (decoder.oversized) {
          oversizePages.add(index)
          throw new Error(tooLarge)
        }
        active = undefined
        stopped.throwIfAborted()
        return await wait(new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Cannot encode this PDF page.')), 'image/png')
        }))
      } finally {
        active = undefined
        canvas.width = canvas.height = 0
        page.cleanup()
      }
    }

    let queue = Promise.resolve()
    return {
      count: doc.numPages,
      close,
      async page(index) {
        stopped.throwIfAborted()
        if (!Number.isInteger(index) || index < 0 || index >= doc.numPages) throw new RangeError('Page outside PDF')
        const next = queue.then(() => render(index))
        queue = next.then(() => {}, () => {})
        return next
      },
    }
  } catch (error) {
    stopped.throwIfAborted()
    close()
    if (error instanceof Error && error.name === 'PasswordException') {
      throw new Error('This PDF requires a password. Choose an unlocked copy.', { cause: error })
    }
    throw new Error('This PDF is empty, damaged or incomplete. Choose another copy.', { cause: error })
  }
}
