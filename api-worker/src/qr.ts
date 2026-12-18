import qrcode from 'qrcode-generator'

/** SVG QR code for a link (error correction M, like the Django version). */
export function qrSvg(link: string): string {
  const q = qrcode(0, 'M')
  q.addData(link)
  q.make()
  return q.createSvgTag({ cellSize: 8, margin: 16, scalable: true }).replace(/fill="black"/g, 'fill="#111111"')
}
