import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, LayoutGrid, List, Eye, ArrowRight } from 'lucide-react'
import { useTimberStore } from '../../store/useTimberStore'
import { can } from '../../lib/permissions'
import { convertVolume } from '../../lib/calculations'
import { formatDate, formatNumber, todayISO } from '../../lib/format'
import type { CutJobRecord, CutJobStage } from '../../types/domain'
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

const STAGES: { id: CutJobStage; label: string }[] = [
  { id: 'planned', label: 'Planned' },
  { id: 'allocated', label: 'Allocated' },
  { id: 'output_recorded', label: 'Output Recorded' },
  { id: 'quality_graded', label: 'Quality Graded' },
  { id: 'closed', label: 'Closed' },
]

export function CutJobsPage() {
  const navigate = useNavigate()
  const settings = useTimberStore((s) => s.settings)
  const cutJobs = useTimberStore((s) => s.cutJobs)
  const intakes = useTimberStore((s) => s.intakes)
  const orders = useTimberStore((s) => s.orders)
  const addCutJob = useTimberStore((s) => s.addCutJob)
  const transitionCutJobStage = useTimberStore((s) => s.transitionCutJobStage)

  const canWrite = can(settings.activeRole, 'cut_job:write')
  const [viewMode, setViewMode] = useState<'kanban' | 'table'>('kanban')
  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState({
    jobNumber: `CUT-2026-00${cutJobs.length + 1}`,
    orderId: '',
    branchId: settings.defaultBranchId,
    selectedLogIds: [] as string[],
    pieceRequirements: '',
    wastageReason: settings.dictionaries.wastageTags[0] ?? 'Normal Trim / Saw Kerf',
    assignedRecorder: settings.activeUserName,
    scheduledDate: todayISO(),
    notes: '',
  })

  const availableLogs = useMemo(
    () => intakes.filter((i) => !i.archived && (i.status === 'approved' || i.status === 'allocated')),
    [intakes],
  )

  const activeJobs = useMemo(() => cutJobs.filter((c) => !c.archived), [cutJobs])

  const getLogLabels = (ids: string[]) =>
    ids.map((id) => intakes.find((i) => i.id === id)?.logId ?? id).join(', ')

  const columns: ColumnDef<CutJobRecord>[] = [
    {
      key: 'jobNumber',
      header: 'Job #',
      sortable: true,
      sortValue: (c) => c.jobNumber,
      render: (c) => <span className="font-mono font-semibold text-walnut-800 dark:text-walnut-200">{c.jobNumber}</span>,
    },
    {
      key: 'order',
      header: 'Order Ref',
      render: (c) => (
        <span className="font-mono text-[11px]">
          {c.orderId ? orders.find((o) => o.id === c.orderId)?.orderNumber ?? '—' : 'Yard Restock'}
        </span>
      ),
    },
    {
      key: 'logs',
      header: 'Allocated Logs',
      render: (c) => <span className="font-mono text-[11px]">{getLogLabels(c.allocatedLogIds) || '—'}</span>,
    },
    {
      key: 'inputVol',
      header: 'Input (cft)',
      align: 'right',
      sortable: true,
      sortValue: (c) => c.inputVolumeCft,
      render: (c) => <span className="tabular-nums">{formatNumber(c.inputVolumeCft)}</span>,
    },
    {
      key: 'outputVol',
      header: 'Output (cft)',
      align: 'right',
      sortable: true,
      sortValue: (c) => c.outputVolumeCft,
      render: (c) => <span className="tabular-nums font-medium text-pine-700">{formatNumber(c.outputVolumeCft)}</span>,
    },
    {
      key: 'offcut',
      header: 'Offcut (cft)',
      align: 'right',
      render: (c) => <span className="tabular-nums text-amber-700">{formatNumber(c.offcutVolumeCft)}</span>,
    },
    {
      key: 'stage',
      header: 'Stage',
      sortable: true,
      sortValue: (c) => c.stage,
      render: (c) => <StatusBadge status={c.stage} />,
    },
    {
      key: 'scheduledDate',
      header: 'Scheduled',
      sortable: true,
      sortValue: (c) => c.scheduledDate,
      render: (c) => <span className="text-[var(--text-muted)]">{formatDate(c.scheduledDate)}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (c) => (
        <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); navigate(`/cut-jobs/${c.id}`) }}>
          <Eye className="h-3.5 w-3.5" />
        </Button>
      ),
    },
  ]

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.jobNumber.trim()) return toast('Job number is required', 'error')
    if (form.selectedLogIds.length === 0) return toast('Select at least one allocated log', 'error')

    const inputVolumeCft = form.selectedLogIds.reduce((sum, id) => {
      const log = intakes.find((i) => i.id === id)
      return sum + (log ? convertVolume(log.volumeEstimate, log.volumeUnit, 'cft') : 0)
    }, 0)

    const res = addCutJob({
      jobNumber: form.jobNumber.trim().toUpperCase(),
      orderId: form.orderId || undefined,
      branchId: form.branchId,
      allocatedLogIds: form.selectedLogIds,
      inputVolumeCft: Number(inputVolumeCft.toFixed(2)),
      pieceRequirements: form.pieceRequirements || 'User-entered piece dimensions.',
      outputLines: [],
      outputVolumeCft: 0,
      offcutVolumeCft: 0,
      wastageReason: form.wastageReason,
      stage: 'allocated',
      assignedRecorder: form.assignedRecorder,
      scheduledDate: form.scheduledDate,
      notes: form.notes,
    })
    if (!res.ok) return toast(res.error ?? 'Failed to create cut job', 'error')
    toast(`Created cut job ${form.jobNumber}.`)
    setModalOpen(false)
    navigate(`/cut-jobs/${res.id}`)
  }

  return (
    <div>
      <PageHeader
        title="Cut Job & Output Record"
        subtitle="Record existing piece requirements, actual board outputs, and offcut volumes. No saw operation or safety instructions."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Cut Job & Output' }]}
        actions={
          <>
            <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] p-0.5">
              <button
                onClick={() => setViewMode('kanban')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs cursor-pointer ${viewMode === 'kanban' ? 'bg-[var(--bg-surface)] shadow-xs font-medium' : 'text-[var(--text-muted)]'}`}
              >
                <LayoutGrid className="h-3.5 w-3.5" /> Board
              </button>
              <button
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs cursor-pointer ${viewMode === 'table' ? 'bg-[var(--bg-surface)] shadow-xs font-medium' : 'text-[var(--text-muted)]'}`}
              >
                <List className="h-3.5 w-3.5" /> Table
              </button>
            </div>
            {canWrite && (
              <Button variant="walnut" size="md" onClick={() => setModalOpen(true)}>
                <Plus className="h-4 w-4" /> New Cut Job
              </Button>
            )}
          </>
        }
      />

      {viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5 overflow-x-auto pb-2">
          {STAGES.map((st, idx) => {
            const jobs = activeJobs.filter((j) => j.stage === st.id)
            const nextStage = STAGES[idx + 1]
            return (
              <div key={st.id} className="flex flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)]/70 p-2.5 min-h-[300px]">
                <div className="mb-2.5 flex items-center justify-between px-1">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">{st.label}</span>
                  <span className="rounded-full bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)] border border-[var(--border-subtle)] tabular-nums">
                    {jobs.length}
                  </span>
                </div>
                <div className="space-y-2.5 flex-1">
                  {jobs.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-[var(--border-strong)] px-3 py-6 text-center text-[11px] text-[var(--text-muted)]">
                      No jobs in stage
                    </div>
                  ) : (
                    jobs.map((j) => (
                      <Card
                        key={j.id}
                        className="p-3 hover:border-pine-600 transition-colors cursor-pointer"
                        onClick={() => navigate(`/cut-jobs/${j.id}`)}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-walnut-800 dark:text-walnut-200">
                            {j.jobNumber}
                          </span>
                          <span className="text-[10px] text-[var(--text-muted)] tabular-nums">
                            {formatDate(j.scheduledDate)}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[11px] text-[var(--text-secondary)] line-clamp-2">
                          {j.pieceRequirements}
                        </p>
                        <div className="mt-2.5 flex items-center justify-between text-[10px] text-[var(--text-muted)] border-t border-[var(--border-subtle)] pt-2 tabular-nums">
                          <span>In: {formatNumber(j.inputVolumeCft, 1)} cft</span>
                          <span>Out: {formatNumber(j.outputVolumeCft, 1)} cft</span>
                        </div>
                        {canWrite && nextStage && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              transitionCutJobStage(j.id, nextStage.id)
                              toast(`${j.jobNumber} moved to ${nextStage.label}`)
                            }}
                            className="mt-2 flex w-full items-center justify-center gap-1 rounded-md bg-[var(--bg-surface-alt)] py-1 text-[10px] font-medium text-pine-700 hover:bg-pine-100 dark:hover:bg-pine-950/60 cursor-pointer"
                          >
                            Move to {nextStage.label} <ArrowRight className="h-3 w-3" />
                          </button>
                        )}
                      </Card>
                    ))
                  )}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <DataTable
          data={activeJobs}
          columns={columns}
          searchPlaceholder="Search job #, log ID, requirement..."
          searchFilter={(c, q) =>
            c.jobNumber.toLowerCase().includes(q) ||
            c.pieceRequirements.toLowerCase().includes(q) ||
            getLogLabels(c.allocatedLogIds).toLowerCase().includes(q)
          }
          onRowClick={(c) => navigate(`/cut-jobs/${c.id}`)}
        />
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create Cut Job Record"
        subtitle="Allocate approved logs and record customer/yard piece requirements."
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleCreate}>Create Job</Button>
          </>
        }
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Field label="Job Number" required>
              <Input value={form.jobNumber} onChange={(e) => setForm({ ...form, jobNumber: e.target.value })} />
            </Field>
            <Field label="Linked Order (Optional)">
              <Select value={form.orderId} onChange={(e) => setForm({ ...form, orderId: e.target.value })}>
                <option value="">Yard Restock (No Order)</option>
                {orders.filter((o) => o.status !== 'cancelled').map((o) => (
                  <option key={o.id} value={o.id}>{o.orderNumber}</option>
                ))}
              </Select>
            </Field>
            <Field label="Branch Yard">
              <Select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
                {settings.branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Scheduled Date">
              <Input type="date" value={form.scheduledDate} onChange={(e) => setForm({ ...form, scheduledDate: e.target.value })} />
            </Field>
          </div>
          <Field label="Allocate Approved Log IDs" required>
            <div className="max-h-36 overflow-y-auto rounded-lg border border-[var(--border-subtle)] p-2 space-y-1">
              {availableLogs.map((log) => {
                const checked = form.selectedLogIds.includes(log.id)
                return (
                  <label key={log.id} className="flex items-center justify-between gap-2 rounded px-2 py-1 text-xs hover:bg-[var(--bg-surface-alt)] cursor-pointer">
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setForm((f) => ({
                            ...f,
                            selectedLogIds: checked
                              ? f.selectedLogIds.filter((id) => id !== log.id)
                              : [...f.selectedLogIds, log.id],
                          }))
                        }
                        className="accent-pine-700"
                      />
                      <span className="font-mono font-medium">{log.logId}</span>
                      <span className="text-[var(--text-muted)]">{log.speciesLabel}</span>
                    </span>
                    <span className="tabular-nums text-[var(--text-muted)]">{formatNumber(log.volumeEstimate)} {log.volumeUnit}</span>
                  </label>
                )
              })}
            </div>
          </Field>
          <Field label="User-Entered Piece Requirements" required>
            <Textarea
              rows={2}
              value={form.pieceRequirements}
              onChange={(e) => setForm({ ...form, pieceRequirements: e.target.value })}
              placeholder="e.g. 20 planks 1829x152x38mm..."
            />
          </Field>
          <Field label="Default Wastage / Offcut Label">
            <Select value={form.wastageReason} onChange={(e) => setForm({ ...form, wastageReason: e.target.value })}>
              {settings.dictionaries.wastageTags.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </Select>
          </Field>
        </form>
      </Modal>
    </div>
  )
}
