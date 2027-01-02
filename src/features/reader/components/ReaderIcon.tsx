const paths = {
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  advance: 'M4 5v14l11-7zM19 5v14',
  back: 'M20 12H4m7-7-7 7 7 7',
  open: 'M3 18V5h7l2 3h8v3M3 19l3-8h16l-3 8H3Z',
  fullscreen: 'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
  exit: 'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5',
  single: 'M5 3h14v18H5z',
  spread: 'M2 4h8v16H2zM14 4h8v16h-8z',
  continuous: 'M5 2v3h14V2M5 9h14v6H5zM5 22v-3h14v3',
  rtl: 'M21 6H3m5 5-5-5 5-5M21 12h-8m8 6H7',
  thumbnails: 'M3 4h7v6H3zM14 4h7v6h-7zM3 14h7v6H3zM14 14h7v6h-7z',
  bookmark: 'M5 3h14v18l-7-5-7 5z',
  left: 'm15 5-7 7 7 7',
  right: 'm9 5 7 7-7 7',
}

export function ReaderIcon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>
}
