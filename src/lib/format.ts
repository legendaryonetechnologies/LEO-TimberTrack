import { format, parseISO, isValid } from 'date-fns'

export function formatINR(amount: number, decimals = 0): string {
  const safe = Number.isFinite(amount) ? amount : 0
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safe)
}

export function formatNumber(val: number, decimals = 2): string {
  const safe = Number.isFinite(val) ? val : 0
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safe)
}

export function formatDate(dateStr?: string): string {
  if (!dateStr) return '—'
  const d = parseISO(dateStr)
  if (!isValid(d)) return dateStr
  return format(d, 'dd MMM yyyy')
}

export function formatDateTime(dateStr?: string): string {
  if (!dateStr) return '—'
  const d = parseISO(dateStr)
  if (!isValid(d)) return dateStr
  return format(d, 'dd MMM yyyy, HH:mm')
}

export function todayISO(): string {
  return format(new Date(), 'yyyy-MM-dd')
}

export function nowISO(): string {
  return new Date().toISOString()
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase()
  const ts = Date.now().toString(36).slice(-4).toUpperCase()
  return `${prefix}-${ts}${rand}`
}

export function statusLabel(status: string): string {
  return status
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

export function isOverdue(dueDate: string, status: string): boolean {
  if (['dispatched', 'invoiced', 'closed', 'cancelled'].includes(status)) {
    return false
  }
  const today = todayISO()
  return Boolean(dueDate && dueDate < today)
}
