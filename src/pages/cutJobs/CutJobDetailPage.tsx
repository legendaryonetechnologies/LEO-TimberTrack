import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Plus } from 'lucide-react'
import { useTimberStore } from '../../store/useTimberStore'
import { can } from '../../lib/permissions'
import { calculateBoardVolumeCft } from '../../lib/calculations'
import { formatDate, formatNumber } from '../../lib/format'
import type { CutJobStage, LengthUnit } from '../../types/domain'
import {
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  Select,
  StatusBadge,
  toast,
} from '../../components/ui/primitives'
import { PageHeader } from '../../components/shared/PageChrome'

export function CutJobDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const settings = useTimberStore((s) => s.settings)
  const cutJobs = useTimberStore((s) => s.cutJobs)
  const intakes = useTimberStore((s) => s.intakes)
  const orders = useTimberStore((s) => s.orders)
  const recordCutJobOutputs = useTimberStore((s) => s.recordCutJobOutputs)
  const transitionCutJobStage = useTimberStore((s) => s.transitionCutJobStage)

  const canWrite = can(settings.activeRole, 'cut_job:write')
  const [outputModal, setOutputModal] = useState(false)
  const [lineForm, setLineForm] = useState({
    boardSku: '',
    materialLabel: settings.dictionaries.species[0] ?? 'Teak',
    length: 1829,
    width: 152,
    thickness: 38,
    dimensionUnit: 'mm' as LengthUnit,
    pieceCount: 10,
    grade: settings.dictionaries.grades[0] ?? 'Select A',
    unitPrice: 3200,
    location: settings.dictionaries.locations[0] ?? 'Bay A - Rack 1',
    wastageReason: settings.dictionaries.wastageTags[0] ?? 'Normal Trim / Saw Kerf',
  })

  const job = cutJobs.find((c) => c.id === id)
  if (!job) {
    return (
      <EmptyState
        title="Cut Job Not Found"
        description="This cut job record does not exist."
        action={<Button onClick={() => navigate('/cut-jobs')}>Back to Cut Jobs</Button>}
      />
    )
  }

  const order = orders.find((o) => o.id === job.orderId)
  const allocatedLogs = job.allocatedLogIds.map((lid) => intakes.find((i) => i.id === lid)).filter(Boolean)
  const lineVolCft = calculateBoardVolumeCft({
    length: lineForm.length,
    width: lineForm.width,
    thickness: lineForm.thickness,
    dimensionUnit: lineForm.dimensionUnit,
    pieceCount: lineForm.pieceCount,
  })
  const yieldPct = job.inputVolumeCft > 0 ? (job.outputVolumeCft / job.inputVolumeCft) * 100 : 0

  return (
    <div>
      <PageHeader
        title={`${job.jobNumber} — Cut Job Record`}
        subtitle={`Ref ${job.refId} · Scheduled ${formatDate(job.scheduledDate)} · Recorder: ${job.assignedRecorder}`}
        breadcrumbs={[
          { label: 'Dashboard', to: '/' },
          { label: 'Cut Jobs', to: '/cut-jobs' },
          { label: job.jobNumber },
        ]}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => navigate('/cut-jobs')}>
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </Button>
            {canWrite && (
              <Select
                value={job.stage}
                onChange={(e) => {
                  transitionCutJobStage(job.id, e.target.value as CutJobStage)
                  toast(`Stage updated to ${e.target.value.replace('_', ' ')}`)
                }}
                className="w-40 h-8.5 text-xs"
              >
                <option value="planned">Planned</option>
                <option value="allocated">Allocated</option>
                <option value="output_recorded">Output Recorded</option>
                <option value="quality_graded">Quality Graded</option>
                <option value="closed">Closed</option>
                <option value="cancelled">Cancelled</option>
              </Select>
            )}
            {canWrite && (
              <Button variant="primary" size="sm" onClick={() => setOutputModal(true)}>
                <Plus className="h-3.5 w-3.5" /> Record Board Output
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-5">
          <Card className="p-5">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3 mb-4">
              <h2 className="text-sm font-semibold">Volume Reconciliation</h2>
              <StatusBadge status={job.stage} />
            </div>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 text-xs">
              <div className="rounded-lg bg-[var(--bg-surface-alt)] p-3">
                <div className="text-[var(--text-muted)]">Input Log Vol.</div>
                <div className="mt-1 text-lg font-semibold tabular-nums">{formatNumber(job.inputVolumeCft)} cft</div>
              </div>
              <div className="rounded-lg bg-pine-50 p-3 dark:bg-pine-950/40">
                <div className="text-pine-800 dark:text-pine-200">Board Output</div>
                <div className="mt-1 text-lg font-semibold text-pine-700 dark:text-pine-300 tabular-nums">
                  {formatNumber(job.outputVolumeCft)} cft
                </div>
              </div>
              <div className="rounded-lg bg-amber-50 p-3 dark:bg-amber-950/40">
                <div className="text-amber-800 dark:text-amber-200">Offcut / Waste</div>
                <div className="mt-1 text-lg font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                  {formatNumber(job.offcutVolumeCft)} cft
                </div>
              </div>
              <div className="rounded-lg bg-[var(--bg-surface-alt)] p-3">
                <div className="text-[var(--text-muted)]">Recorded Yield</div>
                <div className="mt-1 text-lg font-semibold tabular-nums">{formatNumber(yieldPct, 1)}%</div>
              </div>
            </div>
            <div className="mt-4 text-xs">
              <span className="font-medium text-[var(--text-muted)]">User-Entered Piece Requirements:</span>
              <p className="mt-1 text-[var(--text-primary)]">{job.pieceRequirements}</p>
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold mb-3">Recorded Output Board Lines ({job.outputLines.length})</h2>
            {job.outputLines.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-4">
                No output lines recorded yet. Click "Record Board Output" to post finished dimensions into Catalogue & Stock.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
                    <tr>
                      <th className="py-2 text-left">SKU</th>
                      <th className="py-2 text-left">Material</th>
                      <th className="py-2 text-left">Dimensions</th>
                      <th className="py-2 text-right">Pieces</th>
                      <th className="py-2 text-right">Vol (cft)</th>
                      <th className="py-2 text-left pl-3">Grade</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {job.outputLines.map((l) => (
                      <tr key={l.id}>
                        <td className="py-2 font-mono font-semibold">
                          {l.createdBoardId ? (
                            <Link to={`/catalogue/${l.createdBoardId}`} className="text-pine-700 hover:underline">
                              {l.boardSku}
                            </Link>
                          ) : (
                            l.boardSku
                          )}
                        </td>
                        <td className="py-2">{l.materialLabel}</td>
                        <td className="py-2 font-mono text-[11px]">
                          {l.length}×{l.width}×{l.thickness} {l.dimensionUnit}
                        </td>
                        <td className="py-2 text-right tabular-nums">{l.pieceCount}</td>
                        <td className="py-2 text-right tabular-nums">{formatNumber(l.volumeCft, 3)}</td>
                        <td className="py-2 pl-3">{l.grade}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-5">
          <Card className="p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)] mb-3">
              Linked Order
            </h3>
            {order ? (
              <Link to={`/orders/${order.id}`} className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] p-2.5 text-xs hover:bg-[var(--bg-surface-alt)]">
                <span className="font-mono font-semibold">{order.orderNumber}</span>
                <StatusBadge status={order.status} />
              </Link>
            ) : (
              <p className="text-xs text-[var(--text-muted)]">Yard restock (no linked customer order).</p>
            )}
          </Card>

          <Card className="p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)] mb-3">
              Allocated Log IDs ({allocatedLogs.length})
            </h3>
            <div className="space-y-2">
              {allocatedLogs.map((log) => log && (
                <Link
                  key={log.id}
                  to={`/intake/${log.id}`}
                  className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] p-2.5 text-xs hover:bg-[var(--bg-surface-alt)]"
                >
                  <div>
                    <div className="font-mono font-semibold">{log.logId}</div>
                    <div className="text-[11px] text-[var(--text-muted)]">{log.speciesLabel}</div>
                  </div>
                  <span className="tabular-nums font-medium">{formatNumber(log.volumeEstimate)} {log.volumeUnit}</span>
                </Link>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <Modal
        open={outputModal}
        onClose={() => setOutputModal(false)}
        title="Record Cut Output Board Line"
        subtitle="Automatically creates a Board Catalogue SKU and posts available stock."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOutputModal(false)}>Cancel</Button>
            <Button
              variant="primary"
              onClick={() => {
                if (!lineForm.boardSku.trim()) return toast('Enter a Board SKU', 'error')
                const res = recordCutJobOutputs(
                  job.id,
                  [
                    {
                      boardSku: lineForm.boardSku.trim().toUpperCase(),
                      materialLabel: lineForm.materialLabel,
                      length: Number(lineForm.length),
                      width: Number(lineForm.width),
                      thickness: Number(lineForm.thickness),
                      dimensionUnit: lineForm.dimensionUnit,
                      pieceCount: Number(lineForm.pieceCount),
                      grade: lineForm.grade,
                      volumeCft: lineVolCft,
                      unitPrice: Number(lineForm.unitPrice),
                      location: lineForm.location,
                    },
                  ],
                  lineForm.wastageReason,
                )
                if (!res.ok) return toast(res.error ?? 'Failed', 'error')
                toast(`Recorded ${lineForm.boardSku.toUpperCase()} (${lineVolCft} cft) into catalogue & stock!`)
                setOutputModal(false)
                setLineForm((f) => ({ ...f, boardSku: '' }))
              }}
            >
              Post Output to Catalogue
            </Button>
          </>
        }
      >
        <div className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="New Board SKU" required>
              <Input value={lineForm.boardSku} onChange={(e) => setLineForm({ ...lineForm, boardSku: e.target.value })} placeholder="TK-OUT-6X4X15" />
            </Field>
            <Field label="Material Label">
              <Select value={lineForm.materialLabel} onChange={(e) => setLineForm({ ...lineForm, materialLabel: e.target.value })}>
                {settings.dictionaries.species.map((sp) => (
                  <option key={sp} value={sp}>{sp}</option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field label="Length">
              <Input type="number" min="0" value={lineForm.length} onChange={(e) => setLineForm({ ...lineForm, length: Number(e.target.value) })} />
            </Field>
            <Field label="Width">
              <Input type="number" min="0" value={lineForm.width} onChange={(e) => setLineForm({ ...lineForm, width: Number(e.target.value) })} />
            </Field>
            <Field label="Thickness">
              <Input type="number" min="0" value={lineForm.thickness} onChange={(e) => setLineForm({ ...lineForm, thickness: Number(e.target.value) })} />
            </Field>
            <Field label="Unit">
              <Select value={lineForm.dimensionUnit} onChange={(e) => setLineForm({ ...lineForm, dimensionUnit: e.target.value as LengthUnit })}>
                <option value="mm">mm</option>
                <option value="cm">cm</option>
                <option value="in">in</option>
                <option value="ft">ft</option>
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Piece Count">
              <Input type="number" min="1" value={lineForm.pieceCount} onChange={(e) => setLineForm({ ...lineForm, pieceCount: Number(e.target.value) })} />
            </Field>
            <Field label="Grade">
              <Select value={lineForm.grade} onChange={(e) => setLineForm({ ...lineForm, grade: e.target.value })}>
                {settings.dictionaries.grades.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </Select>
            </Field>
            <Field label="Rate (INR/cft)">
              <Input type="number" min="0" value={lineForm.unitPrice} onChange={(e) => setLineForm({ ...lineForm, unitPrice: Number(e.target.value) })} />
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Storage Location">
              <Select value={lineForm.location} onChange={(e) => setLineForm({ ...lineForm, location: e.target.value })}>
                {settings.dictionaries.locations.map((loc) => (
                  <option key={loc} value={loc}>{loc}</option>
                ))}
              </Select>
            </Field>
            <Field label="Offcut / Wastage Label">
              <Select value={lineForm.wastageReason} onChange={(e) => setLineForm({ ...lineForm, wastageReason: e.target.value })}>
                {settings.dictionaries.wastageTags.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="rounded-lg bg-pine-50 px-3 py-2 text-xs text-pine-900 dark:bg-pine-950/50 dark:text-pine-100">
            Output Line Volume: <strong className="tabular-nums">{formatNumber(lineVolCft, 3)} cft</strong>
          </div>
        </div>
      </Modal>
    </div>
  )
}
