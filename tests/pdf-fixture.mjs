// Runs inside Chrome. Include text, rotation, a large image and inert actions.
export function makePdf(width = 4096) {
  const { document, atob } = globalThis
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = 3072
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.fillStyle = 'blue'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  const jpeg = atob(canvas.toDataURL('image/jpeg').split(',')[1])
  canvas.width = canvas.height = 0

  // Each character represents one byte, including the embedded JPEG and xref offsets.
  const stream = (body, options = '') => '<< ' + options + ' /Length ' + body.length + ' >>\nstream\n' + body + '\nendstream'
  const page = (box, content, extra = '') => '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + box +
    '] /Resources << /Font << /F 6 0 R /Serif 17 0 R >> /XObject << /Img 10 0 R >> >> /Contents ' + content + ' 0 R ' + extra + ' >>'
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R /OpenAction 11 0 R /AcroForm << /Fields [13 0 R] >> >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R 5 0 R 15 0 R] /Count 4 >>',
    page('300 500', 7, '/Annots [12 0 R 13 0 R 14 0 R]'),
    page('200 600', 8, '/Rotate 90'),
    page('12000 8000', 9),
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    stream('BT /F 28 Tf 20 350 Td (Panel Verse) Tj ET'),
    stream('1 0 0 rg 0 0 200 600 re f'),
    stream('q 12000 0 0 8000 0 0 cm /Img Do Q'),
    stream(jpeg, '/Type /XObject /Subtype /Image /Width ' + width + ' /Height 3072 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode'),
    '<< /S /JavaScript /JS (app.alert\\(123\\)) >>',
    '<< /Type /Annot /Subtype /Link /Rect [0 0 100 20] /A << /S /URI /URI (https://example.invalid/link) >> >>',
    '<< /Type /Annot /Subtype /Widget /FT /Tx /T (input) /Rect [0 30 100 50] /A << /S /SubmitForm /F (https://example.invalid/form) >> >>',
    '<< /Type /Annot /Subtype /Link /Rect [0 60 100 80] /A << /S /GoToR /F (https://example.invalid/external.pdf) /D [0 /Fit] >> >>',
    page('400 300', 16),
    stream('0 1 0 rg 0 0 400 300 re f 0 0 0 rg BT /Serif 24 Tf 30 100 Td (Last) Tj ET'),
    '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman >>',
  ]
  let body = '%PDF-1.7\n'
  let table = 'xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n'
  objects.forEach((obj, i) => {
    table += String(body.length).padStart(10, '0') + ' 00000 n \n'
    body += (i + 1) + ' 0 obj\n' + obj + '\nendobj\n'
  })
  body += table + 'trailer\n<< /Size ' + (objects.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + body.length + '\n%%EOF'
  return body
}
