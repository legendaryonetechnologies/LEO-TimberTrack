import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useTimberStore } from '../../store/useTimberStore'
import { formatDate, formatINR, formatNumber } from '../../lib/format'
import { Button, Card, EmptyState, StatusBadge } from '../../components/ui/primitives'
import { PageHeader } from '../../components/shared/PageChrome'

export function CatalogueDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const boards = useTimberStore((s) => s.boards)
  const intakes = useTimberStore((s) => s.intakes)
  const cutJobs = useTimberStore((s) => s.cutJobs)
  const stockItems = useTimberStore((s) => s.stockItems)
  const orders = useTimberStore((s) => s.orders)

  const board = boards.find((b) => b.id === id)
  if (!board) {
    return (
      <EmptyState
        title="Board SKU Not Found"
        description="This board catalogue record does not exist."
        action={<Button onClick={() => navigate('/catalogue')}>Back to Catalogue</Button>}
      />
    )
  }

  const sourceLog = intakes.find((i) => i.id === board.sourceLogId)
  const sourceJob = cutJobs.find((c) => c.id === board.sourceCutJobId)
  const stock = stockItems.find((st) => st.itemType === 'board' && st.itemId === board.id)
  const linkedOrders = orders.filter((o) => o.items.some((i) => i.boardId === board.id))

  return (
    <div>
      <PageHeader
        title={`${board.boardSku} — ${board.materialLabel}`}
        subtitle={`Ref ${board.refId} · Grade ${board.grade} · Revision ${board.revision}`}
        breadcrumbs={[
          { label: 'Dashboard', to: '/' },
          { label: 'Catalogue', to: '/catalogue' },
          { label: board.boardSku },
        ]}
        actions={
          <Button variant="secondary" size="sm" onClick={() => navigate('/catalogue')}>
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3 mb-4">
            <h2 className="text-sm font-semibold">Dimension & Pricing Ledger</h2>
            <StatusBadge status={board.status} />
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-xs sm:grid-cols-3">
            <div>
              <dt className="text-[var(--text-muted)]">Dimensions (L × W × T)</dt>
              <dd className="mt-0.5 font-mono font-semibold">
                {board.length} × {board.width} × {board.thickness} {board.dimensionUnit}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Piece Count</dt>
              <dd className="mt-0.5 font-semibold tabular-nums">{board.pieceCount} pcs</dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Total Volume</dt>
              <dd className="mt-0.5 font-semibold text-pine-700 dark:text-pine-300 tabular-nums">
                {formatNumber(board.volumeCft, 3)} cft
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Unit Price</dt>
              <dd className="mt-0.5 font-semibold tabular-nums">
                {formatINR(board.unitPrice)} / {board.pricingBasis === 'per_cft' ? 'cft' : 'pc'}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Yard Location</dt>
              <dd className="mt-0.5">{board.location}</dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Last Updated</dt>
              <dd className="mt-0.5">{formatDate(board.updatedAt)}</dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Source Log</dt>
              <dd className="mt-0.5">
                {sourceLog ? (
                  <Link to={`/intake/${sourceLog.id}`} className="font-mono text-pine-700 hover:underline">
                    {sourceLog.logId}
                  </Link>
                ) : (
                  '—'
                )}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Source Cut Job</dt>
              <dd className="mt-0.5">
                {sourceJob ? (
                  <Link to={`/cut-jobs/${sourceJob.id}`} className="font-mono text-pine-700 hover:underline">
                    {sourceJob.jobNumber}
                  </Link>
                ) : (
                  '—'
                )}
              </dd>
            </div>
            <div className="col-span-2 sm:col-span-3">
              <dt className="text-[var(--text-muted)]">Notes</dt>
              <dd className="mt-0.5 text-[var(--text-secondary)]">{board.notes || '—'}</dd>
            </div>
          </dl>
        </Card>

        <div className="space-y-5">
          <Card className="p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)] mb-3">
              Current Stock Balance
            </h3>
            {stock ? (
              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Total Qty</span>
                  <span className="font-semibold tabular-nums">{stock.totalQty} {stock.unitLabel}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Available</span>
                  <span className="font-semibold text-pine-700 tabular-nums">{stock.availableQty} {stock.unitLabel}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Reserved</span>
                  <span className="font-semibold text-walnut-700 tabular-nums">{stock.reservedQty} {stock.unitLabel}</span>
                </div>
                <Button variant="outline" size="sm" className="w-full mt-2" onClick={() => navigate('/stock')}>
                  Manage in Stock Ledger
                </Button>
              </div>
            ) : (
              <p className="text-xs text-[var(--text-muted)]">No stock record linked.</p>
            )}
          </Card>

          <Card className="p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)] mb-3">
              Linked Orders ({linkedOrders.length})
            </h3>
            {linkedOrders.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">Not linked to any order yet.</p>
            ) : (
              <div className="space-y-2">
                {linkedOrders.map((o) => (
                  <Link
                    key={o.id}
                    to={`/orders/${o.id}`}
                    className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] p-2.5 text-xs hover:bg-[var(--bg-surface-alt)]"
                  >
                    <span className="font-mono font-semibold">{o.orderNumber}</span>
                    <StatusBadge status={o.status} />
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}
