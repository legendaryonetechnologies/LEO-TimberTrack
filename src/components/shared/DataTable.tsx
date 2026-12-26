import React, { useMemo, useState } from 'react'
import {
  ChevronUp,
  ChevronDown,
  ChevronsUpDown,
  ChevronLeft,
  ChevronRight,
  Search,
  Columns3,
} from 'lucide-react'
import { cn, Input } from '../ui/primitives'

export interface ColumnDef<T> {
  key: string
  header: string
  sortable?: boolean
  sortValue?: (row: T) => string | number
  align?: 'left' | 'right' | 'center'
  className?: string
  defaultHidden?: boolean
  render: (row: T) => React.ReactNode
}

export interface DataTableProps<T extends { id: string }> {
  data: T[]
  columns: ColumnDef<T>[]
  searchPlaceholder?: string
  searchFilter?: (row: T, query: string) => boolean
  pageSize?: number
  emptyMessage?: string
  onRowClick?: (row: T) => void
  toolbarExtra?: React.ReactNode
  selectedIds?: Set<string>
  onToggleSelect?: (id: string) => void
  onToggleSelectAll?: (ids: string[]) => void
}

export function DataTable<T extends { id: string }>({
  data,
  columns,
  searchPlaceholder = 'Search records...',
  searchFilter,
  pageSize = 10,
  emptyMessage = 'No matching records found.',
  onRowClick,
  toolbarExtra,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
}: DataTableProps<T>) {
  const [query, setQuery] = useState('')
  const [sortKey, setSortKey] = useState<string | null>(null)
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [page, setPage] = useState(1)
  const [showColPicker, setShowColPicker] = useState(false)
  const [hiddenCols, setHiddenCols] = useState<Set<string>>(
    () => new Set(columns.filter((c) => c.defaultHidden).map((c) => c.key)),
  )

  const visibleColumns = useMemo(
    () => columns.filter((c) => !hiddenCols.has(c.key)),
    [columns, hiddenCols],
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q || !searchFilter) return data
    return data.filter((row) => searchFilter(row, q))
  }, [data, query, searchFilter])

  const sorted = useMemo(() => {
    if (!sortKey) return filtered
    const col = columns.find((c) => c.key === sortKey)
    if (!col || !col.sortValue) return filtered
    return [...filtered].sort((a, b) => {
      const av = col.sortValue!(a)
      const bv = col.sortValue!(b)
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortDir === 'asc' ? av - bv : bv - av
      }
      return sortDir === 'asc'
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av))
    })
  }, [filtered, sortKey, sortDir, columns])

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const paged = useMemo(
    () => sorted.slice((safePage - 1) * pageSize, safePage * pageSize),
    [sorted, safePage, pageSize],
  )

  const toggleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setSortDir('asc')
    }
    setPage(1)
  }

  const allPagedSelected =
    Boolean(selectedIds) && paged.length > 0 && paged.every((r) => selectedIds!.has(r.id))

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xs">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
        <div className="flex flex-1 flex-wrap items-center gap-2 min-w-[220px]">
          {searchFilter && (
            <div className="relative w-full max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
              <Input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setPage(1)
                }}
                placeholder={searchPlaceholder}
                className="pl-8 h-8.5 text-xs"
              />
            </div>
          )}
          {toolbarExtra}
        </div>
        <div className="relative flex items-center gap-2">
          <span className="text-xs text-[var(--text-muted)] tabular-nums">
            {sorted.length} {sorted.length === 1 ? 'record' : 'records'}
          </span>
          <button
            type="button"
            onClick={() => setShowColPicker((v) => !v)}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] px-2.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            title="Toggle visible columns"
          >
            <Columns3 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Columns</span>
          </button>
          {showColPicker && (
            <div className="absolute right-0 top-9 z-30 w-48 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-2 shadow-lg">
              {columns.map((c) => (
                <label
                  key={c.key}
                  className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-surface-alt)]"
                >
                  <input
                    type="checkbox"
                    checked={!hiddenCols.has(c.key)}
                    onChange={() => {
                      setHiddenCols((prev) => {
                        const next = new Set(prev)
                        if (next.has(c.key)) next.delete(c.key)
                        else if (visibleColumns.length > 2) next.add(c.key)
                        return next
                      })
                    }}
                    className="accent-pine-700"
                  />
                  <span className="truncate">{c.header}</span>
                </label>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              {onToggleSelect && onToggleSelectAll && (
                <th className="w-9 px-3 py-2.5">
                  <input
                    type="checkbox"
                    checked={allPagedSelected}
                    onChange={() => onToggleSelectAll(paged.map((r) => r.id))}
                    className="accent-pine-700 cursor-pointer"
                    aria-label="Select all on page"
                  />
                </th>
              )}
              {visibleColumns.map((col) => (
                <th
                  key={col.key}
                  className={cn(
                    'px-3.5 py-2.5 whitespace-nowrap',
                    col.align === 'right' && 'text-right',
                    col.align === 'center' && 'text-center',
                    col.sortable && 'cursor-pointer select-none hover:text-[var(--text-primary)]',
                    col.className,
                  )}
                  onClick={() => col.sortable && toggleSort(col.key)}
                >
                  <span
                    className={cn(
                      'inline-flex items-center gap-1',
                      col.align === 'right' && 'justify-end',
                    )}
                  >
                    {col.header}
                    {col.sortable &&
                      (sortKey === col.key ? (
                        sortDir === 'asc' ? (
                          <ChevronUp className="h-3 w-3 text-pine-700" />
                        ) : (
                          <ChevronDown className="h-3 w-3 text-pine-700" />
                        )
                      ) : (
                        <ChevronsUpDown className="h-3 w-3 opacity-40" />
                      ))}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {paged.length === 0 ? (
              <tr>
                <td
                  colSpan={visibleColumns.length + (onToggleSelect ? 1 : 0)}
                  className="px-4 py-10 text-center text-xs text-[var(--text-muted)]"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              paged.map((row) => (
                <tr
                  key={row.id}
                  onClick={() => onRowClick?.(row)}
                  className={cn(
                    'transition-colors hover:bg-[var(--bg-surface-alt)]/75',
                    onRowClick && 'cursor-pointer',
                    selectedIds?.has(row.id) && 'bg-pine-50/70 dark:bg-pine-950/30',
                  )}
                >
                  {onToggleSelect && (
                    <td
                      className="w-9 px-3 py-2.5"
                      onClick={(e) => {
                        e.stopPropagation()
                        onToggleSelect(row.id)
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={selectedIds?.has(row.id) ?? false}
                        onChange={() => {}}
                        className="accent-pine-700 cursor-pointer"
                        aria-label={`Select row ${row.id}`}
                      />
                    </td>
                  )}
                  {visibleColumns.map((col) => (
                    <td
                      key={col.key}
                      className={cn(
                        'px-3.5 py-2.5 text-[var(--text-primary)] whitespace-nowrap',
                        col.align === 'right' && 'text-right tabular-nums',
                        col.align === 'center' && 'text-center',
                        col.className,
                      )}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] px-4 py-2.5 text-xs text-[var(--text-muted)]">
          <span className="tabular-nums">
            Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, sorted.length)} of{' '}
            {sorted.length}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-alt)] disabled:opacity-40 cursor-pointer"
              aria-label="Previous page"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="px-1.5 font-medium text-[var(--text-primary)] tabular-nums">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-alt)] disabled:opacity-40 cursor-pointer"
              aria-label="Next page"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
