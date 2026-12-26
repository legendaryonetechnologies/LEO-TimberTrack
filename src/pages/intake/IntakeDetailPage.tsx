import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, PauseCircle, XCircle, Scissors } from 'lucide-react'
import { useTimberStore } from '../../store/useTimberStore'
import { can } from '../../lib/permissions'
import { formatDate, formatDateTime, formatINR, formatNumber } from '../../lib/format'
import { Button, Card, EmptyState, StatusBadge, Textarea, toast } from '../../components/ui/primitives'
import { PageHeader } from '../../components/shared/PageChrome'

export function IntakeDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const settings = useTimberStore((s) => s.settings)
  const intakes = useTimberStore((s) => s.intakes)
  const suppliers = useTimberStore((s) => s.suppliers)
  const purchaseLots = useTimberStore((s) => s.purchaseLots)
  const boards = useTimberStore((s) => s.boards)
  const cutJobs = useTimberStore((s) => s.cutJobs)
  const auditLog = useTimberStore((s) => s.auditLog)
  const reviewIntake = useTimberStore((s) => s.reviewIntake)

  const [reviewNote, setReviewNote] = useState('')
  const record = intakes.find((i) => i.id === id)

  if (!record) {
    return (
      <EmptyState
        title="Log Intake Record Not Found"
        description="This log intake ID does not exist in the local workspace."
        action={<Button onClick={() => navigate('/intake')}>Back to Intake Ledger</Button>}
      />
    )
  }

  const supplier = suppliers.find((s) => s.id === record.supplierId)
  const lot = purchaseLots.find((l) => l.id === record.lotId)
  const branch = settings.branches.find((b) => b.id === record.branchId)
  const linkedBoards = boards.filter((b) => b.sourceLogId === record.id)
  const linkedJobs = cutJobs.filter((j) => j.allocatedLogIds.includes(record.id))
  const history = auditLog.filter((a) => a.entityId === record.id || a.entityRef === record.logId)
  const canApprove = can(settings.activeRole, 'intake:approve')

  return (
    <div>
      <PageHeader
        title={`${record.logId} — ${record.speciesLabel}`}
        subtitle={`Ref ${record.refId} · Revision ${record.revision} · Received ${formatDate(record.receiveDate)}`}
        breadcrumbs={[
          { label: 'Dashboard', to: '/' },
          { label: 'Supplier & Log Intake', to: '/intake' },
          { label: record.logId },
        ]}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => navigate('/intake')}>
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </Button>
            {record.status === 'approved' && (
              <Button variant="primary" size="sm" onClick={() => navigate('/cut-jobs')}>
                <Scissors className="h-3.5 w-3.5" /> Allocate to Cut Job
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Main Specifications */}
        <div className="lg:col-span-2 space-y-5">
          <Card className="p-5">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3 mb-4">
              <h2 className="text-sm font-semibold">Recorded Log Profile</h2>
              <StatusBadge status={record.status} />
            </div>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-xs sm:grid-cols-3">
              <div>
                <dt className="text-[var(--text-muted)]">Supplier Alias</dt>
                <dd className="mt-0.5 font-medium">{supplier?.alias ?? 'Unknown'}</dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Purchase Lot</dt>
                <dd className="mt-0.5 font-mono font-medium">{lot?.lotNumber ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Branch / Yard</dt>
                <dd className="mt-0.5 font-medium">{branch?.name ?? record.branchId}</dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Length × Diameter</dt>
                <dd className="mt-0.5 font-mono font-medium">
                  {record.length} × {record.diameter} {record.dimensionUnit}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Volume Formula</dt>
                <dd className="mt-0.5 font-medium capitalize">{record.volumeFormula}</dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Est. Volume</dt>
                <dd className="mt-0.5 font-semibold text-pine-700 dark:text-pine-300 tabular-nums">
                  {formatNumber(record.volumeEstimate)} {record.volumeUnit}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Rate per Unit</dt>
                <dd className="mt-0.5 tabular-nums">{formatINR(record.pricePerUnit)}</dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Purchase Value</dt>
                <dd className="mt-0.5 font-semibold tabular-nums">{formatINR(record.totalPrice)}</dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Condition Label</dt>
                <dd className="mt-0.5">{record.condition}</dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Location</dt>
                <dd className="mt-0.5">{record.location}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[var(--text-muted)]">Notes</dt>
                <dd className="mt-0.5 text-[var(--text-secondary)]">{record.notes || '—'}</dd>
              </div>
            </dl>
          </Card>

          {/* Linked Cut Jobs & Boards */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Card className="p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)] mb-3">
                Linked Cut Jobs ({linkedJobs.length})
              </h3>
              {linkedJobs.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No cut jobs allocated to this log yet.</p>
              ) : (
                <div className="space-y-2">
                  {linkedJobs.map((j) => (
                    <Link
                      key={j.id}
                      to={`/cut-jobs/${j.id}`}
                      className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] p-2.5 text-xs hover:bg-[var(--bg-surface-alt)]"
                    >
                      <span className="font-mono font-semibold">{j.jobNumber}</span>
                      <StatusBadge status={j.stage} />
                    </Link>
                  ))}
                </div>
              )}
            </Card>
            <Card className="p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)] mb-3">
                Derived Boards ({linkedBoards.length})
              </h3>
              {linkedBoards.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No boards derived from this log yet.</p>
              ) : (
                <div className="space-y-2">
                  {linkedBoards.map((b) => (
                    <Link
                      key={b.id}
                      to={`/catalogue/${b.id}`}
                      className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] p-2.5 text-xs hover:bg-[var(--bg-surface-alt)]"
                    >
                      <span className="font-mono font-semibold">{b.boardSku}</span>
                      <span className="text-[var(--text-muted)]">{b.pieceCount} pcs</span>
                    </Link>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>

        {/* Review Panel + Audit History */}
        <div className="space-y-5">
          {canApprove && (
            <Card className="p-4 space-y-3">
              <h3 className="text-sm font-semibold">Intake Review Action</h3>
              <p className="text-[11px] text-[var(--text-muted)]">
                Approving automatically posts this log into the Stock & Allocation ledger.
              </p>
              <Textarea
                rows={2}
                placeholder="Optional reviewer note..."
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    reviewIntake(record.id, 'approved', reviewNote || 'Approved from detail view')
                    toast(`Approved ${record.logId}.`)
                    setReviewNote('')
                  }}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    reviewIntake(record.id, 'held', reviewNote || 'Placed on hold')
                    toast(`Held ${record.logId}.`, 'warning')
                  }}
                >
                  <PauseCircle className="h-3.5 w-3.5" /> Hold
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    reviewIntake(record.id, 'rejected', reviewNote || 'Rejected entry')
                    toast(`Rejected ${record.logId}.`, 'error')
                  }}
                >
                  <XCircle className="h-3.5 w-3.5" /> Reject
                </Button>
              </div>
              {record.reviewerNote && (
                <div className="rounded-lg bg-[var(--bg-surface-alt)] px-3 py-2 text-[11px] text-[var(--text-secondary)]">
                  <strong>Latest note:</strong> {record.reviewerNote}
                </div>
              )}
            </Card>
          )}

          <Card className="p-4">
            <h3 className="text-sm font-semibold mb-3">Audit Timeline</h3>
            {history.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No audit events recorded yet.</p>
            ) : (
              <div className="space-y-3 text-xs">
                {history.map((h) => (
                  <div key={h.id} className="border-l-2 border-pine-600 pl-3">
                    <div className="font-medium text-[var(--text-primary)]">{h.summary}</div>
                    <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                      {h.actorName} · {formatDateTime(h.timestamp)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}
