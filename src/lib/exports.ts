import * as XLSX from 'xlsx'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { formatDate } from './format'

export function exportToCSV(
  filename: string,
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][],
): void {
  const escape = (v: string | number | boolean | null | undefined): string => {
    const s = v === null || v === undefined ? '' : String(v)
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`
    }
    return s
  }
  const lines = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))]
  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
  downloadBlob(blob, filename.endsWith('.csv') ? filename : `${filename}.csv`)
}

export function exportToExcel(
  filename: string,
  sheetName: string,
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][],
): void {
  const data = [headers, ...rows.map((r) => r.map((v) => (v === null || v === undefined ? '' : v)))]
  const ws = XLSX.utils.aoa_to_sheet(data)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31))
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`)
}

export function exportToPDF(params: {
  filename: string
  title: string
  subtitle?: string
  companyName: string
  headers: string[]
  rows: (string | number)[][]
  summaryLines?: string[]
  orientation?: 'portrait' | 'landscape'
}): void {
  const {
    filename,
    title,
    subtitle,
    companyName,
    headers,
    rows,
    summaryLines = [],
    orientation = 'landscape',
  } = params

  const doc = new jsPDF({ orientation, unit: 'pt', format: 'a4' })
  // Walnut header bar
  doc.setFillColor(43, 28, 18)
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 62, 'F')

  doc.setTextColor(247, 243, 235)
  doc.setFontSize(16)
  doc.setFont('helvetica', 'bold')
  doc.text(`LEO TimberTrack — ${title}`, 36, 28)

  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  doc.text(
    `${companyName} | ${subtitle ?? 'Operational Demonstration Report'} | Exported ${formatDate(new Date().toISOString().slice(0, 10))}`,
    36,
    46,
  )

  let startY = 82
  if (summaryLines.length > 0) {
    doc.setTextColor(38, 25, 16)
    doc.setFontSize(9)
    summaryLines.forEach((line) => {
      doc.text(line, 36, startY)
      startY += 14
    })
    startY += 6
  }

  autoTable(doc, {
    startY,
    head: [headers],
    body: rows.map((r) => r.map((v) => String(v))),
    styles: {
      fontSize: 8,
      cellPadding: 5,
      textColor: [38, 25, 16],
      lineColor: [227, 218, 203],
      lineWidth: 0.5,
    },
    headStyles: {
      fillColor: [31, 78, 61],
      textColor: [255, 253, 250],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [249, 246, 240],
    },
    margin: { left: 36, right: 36, bottom: 40 },
    didDrawPage: (data) => {
      const pageCount = doc.getNumberOfPages()
      const pw = doc.internal.pageSize.getWidth()
      const ph = doc.internal.pageSize.getHeight()
      doc.setFontSize(7.5)
      doc.setTextColor(136, 116, 98)
      doc.text(
        'Powered by Legendary One | Demo data only — not for production compliance or certification.',
        36,
        ph - 18,
      )
      doc.text(`Page ${data.pageNumber} of ${pageCount}`, pw - 36, ph - 18, { align: 'right' })
    },
  })

  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`)
}

export function exportJSONFile(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  downloadBlob(blob, filename.endsWith('.json') ? filename : `${filename}.json`)
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export function parseCSVText(text: string): { headers: string[]; rows: string[][] } {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  if (lines.length === 0) return { headers: [], rows: [] }

  const parseLine = (line: string): string[] => {
    const out: string[] = []
    let cur = ''
    let inQuotes = false
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"'
          i++
        } else {
          inQuotes = !inQuotes
        }
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim())
        cur = ''
      } else {
        cur += ch
      }
    }
    out.push(cur.trim())
    return out
  }

  const headers = parseLine(lines[0])
  const rows = lines.slice(1).map(parseLine)
  return { headers, rows }
}
