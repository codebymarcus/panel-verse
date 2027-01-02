import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { openPdf } from './pdf'

const mocks = vi.hoisted(() => ({
  getDocument: vi.fn(), terminate: vi.fn(), destroy: vi.fn(), release: vi.fn(),
  render: vi.fn(), cleanup: vi.fn(), getPage: vi.fn(), cancel: vi.fn(),
}))
vi.mock('pdfjs-dist', () => ({
  AnnotationMode: { DISABLE: 0 },
  PDFWorker: { create: () => ({ destroy: mocks.release }) },
  getDocument: mocks.getDocument,
}))

const file = new File(['%PDF'], 'test.pdf')
const open = (promise: Promise<unknown>) => mocks.getDocument.mockReturnValue({
  promise, destroy: mocks.destroy,
})

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubGlobal('Worker', class { terminate = mocks.terminate })
  vi.spyOn(file, 'arrayBuffer').mockResolvedValue(new ArrayBuffer(4))
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(cb => cb(new Blob(['ok'], { type: 'image/png' })))
  mocks.destroy.mockResolvedValue(undefined)
  mocks.render.mockReturnValue({ promise: Promise.resolve(), cancel: mocks.cancel })
  mocks.getPage.mockResolvedValue({
    getViewport: ({ scale }: { scale: number }) => ({ width: 12000 * scale, height: 8000 * scale }),
    render: mocks.render, cleanup: mocks.cleanup,
  })
  open(Promise.resolve({ numPages: 4, getPage: mocks.getPage }))
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

test('indexes once, translates only requested pages and releases bounded canvases', async () => {
  const pdf = await openPdf(file)
  expect(pdf.count).toBe(4)
  await expect(pdf.page(4)).rejects.toThrow()
  expect(mocks.getPage).not.toHaveBeenCalled()
  const pages = await Promise.all([pdf.page(0), pdf.page(3)])
  expect(pages.map(page => page.type)).toEqual(['image/png', 'image/png'])
  expect(mocks.getPage.mock.calls).toEqual([[1], [4]])
  for (const [{ canvas, viewport, annotationMode }] of mocks.render.mock.calls) {
    expect(viewport).toEqual({ width: 6000, height: 4000 })
    expect(annotationMode).toBe(0)
    expect(canvas.width).toBe(0)
  }
  expect(mocks.cleanup).toHaveBeenCalledTimes(2)
  pdf.close()
  pdf.close()
  await expect(pdf.page(1)).rejects.toThrow()
  expect(mocks.terminate).toHaveBeenCalledOnce()
  expect(mocks.release).toHaveBeenCalledOnce()
  expect(mocks.destroy).toHaveBeenCalledOnce()
})

test.each(['PasswordException', 'InvalidPDFException'])('closes on %s', async name => {
  open(Promise.reject(Object.assign(new Error(), { name })))
  await expect(openPdf(file)).rejects.toThrow(name === 'PasswordException' ? /password/i : /damaged/i)
  expect(mocks.terminate).toHaveBeenCalledOnce()
})

test('rejects excessive input and pre-aborted reads without starting the decoder', async () => {
  await expect(openPdf({ size: 256 * 1024 ** 2 + 1 } as File)).rejects.toThrow(/256 MiB/)
  const signal = AbortSignal.abort()
  await expect(openPdf(file, signal)).rejects.toBe(signal.reason)
  expect(mocks.getDocument).not.toHaveBeenCalled()
})

test('rejects an empty file before starting a worker', async () => {
  await expect(openPdf(new File([], 'empty.pdf'))).rejects.toThrow(/empty/i)
  expect(mocks.getDocument).not.toHaveBeenCalled()
})

test.each(['open', 'render'])('abort during %s rejects promptly even when the decoder stalls', async phase => {
  const controller = new AbortController()
  const stalled = new Promise(() => {})
  if (phase === 'open') open(stalled)
  else mocks.render.mockReturnValue({ promise: stalled, cancel: mocks.cancel })
  const opening = openPdf(file, controller.signal)
  const pending = phase === 'open' ? opening : (await opening).page(0)
  await vi.waitFor(() => expect(phase === 'open' ? mocks.getDocument : mocks.render).toHaveBeenCalled())
  controller.abort()
  await expect(pending).rejects.toThrow()
  if (phase === 'render') expect(mocks.cancel).toHaveBeenCalledOnce()
  expect(mocks.terminate).toHaveBeenCalledOnce()
})
