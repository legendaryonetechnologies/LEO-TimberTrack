import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Plus,
  Download,
  Upload,
  Eye,
  Archive,
  RotateCcw,
  CheckCircle2,
  XCircle,
  PauseCircle,
  FileSpreadsheet,
} from 'lucide-react'
import { useTimberStore } from '../../store/useTimberStore'
import { can } from '../../lib/permissions'
import { calculateLogVolume } from '../../lib/calculations'
import { exportToCSV, exportToExcel, exportToPDF, parseCSVText } from '../../lib/exports'
import { formatDate, formatINR, formatNumber, todayISO } from '../../lib/format'
import type {
  LengthUnit,
  LogCondition,
  LogIntakeRecord,
  VolumeFormula,
  VolumeUnit,
} from '../../types/domain'
import {
  Button,
  Card,
  Field,
  Input,
  Modal,
  Select,
  StatusBadge,
  Tabs,
  Textarea,
  toast,
} from '../../components/ui/primitives'
import { DataTable, type ColumnDef } from '../../components/shared/DataTable'
import { PageHeader } from '../../components/shared/PageChrome'

export function IntakePage() {
  const navigate = useNavigate()
  const settings = useTimberStore((s) => s.settings)
  const intakes = useTimberStore((s) => s.intakes)
  const suppliers = useTimberStore((s) => s.suppliers)
  const purchaseLots = useTimberStore((s) => s.purchaseLots)
  const addIntake = useTimberStore((s) => s.addIntake)
  const addSupplier = useTimberStore((s) => s.addSupplier)
  const addPurchaseLot = useTimberStore((s) => s.addPurchaseLot)
  const reviewIntake = useTimberStore((s) => s.reviewIntake)
  const archiveIntake = useTimberStore((s) => s.archiveIntake)
  const importIntakesBatch = useTimberStore((s) => s.importIntakesBatch)

  const canWrite = can(settings.activeRole, 'intake:write')
  const canApprove = can(settings.activeRole, 'intake:approve')
  const canExport = can(settings.activeRole, 'reports:export')

  const [tab, setTab] = useState<'logs' | 'suppliers' | 'archived'>('logs')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [speciesFilter, setSpeciesFilter] = useState<string>('all')
  const [modalOpen, setModalOpen] = useState(false)
  const [supplierModalOpen, setSupplierModalOpen] = useState(false)
  const [importModalOpen, setImportModalOpen] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

  // New intake form state
  const [form, setForm] = useState({
    supplierId: suppliers[0]?.id ?? '',
    lotId: purchaseLots[0]?.id ?? '',
    branchId: settings.defaultBranchId,
    speciesLabel: settings.dictionaries.species[0] ?? 'Teak',
    logId: '',
    length: 12,
    diameter: 1.5,
    girth: 4.71,
    dimensionUnit: settings.defaultLengthUnit as LengthUnit,
    volumeFormula: settings.defaultVolumeFormula as VolumeFormula,
    volumeUnit: settings.defaultVolumeUnit as VolumeUnit,
    manualVolume: 0,
    pricePerUnit: 2500,
    receiveDate: todayISO(),
    condition: 'Sound / Straight' as LogCondition,
    location: settings.dictionaries.locations[4] ?? 'Log Deck North',
    notes: '',
  })
  const [formError, setFormError] = useState('')

  // Supplier form
  const [supForm, setSupForm] = useState({
    code: '',
    alias: '',
    contactName: '',
    phone: '',
    city: 'Coimbatore',
    state: 'Tamil Nadu',
    notes: '',
  })

  // CSV Import state
  const [csvText, setCsvText] = useState(
    'logId,speciesLabel,length,diameter,dimensionUnit,volumeFormula,pricePerUnit,condition\nTK-IMP-99,Teak,12,1.6,ft,hoppus,2800,Sound / Straight',
  )
  const [csvPreview, setCsvPreview] = useState<string[][]>([])
  const [csvHeaders, setCsvHeaders] = useState<string[]>([])

  const computedVolume = useMemo(
    () =>
      calculateLogVolume({
        length: form.length,
        diameter: form.diameter,
        girth: form.volumeFormula === 'hoppus' ? form.girth : undefined,
        dimensionUnit: form.dimensionUnit,
        formula: form.volumeFormula,
        outputUnit: form.volumeUnit,
        manualValue: form.manualVolume,
        decimals: settings.roundingDecimals,
      }),
    [form, settings.roundingDecimals],
  )

  const filteredIntakes = useMemo(() => {
    return intakes.filter((i) => {
      if (tab === 'archived' ? !i.archived : i.archived) return false
      if (statusFilter !== 'all' && i.status !== statusFilter) return false
      if (speciesFilter !== 'all' && i.speciesLabel !== speciesFilter) return false
      return true
    })
  }, [intakes, tab, statusFilter, speciesFilter])

  const getSupplierName = (id: string) => suppliers.find((s) => s.id === id)?.alias ?? 'Unknown'
  const getLotNumber = (id: string) => purchaseLots.find((l) => l.id === id)?.lotNumber ?? '—'

  const columns: ColumnDef<LogIntakeRecord>[] = [
    {
      key: 'refId',
      header: 'Ref ID',
      sortable: true,
      sortValue: (r) => r.refId,
      render: (r) => <span className="font-mono text-[11px] text-[var(--text-muted)]">{r.refId}</span>,
    },
    {
      key: 'logId',
      header: 'Log ID',
      sortable: true,
      sortValue: (r) => r.logId,
      render: (r) => (
        <span className="font-mono font-semibold text-walnut-800 dark:text-walnut-200">{r.logId}</span>
      ),
    },
    {
      key: 'supplier',
      header: 'Supplier Alias',
      sortable: true,
      sortValue: (r) => getSupplierName(r.supplierId),
      render: (r) => <span>{getSupplierName(r.supplierId)}</span>,
    },
    {
      key: 'lot',
      header: 'Purchase Lot',
      sortable: true,
      sortValue: (r) => getLotNumber(r.lotId),
      render: (r) => <span className="font-mono text-[11px]">{getLotNumber(r.lotId)}</span>,
    },
    {
      key: 'species',
      header: 'Species',
      sortable: true,
      sortValue: (r) => r.speciesLabel,
      render: (r) => <span className="font-medium">{r.speciesLabel}</span>,
    },
    {
      key: 'dims',
      header: 'Length / Dia',
      align: 'right',
      render: (r) => (
        <span className="tabular-nums">
          {r.length} × {r.diameter} {r.dimensionUnit}
        </span>
      ),
    },
    {
      key: 'volume',
      header: 'Est. Volume',
      sortable: true,
      align: 'right',
      sortValue: (r) => r.volumeEstimate,
      render: (r) => (
        <span className="font-medium tabular-nums">
          {formatNumber(r.volumeEstimate)} {r.volumeUnit}
        </span>
      ),
    },
    {
      key: 'price',
      header: 'Value (INR)',
      sortable: true,
      align: 'right',
      sortValue: (r) => r.totalPrice,
      defaultHidden: true,
      render: (r) => <span className="tabular-nums">{formatINR(r.totalPrice)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      sortValue: (r) => r.status,
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: 'receiveDate',
      header: 'Receive Date',
      sortable: true,
      sortValue: (r) => r.receiveDate,
      render: (r) => <span className="text-[var(--text-muted)]">{formatDate(r.receiveDate)}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <Button variant="ghost" size="sm" onClick={() => navigate(`/intake/${r.id}`)} title="View details">
            <Eye className="h-3.5 w-3.5" />
          </Button>
          {canApprove && r.status === 'pending_review' && (
            <>
              <Button
                variant="ghost"
                size="sm"
                title="Approve log"
                onClick={() => {
                  reviewIntake(r.id, 'approved', 'Quick approved from ledger')
                  toast(`Log ${r.logId} approved & posted to stock.`)
                }}
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-pine-700" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                title="Hold log"
                onClick={() => {
                  reviewIntake(r.id, 'held', 'Held for review')
                  toast(`Log ${r.logId} placed on hold.`, 'warning')
                }}
              >
                <PauseCircle className="h-3.5 w-3.5 text-amber-600" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                title="Reject log"
                onClick={() => {
                  reviewIntake(r.id, 'rejected', 'Rejected from intake ledger')
                  toast(`Log ${r.logId} rejected.`, 'error')
                }}
              >
                <XCircle className="h-3.5 w-3.5 text-red-600" />
              </Button>
            </>
          )}
          {canWrite && (
            <Button
              variant="ghost"
              size="sm"
              title={r.archived ? 'Restore' : 'Archive'}
              onClick={() => {
                archiveIntake(r.id, !r.archived)
                toast(r.archived ? `Restored ${r.logId}` : `Archived ${r.logId}`)
              }}
            >
              {r.archived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
            </Button>
          )}
        </div>
      ),
    },
  ]

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    setFormError('')
    if (!form.logId.trim()) return setFormError('Log ID is required.')
    if (form.length <= 0 || form.diameter <= 0) return setFormError('Length and diameter must be positive.')
    if (computedVolume <= 0) return setFormError('Calculated volume must be greater than 0.')

    const res = addIntake({
      supplierId: form.supplierId,
      lotId: form.lotId,
      branchId: form.branchId,
      speciesLabel: form.speciesLabel,
      logId: form.logId.trim().toUpperCase(),
      length: Number(form.length),
      diameter: Number(form.diameter),
      girth: form.volumeFormula === 'hoppus' ? Number(form.girth) : undefined,
      dimensionUnit: form.dimensionUnit,
      volumeFormula: form.volumeFormula,
      volumeUnit: form.volumeUnit,
      volumeEstimate: computedVolume,
      pricePerUnit: Number(form.pricePerUnit),
      totalPrice: computedVolume * Number(form.pricePerUnit),
      receiveDate: form.receiveDate,
      condition: form.condition,
      location: form.location,
      status: 'pending_review',
      notes: form.notes,
    })
    if (!res.ok) return setFormError(res.error ?? 'Failed to add intake.')
    toast(`Log ${form.logId.toUpperCase()} recorded successfully.`)
    setModalOpen(false)
    setForm((f) => ({ ...f, logId: '', notes: '' }))
  }

  const handleExportCSV = () => {
    exportToCSV(
      'leo-timbertrack-log-intake',
      ['Ref ID', 'Log ID', 'Supplier', 'Lot', 'Species', 'Length', 'Diameter', 'Unit', 'Formula', 'Volume', 'Vol Unit', 'Value INR', 'Status', 'Receive Date'],
      filteredIntakes.map((r) => [
        r.refId,
        r.logId,
        getSupplierName(r.supplierId),
        getLotNumber(r.lotId),
        r.speciesLabel,
        r.length,
        r.diameter,
        r.dimensionUnit,
        r.volumeFormula,
        r.volumeEstimate,
        r.volumeUnit,
        r.totalPrice,
        r.status,
        r.receiveDate,
      ]),
    )
    toast('CSV exported from current view.')
  }

  const handleExportExcel = () => {
    exportToExcel(
      'leo-timbertrack-log-intake',
      'Log Intake',
      ['Ref ID', 'Log ID', 'Supplier', 'Lot', 'Species', 'Length', 'Diameter', 'Unit', 'Volume', 'Vol Unit', 'Value INR', 'Status', 'Receive Date'],
      filteredIntakes.map((r) => [
        r.refId,
        r.logId,
        getSupplierName(r.supplierId),
        getLotNumber(r.lotId),
        r.speciesLabel,
        r.length,
        r.diameter,
        r.dimensionUnit,
        r.volumeEstimate,
        r.volumeUnit,
        r.totalPrice,
        r.status,
        r.receiveDate,
      ]),
    )
    toast('Excel workbook exported.')
  }

  const handleExportPDF = () => {
    exportToPDF({
      filename: 'leo-timbertrack-log-intake',
      title: 'Supplier & Log Intake Register',
      companyName: settings.companyName,
      headers: ['Ref ID', 'Log ID', 'Supplier', 'Species', 'Dims', 'Volume', 'Value (INR)', 'Status', 'Date'],
      rows: filteredIntakes.map((r) => [
        r.refId,
        r.logId,
        getSupplierName(r.supplierId),
        r.speciesLabel,
        `${r.length}x${r.diameter} ${r.dimensionUnit}`,
        `${formatNumber(r.volumeEstimate)} ${r.volumeUnit}`,
        formatINR(r.totalPrice),
        r.status,
        formatDate(r.receiveDate),
      ]),
      summaryLines: [`Records included: ${filteredIntakes.length} | Active filter status: ${statusFilter}`],
    })
    toast('PDF report exported.')
  }

  const handleBulkApprove = () => {
    let count = 0
    selectedIds.forEach((id) => {
      const rec = intakes.find((i) => i.id === id)
      if (rec && rec.status === 'pending_review') {
        reviewIntake(id, 'approved', 'Bulk approved')
        count++
      }
    })
    setSelectedIds(new Set())
    toast(`Approved ${count} pending log(s).`)
  }

  return (
    <div>
      <PageHeader
        title="Supplier & Log Intake"
        subtitle="Record incoming log identities, user-entered species labels, and commercial volume estimates. No forestry or processing guidance."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Supplier & Log Intake' }]}
        actions={
          <>
            {canExport && (
              <>
                <Button variant="secondary" size="sm" onClick={handleExportCSV}>
                  <Download className="h-3.5 w-3.5" /> CSV
                </Button>
                <Button variant="secondary" size="sm" onClick={handleExportExcel}>
                  <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
                </Button>
                <Button variant="secondary" size="sm" onClick={handleExportPDF}>
                  <Download className="h-3.5 w-3.5" /> PDF
                </Button>
              </>
            )}
            {canWrite && (
              <>
                <Button variant="outline" size="sm" onClick={() => setImportModalOpen(true)}>
                  <Upload className="h-3.5 w-3.5" /> Import CSV
                </Button>
                <Button variant="walnut" size="md" onClick={() => setModalOpen(true)}>
                  <Plus className="h-4 w-4" /> Register Log
                </Button>
              </>
            )}
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs
          tabs={[
            { id: 'logs', label: 'Active Intake Logs', count: intakes.filter((i) => !i.archived).length },
            { id: 'suppliers', label: 'Suppliers & Lots', count: suppliers.length },
            { id: 'archived', label: 'Archived', count: intakes.filter((i) => i.archived).length },
          ]}
          value={tab}
          onChange={setTab}
        />

        {selectedIds.size > 0 && canApprove && (
          <div className="flex items-center gap-2 rounded-lg border border-pine-200 bg-pine-50 px-3 py-1.5 text-xs dark:border-pine-800 dark:bg-pine-950/40">
            <span className="font-medium text-pine-800 dark:text-pine-200">{selectedIds.size} selected</span>
            <Button size="sm" variant="primary" onClick={handleBulkApprove}>
              Approve Pending
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelectedIds(new Set())}>
              Clear
            </Button>
          </div>
        )}
      </div>

      {tab === 'suppliers' ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Supplier Aliases (Demo)</h2>
              {canWrite && (
                <Button size="sm" variant="primary" onClick={() => setSupplierModalOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> Add Supplier
                </Button>
              )}
            </div>
            <div className="divide-y divide-[var(--border-subtle)] text-xs">
              {suppliers.map((s) => (
                <div key={s.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <div className="font-medium text-[var(--text-primary)]">{s.alias}</div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {s.contactName} · {s.city}, {s.state} · {s.phone}
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-walnut-700 dark:text-walnut-300">{s.code}</span>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Purchase Lots</h2>
              {canWrite && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const num = `LOT-2026-0${purchaseLots.length + 41}`
                    const res = addPurchaseLot({
                      lotNumber: num,
                      supplierId: suppliers[0]?.id ?? 'SUP-01',
                      branchId: settings.defaultBranchId,
                      receiveDate: todayISO(),
                      totalLogs: 0,
                      notes: 'Quick lot created from Suppliers tab.',
                      status: 'open',
                    })
                    if (res.ok) toast(`Created purchase lot ${num}`)
                  }}
                >
                  <Plus className="h-3.5 w-3.5" /> New Lot
                </Button>
              )}
            </div>
            <div className="divide-y divide-[var(--border-subtle)] text-xs">
              {purchaseLots.map((l) => (
                <div key={l.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <div className="font-mono font-semibold text-[var(--text-primary)]">{l.lotNumber}</div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {getSupplierName(l.supplierId)} · {formatDate(l.receiveDate)}
                    </div>
                  </div>
                  <StatusBadge status={l.status === 'open' ? 'available' : 'closed'} label={l.status} />
                </div>
              ))}
            </div>
          </Card>
        </div>
      ) : (
        <DataTable
          data={filteredIntakes}
          columns={columns}
          searchPlaceholder="Search Log ID, ref, species, supplier..."
          searchFilter={(r, q) =>
            r.logId.toLowerCase().includes(q) ||
            r.refId.toLowerCase().includes(q) ||
            r.speciesLabel.toLowerCase().includes(q) ||
            getSupplierName(r.supplierId).toLowerCase().includes(q)
          }
          onRowClick={(r) => navigate(`/intake/${r.id}`)}
          selectedIds={selectedIds}
          onToggleSelect={(id) =>
            setSelectedIds((prev) => {
              const next = new Set(prev)
              if (next.has(id)) next.delete(id)
              else next.add(id)
              return next
            })
          }
          onToggleSelectAll={(ids) =>
            setSelectedIds((prev) => {
              const allIn = ids.every((id) => prev.has(id))
              return allIn ? new Set() : new Set(ids)
            })
          }
          toolbarExtra={
            <>
              <Select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-36 h-8.5 text-xs"
              >
                <option value="all">All Statuses</option>
                <option value="pending_review">Pending Review</option>
                <option value="approved">Approved</option>
                <option value="allocated">Allocated</option>
                <option value="held">Held</option>
                <option value="rejected">Rejected</option>
              </Select>
              <Select
                value={speciesFilter}
                onChange={(e) => setSpeciesFilter(e.target.value)}
                className="w-36 h-8.5 text-xs"
              >
                <option value="all">All Species</option>
                {settings.dictionaries.species.map((sp) => (
                  <option key={sp} value={sp}>
                    {sp}
                  </option>
                ))}
              </Select>
            </>
          }
        />
      )}

      {/* Register Log Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Register Supplier Log Intake"
        subtitle="Record commercial log dimensions & formula estimate (demo record only)."
        maxWidth="max-w-2xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleCreate}>
              Save Intake Record
            </Button>
          </>
        }
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Field label="Log ID" required hint="Unique identifier e.g. TK-CBE-14">
              <Input
                value={form.logId}
                onChange={(e) => setForm({ ...form, logId: e.target.value })}
                placeholder="TK-CBE-14"
              />
            </Field>
            <Field label="Species Label" required>
              <Select
                value={form.speciesLabel}
                onChange={(e) => setForm({ ...form, speciesLabel: e.target.value })}
              >
                {settings.dictionaries.species.map((sp) => (
                  <option key={sp} value={sp}>
                    {sp}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Supplier Alias" required>
              <Select
                value={form.supplierId}
                onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.alias}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Purchase Lot" required>
              <Select value={form.lotId} onChange={(e) => setForm({ ...form, lotId: e.target.value })}>
                {purchaseLots.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.lotNumber}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Branch Yard" required>
              <Select
                value={form.branchId}
                onChange={(e) => setForm({ ...form, branchId: e.target.value })}
              >
                {settings.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Receive Date" required>
              <Input
                type="date"
                value={form.receiveDate}
                onChange={(e) => setForm({ ...form, receiveDate: e.target.value })}
              />
            </Field>
            <Field label="Condition Label" required>
              <Select
                value={form.condition}
                onChange={(e) => setForm({ ...form, condition: e.target.value as LogCondition })}
              >
                {settings.dictionaries.conditions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Yard Location" required>
              <Select
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
              >
                {settings.dictionaries.locations.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] p-3.5 space-y-3">
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              Dimensions & Commercial Volume Estimate Formula
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Field label="Length" required>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.length}
                  onChange={(e) => setForm({ ...form, length: Number(e.target.value) })}
                />
              </Field>
              <Field label="Mid-Diameter" required>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.diameter}
                  onChange={(e) => {
                    const d = Number(e.target.value)
                    setForm({ ...form, diameter: d, girth: Number((Math.PI * d).toFixed(2)) })
                  }}
                />
              </Field>
              <Field label="Dim. Unit">
                <Select
                  value={form.dimensionUnit}
                  onChange={(e) => setForm({ ...form, dimensionUnit: e.target.value as LengthUnit })}
                >
                  <option value="ft">ft</option>
                  <option value="m">m</option>
                  <option value="cm">cm</option>
                  <option value="in">in</option>
                </Select>
              </Field>
              <Field label="Formula">
                <Select
                  value={form.volumeFormula}
                  onChange={(e) => setForm({ ...form, volumeFormula: e.target.value as VolumeFormula })}
                >
                  <option value="hoppus">Hoppus Quarter-Girth</option>
                  <option value="cylindrical">Cylindrical</option>
                  <option value="manual">Manual Entry</option>
                </Select>
              </Field>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {form.volumeFormula === 'hoppus' && (
                <Field label={`Girth (${form.dimensionUnit})`} hint="Quarter-girth basis">
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.girth}
                    onChange={(e) => setForm({ ...form, girth: Number(e.target.value) })}
                  />
                </Field>
              )}
              {form.volumeFormula === 'manual' && (
                <Field label={`Manual Volume (${form.volumeUnit})`} required>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.manualVolume}
                    onChange={(e) => setForm({ ...form, manualVolume: Number(e.target.value) })}
                  />
                </Field>
              )}
              <Field label="Rate (INR / unit)">
                <Input
                  type="number"
                  step="1"
                  min="0"
                  value={form.pricePerUnit}
                  onChange={(e) => setForm({ ...form, pricePerUnit: Number(e.target.value) })}
                />
              </Field>
              <Field label="Volume Unit">
                <Select
                  value={form.volumeUnit}
                  onChange={(e) => setForm({ ...form, volumeUnit: e.target.value as VolumeUnit })}
                >
                  <option value="cft">cft (Cubic Feet)</option>
                  <option value="m3">m³ (Cubic Meters)</option>
                </Select>
              </Field>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-pine-50 px-3 py-2 text-xs text-pine-900 dark:bg-pine-950/50 dark:text-pine-100">
              <span>
                Estimated Volume: <strong className="tabular-nums">{formatNumber(computedVolume)} {form.volumeUnit}</strong>
              </span>
              <span>
                Total Purchase Estimate:{' '}
                <strong className="tabular-nums">{formatINR(computedVolume * form.pricePerUnit)}</strong>
              </span>
            </div>
          </div>

          <Field label="Notes">
            <Textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Optional receipt label notes..."
            />
          </Field>
        </form>
      </Modal>

      {/* Add Supplier Modal */}
      <Modal
        open={supplierModalOpen}
        onClose={() => setSupplierModalOpen(false)}
        title="Add Supplier Alias"
        maxWidth="max-w-lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setSupplierModalOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              onClick={() => {
                if (!supForm.alias.trim()) return toast('Supplier alias is required', 'error')
                const res = addSupplier({
                  ...supForm,
                  code: supForm.code.trim() || `SP0${suppliers.length + 1}`,
                  active: true,
                })
                if (!res.ok) return toast(res.error ?? 'Failed', 'error')
                toast(`Added supplier ${supForm.alias}`)
                setSupplierModalOpen(false)
                setSupForm({ code: '', alias: '', contactName: '', phone: '', city: 'Coimbatore', state: 'Tamil Nadu', notes: '' })
              }}
            >
              Save Supplier
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Supplier Alias" required>
            <Input value={supForm.alias} onChange={(e) => setSupForm({ ...supForm, alias: e.target.value })} />
          </Field>
          <Field label="Code">
            <Input value={supForm.code} onChange={(e) => setSupForm({ ...supForm, code: e.target.value })} placeholder="SP06" />
          </Field>
          <Field label="Contact Name">
            <Input value={supForm.contactName} onChange={(e) => setSupForm({ ...supForm, contactName: e.target.value })} />
          </Field>
          <Field label="Phone (Demo)">
            <Input value={supForm.phone} onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })} />
          </Field>
          <Field label="City">
            <Input value={supForm.city} onChange={(e) => setSupForm({ ...supForm, city: e.target.value })} />
          </Field>
          <Field label="State">
            <Input value={supForm.state} onChange={(e) => setSupForm({ ...supForm, state: e.target.value })} />
          </Field>
        </div>
      </Modal>

      {/* CSV Import Modal */}
      <Modal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        title="Import Log Intakes (CSV Preview)"
        subtitle="Paste CSV rows with headers: logId, speciesLabel, length, diameter, dimensionUnit, volumeFormula, pricePerUnit, condition"
        maxWidth="max-w-2xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setImportModalOpen(false)}>Cancel</Button>
            <Button
              variant="outline"
              onClick={() => {
                const { headers, rows } = parseCSVText(csvText)
                setCsvHeaders(headers)
                setCsvPreview(rows)
              }}
            >
              Preview Rows
            </Button>
            <Button
              variant="primary"
              disabled={csvPreview.length === 0}
              onClick={() => {
                const idx = (name: string) => csvHeaders.findIndex((h) => h.toLowerCase() === name.toLowerCase())
                const mapped = csvPreview.map((r) => {
                  const len = Number(r[idx('length')] ?? 12)
                  const dia = Number(r[idx('diameter')] ?? 1.5)
                  const dimUnit = (r[idx('dimensionUnit')] ?? 'ft') as LengthUnit
                  const formula = (r[idx('volumeFormula')] ?? 'hoppus') as VolumeFormula
                  const vol = calculateLogVolume({ length: len, diameter: dia, dimensionUnit: dimUnit, formula, outputUnit: 'cft' })
                  const ppu = Number(r[idx('pricePerUnit')] ?? 1500)
                  return {
                    supplierId: suppliers[0]?.id ?? 'SUP-01',
                    lotId: purchaseLots[0]?.id ?? 'LOT-01',
                    branchId: settings.defaultBranchId,
                    speciesLabel: r[idx('speciesLabel')] ?? 'Teak',
                    logId: r[idx('logId')] ?? '',
                    length: len,
                    diameter: dia,
                    dimensionUnit: dimUnit,
                    volumeFormula: formula,
                    volumeUnit: 'cft' as VolumeUnit,
                    volumeEstimate: vol,
                    pricePerUnit: ppu,
                    totalPrice: vol * ppu,
                    receiveDate: todayISO(),
                    condition: (r[idx('condition')] ?? 'Sound / Straight') as LogCondition,
                    location: settings.dictionaries.locations[4] ?? 'Log Deck North',
                    status: 'pending_review' as const,
                    notes: 'Imported via CSV preview',
                  }
                })
                const res = importIntakesBatch(mapped)
                toast(`Imported ${res.added} row(s), skipped ${res.skipped}.`, res.skipped > 0 ? 'warning' : 'success')
                if (res.errors.length > 0) console.warn('CSV import errors:', res.errors)
                setImportModalOpen(false)
                setCsvPreview([])
              }}
            >
              Confirm Import ({csvPreview.length})
            </Button>
          </>
        }
      >
        <Textarea
          rows={6}
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          className="font-mono text-xs"
        />
        {csvPreview.length > 0 && (
          <div className="mt-3 overflow-x-auto rounded-lg border border-[var(--border-subtle)]">
            <table className="w-full text-xs">
              <thead className="bg-[var(--bg-surface-alt)]">
                <tr>
                  {csvHeaders.map((h) => (
                    <th key={h} className="px-2.5 py-1.5 text-left font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {csvPreview.map((r, i) => (
                  <tr key={i}>
                    {r.map((c, j) => (
                      <td key={j} className="px-2.5 py-1.5">{c}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>
    </div>
  )
}
