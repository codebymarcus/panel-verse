import { PDFWorker } from 'pdfjs-dist'

// Own the port explicitly so PDF.js cannot fall back to parsing on the UI thread.
export function createPdfWorker(fail: () => void) {
  const port = new Worker('./pdf/build/pdf.worker.min.mjs', { type: 'module' })
  port.onerror = port.onmessageerror = fail
  // In PDF.js 6.5.438 a failed operator stream can still resolve render()
  // with a blank canvas. Only one page renders at a time on this port.
  let oversized = false
  port.onmessage = ({ data }) => {
    if (data?.reason?.message === 'Image exceeded maximum allowed size and was removed.') oversized = true
  }
  try {
    const worker = PDFWorker.create({ port })
    let closed = false
    return {
      worker,
      beginPage() { oversized = false },
      get oversized() { return oversized },
      close() {
        if (closed) return
        closed = true
        worker.destroy()
        port.terminate()
      },
    }
  } catch (error) {
    port.terminate()
    throw error
  }
}
