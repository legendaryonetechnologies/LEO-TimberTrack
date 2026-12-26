import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, LayoutGrid, List, Eye, Download, Archive, RotateCcw } from 'lucide-react'
import { useTimberStore } from '../../store/useTimberStore'
import { can } from '../../lib/permissions'
import { calculateBoardVolumeCft } from '../../lib/calculations'
import { exportToCSV, exportToExcel } from '../../lib/exports'
import { formatDate, formatINR, formatNumber } from '../../lib/format'
import type { BoardCatalogueRecord, BoardStatus, LengthUnit } from '../../types/domain'
import {
  Button,
  Card,
  Field,
  Input,
  Modal,
  Select,
  StatusBadge,
  Textarea,
  toast,
} from '../../components/ui/primitives'
import { DataTable, type ColumnDef } from '../../components/shared/DataTable'
import { PageHeader } from '../../components/shared/PageChrome'

export function CataloguePage() {
  const navigate = useNavigate()
  const settings = useTimberStore((s) => s.settings)
  const boards = useTimberStore((s) => s.boards)
  const intakes = useTimberStore((s) => s.intakes)
  const addBoard = useTimberStore((s) => s.addBoard)
  const archiveBoard = useTimberStore((s) => s.archiveBoard)

  const canWrite = can(settings.activeRole, 'catalogue:write')
  const canExport = can(settings.activeRole, 'reports:export')

  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table')
  const [gradeFilter, setGradeFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [showArchived, setShowArchived] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [formError, setFormError] = useState('')

  const [form, setForm] = useState({
    boardSku: '',
    materialLabel: settings.dictionaries.species[0] ?? 'Teak',
    length: 1829,
    width: 152,
    thickness: 38,
    dimensionUnit: 'mm' as LengthUnit,
    pieceCount: 10,
    grade: settings.dictionaries.grades[0] ?? 'Select A',
    sourceLogId: '',
    branchId: settings.defaultBranchId,
    location: settings.dictionaries.locations[0] ?? 'Bay A - Rack 1',
    unitPrice: 3200,
    pricingBasis: 'per_cft' as 'per_piece' | 'per_cft',
    status: 'available' as BoardStatus,
    notes: '',
  })

  const computedVolCft = useMemo(
    () =>
      calculateBoardVolumeCft({
        length: form.length,
        width: form.width,
        thickness: form.thickness,
        dimensionUnit: form.dimensionUnit,
        pieceCount: form.pieceCount,
      }),
    [form],
  )

  const filteredBoards = useMemo(
    () =>
      boards.filter((b) => {
        if (showArchived ? !b.archived : b.archived) return false
        if (gradeFilter !== 'all' && b.grade !== gradeFilter) return false
        if (statusFilter !== 'all' && b.status !== statusFilter) return false
        return true
      }),
    [boards, showArchived, gradeFilter, statusFilter],
  )

  const getLogLabel = (id?: string) => (id ? intakes.find((i) => i.id === id)?.logId ?? '—' : '—')

  const columns: ColumnDef<BoardCatalogueRecord>[] = [
    {
      key: 'boardSku',
      header: 'Board SKU',
      sortable: true,
      sortValue: (b) => b.boardSku,
      render: (b) => <span className="font-mono font-semibold text-walnut-800 dark:text-walnut-200">{b.boardSku}</span>,
    },
    {
      key: 'material',
      header: 'Material',
      sortable: true,
      sortValue: (b) => b.materialLabel,
      render: (b) => <span className="font-medium">{b.materialLabel}</span>,
    },
    {
      key: 'dims',
      header: 'L × W × T',
      render: (b) => (
        <span className="font-mono text-[11px] tabular-nums">
          {b.length} × {b.width} × {b.thickness} {b.dimensionUnit}
        </span>
      ),
    },
    {
      key: 'pieces',
      header: 'Pieces',
      sortable: true,
      align: 'right',
      sortValue: (b) => b.pieceCount,
      render: (b) => <span className="tabular-nums font-medium">{b.pieceCount}</span>,
    },
    {
      key: 'vol',
      header: 'Vol (cft)',
      sortable: true,
      align: 'right',
      sortValue: (b) => b.volumeCft,
      render: (b) => <span className="tabular-nums">{formatNumber(b.volumeCft, 3)}</span>,
    },
    {
      key: 'grade',
      header: 'Grade',
      sortable: true,
      sortValue: (b) => b.grade,
      render: (b) => <span>{b.grade}</span>,
    },
    {
      key: 'sourceLog',
      header: 'Source Log',
      defaultHidden: true,
      render: (b) => <span className="font-mono text-[11px]">{getLogLabel(b.sourceLogId)}</span>,
    },
    {
      key: 'price',
      header: 'Price',
      align: 'right',
      sortable: true,
      sortValue: (b) => b.unitPrice,
      render: (b) => (
        <span className="tabular-nums">
          {formatINR(b.unitPrice)} <span className="text-[10px] text-[var(--text-muted)]">/{b.pricingBasis === 'per_cft' ? 'cft' : 'pc'}</span>
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      sortValue: (b) => b.status,
      render: (b) => <StatusBadge status={b.status} />,
    },
    {
      key: 'updated',
      header: 'Updated',
      sortable: true,
      sortValue: (b) => b.updatedAt,
      defaultHidden: true,
      render: (b) => <span className="text-[var(--text-muted)]">{formatDate(b.updatedAt)}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (b) => (
        <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <Button variant="ghost" size="sm" onClick={() => navigate(`/catalogue/${b.id}`)}>
            <Eye className="h-3.5 w-3.5" />
          </Button>
          {canWrite && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                archiveBoard(b.id, !b.archived)
                toast(b.archived ? `Restored ${b.boardSku}` : `Archived ${b.boardSku}`)
              }}
            >
              {b.archived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
            </Button>
          )}
        </div>
      ),
    },
  ]

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    setFormError('')
    if (!form.boardSku.trim()) return setFormError('Board SKU is required.')
    if (form.length <= 0 || form.width <= 0 || form.thickness <= 0) {
      return setFormError('All dimensions must be positive numbers.')
    }
    const res = addBoard({
      boardSku: form.boardSku.trim().toUpperCase(),
      materialLabel: form.materialLabel,
      length: Number(form.length),
      width: Number(form.width),
      thickness: Number(form.thickness),
      dimensionUnit: form.dimensionUnit,
      pieceCount: Number(form.pieceCount),
      volumeCft: computedVolCft,
      grade: form.grade,
      sourceLogId: form.sourceLogId || undefined,
      branchId: form.branchId,
      location: form.location,
      unitPrice: Number(form.unitPrice),
      pricingBasis: form.pricingBasis,
      status: form.status,
      notes: form.notes,
    })
    if (!res.ok) return setFormError(res.error ?? 'Failed to add board.')
    toast(`Added board SKU ${form.boardSku.toUpperCase()} & synced to stock.`)
    setModalOpen(false)
    setForm((f) => ({ ...f, boardSku: '', notes: '' }))
  }

  return (
    <div>
      <PageHeader
        title="Timber & Board Catalogue"
        subtitle="Dimension ledger for unique pieces and quantity groups with unit consistency."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Timber & Board Catalogue' }]}
        actions={
          <>
            <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] p-0.5">
              <button
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs cursor-pointer ${viewMode === 'table' ? 'bg-[var(--bg-surface)] shadow-xs font-medium' : 'text-[var(--text-muted)]'}`}
              >
                <List className="h-3.5 w-3.5" /> Ledger
              </button>
              <button
                onClick={() => setViewMode('grid')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs cursor-pointer ${viewMode === 'grid' ? 'bg-[var(--bg-surface)] shadow-xs font-medium' : 'text-[var(--text-muted)]'}`}
              >
                <LayoutGrid className="h-3.5 w-3.5" /> Cards
              </button>
            </div>
            {canExport && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    exportToCSV(
                      'leo-timbertrack-catalogue',
                      ['SKU', 'Material', 'Length', 'Width', 'Thickness', 'Unit', 'Pieces', 'Vol cft', 'Grade', 'Price', 'Basis', 'Status'],
                      filteredBoards.map((b) => [b.boardSku, b.materialLabel, b.length, b.width, b.thickness, b.dimensionUnit, b.pieceCount, b.volumeCft, b.grade, b.unitPrice, b.pricingBasis, b.status]),
                    )
                    toast('Catalogue CSV exported.')
                  }}
                >
                  <Download className="h-3.5 w-3.5" /> CSV
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    exportToExcel(
                      'leo-timbertrack-catalogue',
                      'Board Catalogue',
                      ['SKU', 'Material', 'Length', 'Width', 'Thickness', 'Unit', 'Pieces', 'Vol cft', 'Grade', 'Price', 'Basis', 'Status'],
                      filteredBoards.map((b) => [b.boardSku, b.materialLabel, b.length, b.width, b.thickness, b.dimensionUnit, b.pieceCount, b.volumeCft, b.grade, b.unitPrice, b.pricingBasis, b.status]),
                    )
                    toast('Catalogue Excel exported.')
                  }}
                >
                  <Download className="h-3.5 w-3.5" /> Excel
                </Button>
              </>
            )}
            {canWrite && (
              <Button variant="primary" size="md" onClick={() => setModalOpen(true)}>
                <Plus className="h-4 w-4" /> Add Board SKU
              </Button>
            )}
          </>
        }
      />

      {viewMode === 'table' ? (
        <DataTable
          data={filteredBoards}
          columns={columns}
          searchPlaceholder="Search SKU, material, grade, dimension..."
          searchFilter={(b, q) =>
            b.boardSku.toLowerCase().includes(q) ||
            b.materialLabel.toLowerCase().includes(q) ||
            b.grade.toLowerCase().includes(q) ||
            `${b.length}x${b.width}x${b.thickness}`.includes(q)
          }
          onRowClick={(b) => navigate(`/catalogue/${b.id}`)}
          toolbarExtra={
            <>
              <Select value={gradeFilter} onChange={(e) => setGradeFilter(e.target.value)} className="w-36 h-8.5 text-xs">
                <option value="all">All Grades</option>
                {settings.dictionaries.grades.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </Select>
              <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-36 h-8.5 text-xs">
                <option value="all">All Statuses</option>
                <option value="available">Available</option>
                <option value="reserved">Reserved</option>
                <option value="held">Held</option>
                <option value="reworked">Reworked</option>
                <option value="rejected">Rejected</option>
                <option value="delivered">Delivered</option>
              </Select>
              <label className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] cursor-pointer ml-1">
                <input
                  type="checkbox"
                  checked={showArchived}
                  onChange={(e) => setShowArchived(e.target.checked)}
                  className="accent-pine-700"
                />
                Archived
              </label>
            </>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredBoards.map((b) => (
            <Card
              key={b.id}
              onClick={() => navigate(`/catalogue/${b.id}`)}
              className="p-4 cursor-pointer hover:border-pine-600 transition-colors flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-sm font-semibold text-walnut-800 dark:text-walnut-200">
                    {b.boardSku}
                  </span>
                  <StatusBadge status={b.status} />
                </div>
                <div className="mt-1 text-xs font-medium text-[var(--text-primary)]">
                  {b.materialLabel} · {b.grade}
                </div>
                <div className="mt-3 rounded-lg bg-[var(--bg-surface-alt)] px-3 py-2 font-mono text-xs tabular-nums">
                  {b.length} × {b.width} × {b.thickness} {b.dimensionUnit}
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-[var(--border-subtle)] pt-2.5 text-xs">
                <span className="text-[var(--text-muted)] tabular-nums">
                  {b.pieceCount} pcs · {formatNumber(b.volumeCft, 2)} cft
                </span>
                <span className="font-semibold text-pine-700 dark:text-pine-300 tabular-nums">
                  {formatINR(b.unitPrice)}/{b.pricingBasis === 'per_cft' ? 'cft' : 'pc'}
                </span>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add Board Catalogue SKU"
        subtitle="Creates a catalogue record and linked Stock & Allocation entry automatically."
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleSave}>Save Board SKU</Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{formError}</div>
          )}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Field label="Board SKU" required>
              <Input value={form.boardSku} onChange={(e) => setForm({ ...form, boardSku: e.target.value })} placeholder="TK-PLK-7X5X15" />
            </Field>
            <Field label="Material Label" required>
              <Select value={form.materialLabel} onChange={(e) => setForm({ ...form, materialLabel: e.target.value })}>
                {settings.dictionaries.species.map((sp) => (
                  <option key={sp} value={sp}>{sp}</option>
                ))}
              </Select>
            </Field>
            <Field label="Grade" required>
              <Select value={form.grade} onChange={(e) => setForm({ ...form, grade: e.target.value })}>
                {settings.dictionaries.grades.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </Select>
            </Field>
            <Field label="Source Log (Optional)">
              <Select value={form.sourceLogId} onChange={(e) => setForm({ ...form, sourceLogId: e.target.value })}>
                <option value="">None / External</option>
                {intakes.map((i) => (
                  <option key={i.id} value={i.id}>{i.logId} ({i.speciesLabel})</option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field label="Length" required>
              <Input type="number" min="0" value={form.length} onChange={(e) => setForm({ ...form, length: Number(e.target.value) })} />
            </Field>
            <Field label="Width" required>
              <Input type="number" min="0" value={form.width} onChange={(e) => setForm({ ...form, width: Number(e.target.value) })} />
            </Field>
            <Field label="Thickness" required>
              <Input type="number" min="0" value={form.thickness} onChange={(e) => setForm({ ...form, thickness: Number(e.target.value) })} />
            </Field>
            <Field label="Unit">
              <Select value={form.dimensionUnit} onChange={(e) => setForm({ ...form, dimensionUnit: e.target.value as LengthUnit })}>
                <option value="mm">mm</option>
                <option value="cm">cm</option>
                <option value="in">in</option>
                <option value="ft">ft</option>
                <option value="m">m</option>
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Piece Count" required>
              <Input type="number" min="0" value={form.pieceCount} onChange={(e) => setForm({ ...form, pieceCount: Number(e.target.value) })} />
            </Field>
            <Field label="Unit Price (INR)" required>
              <Input type="number" min="0" value={form.unitPrice} onChange={(e) => setForm({ ...form, unitPrice: Number(e.target.value) })} />
            </Field>
            <Field label="Pricing Basis">
              <Select value={form.pricingBasis} onChange={(e) => setForm({ ...form, pricingBasis: e.target.value as 'per_piece' | 'per_cft' })}>
                <option value="per_cft">Per cft</option>
                <option value="per_piece">Per piece</option>
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Location">
              <Select value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })}>
                {settings.dictionaries.locations.map((loc) => (
                  <option key={loc} value={loc}>{loc}</option>
                ))}
              </Select>
            </Field>
            <Field label="Initial Status">
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as BoardStatus })}>
                <option value="available">Available</option>
                <option value="held">Held</option>
                <option value="reworked">Reworked</option>
                <option value="rejected">Rejected</option>
              </Select>
            </Field>
          </div>
          <div className="rounded-lg bg-pine-50 px-3 py-2 text-xs text-pine-900 dark:bg-pine-950/50 dark:text-pine-100">
            Calculated Total Volume: <strong className="tabular-nums">{formatNumber(computedVolCft, 3)} cft</strong>
          </div>
          <Field label="Notes">
            <Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
        </form>
      </Modal>
    </div>
  )
}
