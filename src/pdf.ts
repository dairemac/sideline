import { PageSizes, PDFDocument, rgb, StandardFonts } from 'pdf-lib'
import type { PDFFont } from 'pdf-lib'
import type { SheetData } from './sheet.ts'

const [width, height] = PageSizes.A4
const margin = 36
const lineWidth = width - 2 * margin
const green = rgb(.01, .39, .28)
const ink = rgb(.06, .19, .16)
const pale = rgb(.91, .96, .93)

function wrap(text: string, measure: (value: string) => number) {
  const lines: string[] = []
  let line = ''
  for (const char of text) {
    if (measure(line + char) > lineWidth - 16) {
      const cut = line.lastIndexOf(' ')
      lines.push(cut < 0 ? line : line.slice(0, cut))
      line = cut < 0 ? '' : line.slice(cut + 1)
    }
    line += char
  }
  return [...lines, line]
}

export async function teamSheetPdf(sheet: SheetData) {
  const doc = await PDFDocument.create()
  doc.setTitle('Sideline team sheet')
  doc.setCreator('Sideline')
  const normal = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const supported = new Set(normal.getCharacterSet())
  let y = 0
  function newPage() {
    const page = doc.addPage(PageSizes.A4)
    y = height - margin
    page.drawRectangle({ x: margin, y: y - 2, width: lineWidth, height: 3, color: green })
    page.drawText('SIDELINE    /    TEAM SHEET', { x: margin, y: y - 19, font: bold, size: 10, color: green })
    y -= 43
    return page
  }
  let page = newPage()
  function heading(label: string) {
    page.drawRectangle({ x: margin, y: y - 5, width: lineWidth, height: 20, color: pale })
    page.drawText(label, { x: margin + 8, y: y + 1, size: 10, font: bold, color: green })
    y -= 21
  }
  async function write(text: string, font: PDFFont, size: number, section?: string) {
    const value = text.normalize('NFC').replace(/\s+/g, ' ').replaceAll('→', '->')
    const plain = [...value].every(c => supported.has(c.codePointAt(0)!))
    // Keep text selectable where possible. Use device fonts for names outside PDF's built-in alphabet.
    const ctx = plain ? null : document.createElement('canvas').getContext('2d')
    if (!plain && !ctx) throw new Error('This browser cannot render the characters in this sheet.')
    if (ctx) {
      ctx.canvas.width = Math.ceil(lineWidth * 3)
      ctx.canvas.height = Math.ceil((size + 6) * 3)
      ctx.font = `${font === bold ? 750 : 500} ${size * 3}px "Manrope Variable", sans-serif`
      ctx.fillStyle = '#0f3029'
    }
    const lines = wrap(value, s => ctx ? ctx.measureText(s).width / 3 : font.widthOfTextAtSize(s, size))
    if (y - (lines.length - 1) * (size + 6) < margin + 12) {
      page = newPage()
      if (section) heading(`${section}  /  CONTINUED`)
    }
    for (const line of lines) {
      if (ctx) {
        ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
        ctx.fillText(line, 0, (size + 1) * 3)
        const image = await doc.embedPng(ctx.canvas.toDataURL())
        page.drawImage(image, { x: margin + 8, y: y - 5, width: lineWidth, height: size + 6 })
      } else page.drawText(line, { x: margin + 8, y, size, font, color: ink })
      y -= size + 6
    }
  }
  await write(sheet.title, bold, 19)
  for (const detail of sheet.details) await write(detail, normal, 10)
  for (const { heading: label, rows } of sheet.sections) {
    y -= 11
    if (y < margin + 65) page = newPage()
    heading(label)
    for (const row of rows) await write(row, normal, 11, label)
  }
  const pages = doc.getPages()
  pages.forEach((page, i) => page.drawText(`${i + 1} / ${pages.length}`, {
    x: width - margin - 26, y: 24, font: normal, size: 9, color: green,
  }))
  return new File([Uint8Array.from(await doc.save())], 'team-sheet.pdf', { type: 'application/pdf' })
}
