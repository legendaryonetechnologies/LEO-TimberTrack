import { useMemo, useState } from 'react'
import {
  ArrowRightLeft,
  Lock,
  Unlock,
  SlidersHorizontal,
  CheckCircle2,
  XCircle,
  Download,
} from 'lucide-react'
import { useTimberStore } from '../../store/useTimberStore'
import { can } from '../../lib/permissions'
import { exportToCSV } from '../../lib/exports'
import { formatDate, formatDateTime, formatNumber } from '../../lib/format'
import type { StockAllocationRecord, StockMovement } from '../../types/domain'
import {
  Button,
  Field,
  Input,
  Modal,
  Select,
  StatusBadge,
  Tabs,
  toast,
} from '../../components/ui/primitives'
import { DataTable, type ColumnDef } from '../../components/shared/DataTable'
import { MetricCard, PageHeader } from '../../components/shared/PageChrome'

export function StockPage() {
  const settings = useTimberStore((s) => s.settings)
  const stockItems = useTimberStore((s) => s.stockItems)
  const stockMovements = useTimberStore((s) => s.stockMovements)
  const orders = useTimberStore((s) => s.orders)
  const reserveStock = useTimberStore((s) => s.reserveStock)
  const releaseStock = useTimberStore((s) => s.releaseStock)
  const transferStock = useTimberStore((s) => s.transferStock)
  const adjustStock = useTimberStore((s) => s.adjustStock)
  const approveStockAdjustment = useTimberStore((s) => s.approveStockAdjustment)

  const canWrite = can(settings.activeRole, 'stock:write')
  const canApproveAdj = can(settings.activeRole, 'stock:approve_adjustment')

  const [tab, setTab] = useState<'balances' | 'movements' | 'approvals'>('balances')
  const [typeFilter, setTypeFilter] = useState('all')
  const [actionModal, setActionModal] = useState<{
    mode: 'reserve' | 'release' | 'transfer' | 'adjust'
    item: StockAllocationRecord
  } | null>(null)
  const [qty, setQty] = useState(1)
  const [orderId, setOrderId] = useState('')
  const [toLocation, setToLocation] = useState('')
  const [reason, setReason] = useState('')

  const totals = useMemo(() => {
    const availVol = stockItems.reduce(
      (sum, st) => sum + (st.totalQty > 0 ? (st.volumeCft * st.availableQty) / st.totalQty : 0),
      0,
    )
    const resVol = stockItems.reduce((sum, st) => sum + st.reservedVolumeCft, 0)
    const pendingAdj = stockItems.filter((st) => st.adjustmentStatus === 'pending_approval').length
    return { availVol, resVol, pendingAdj, skus: stockItems.length }
  }, [stockItems])

  const filteredStock = useMemo(
    () =>
      stockItems.filter((st) => {
        if (tab === 'approvals' && st.adjustmentStatus !== 'pending_approval') return false
        if (typeFilter !== 'all' && st.itemType !== typeFilter) return false
        return true
      }),
    [stockItems, tab, typeFilter],
  )

  const getOrderLabel = (id?: string) => (id ? orders.find((o) => o.id === id)?.orderNumber ?? id : '—')

  const columns: ColumnDef<StockAllocationRecord>[] = [
    {
      key: 'refId',
      header: 'Ref ID',
      sortable: true,
      sortValue: (r) => r.refId,
      render: (r) => <span className="font-mono text-[11px] text-[var(--text-muted)]">{r.refId}</span>,
    },
    {
      key: 'itemRefLabel',
      header: 'Log / Board SKU',
      sortable: true,
      sortValue: (r) => r.itemRefLabel,
      render: (r) => (
        <div className="flex items-center gap-1.5">
          <span className="font-mono font-semibold text-walnut-800 dark:text-walnut-200">
            {r.itemRefLabel}
          </span>
          <span className="rounded bg-[var(--badge-cream-bg)] px-1 py-0.5 text-[9px] uppercase text-[var(--text-muted)]">
            {r.itemType}
          </span>
        </div>
      ),
    },
    {
      key: 'available',
      header: 'Available',
      sortable: true,
      align: 'right',
      sortValue: (r) => r.availableQty,
      render: (r) => (
        <span className="font-semibold text-pine-700 dark:text-pine-300 tabular-nums">
          {r.availableQty} {r.unitLabel}
        </span>
      ),
    },
    {
      key: 'reserved',
      header: 'Reserved',
      sortable: true,
      align: 'right',
      sortValue: (r) => r.reservedQty,
      render: (r) => (
        <span className="tabular-nums text-walnut-700 dark:text-walnut-300">
          {r.reservedQty} {r.unitLabel}
        </span>
      ),
    },
    {
      key: 'volume',
      header: 'Vol (cft)',
      sortable: true,
      align: 'right',
      sortValue: (r) => r.volumeCft,
      render: (r) => <span className="tabular-nums">{formatNumber(r.volumeCft, 2)}</span>,
    },
    {
      key: 'location',
      header: 'Location',
      sortable: true,
      sortValue: (r) => r.location,
      render: (r) => <span>{r.location}</span>,
    },
    {
      key: 'order',
      header: 'Order Ref',
      render: (r) => <span className="font-mono text-[11px]">{getOrderLabel(r.orderId)}</span>,
    },
    {
      key: 'adjustmentStatus',
      header: 'Status',
      sortable: true,
      sortValue: (r) => r.adjustmentStatus,
      render: (r) => <StatusBadge status={r.adjustmentStatus} />,
    },
    {
      key: 'lastEventDate',
      header: 'Last Event',
      sortable: true,
      sortValue: (r) => r.lastEventDate,
      defaultHidden: true,
      render: (r) => <span className="text-[var(--text-muted)]">{formatDate(r.lastEventDate)}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          {canApproveAdj && r.adjustmentStatus === 'pending_approval' && (
            <>
              <Button
                variant="ghost"
                size="sm"
                title="Approve adjustment"
                onClick={() => {
                  approveStockAdjustment(r.id, true)
                  toast(`Adjustment approved for ${r.itemRefLabel}.`)
                }}
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-pine-700" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                title="Reject adjustment"
                onClick={() => {
                  approveStockAdjustment(r.id, false)
                  toast(`Adjustment rejected for ${r.itemRefLabel}.`, 'warning')
                }}
              >
                <XCircle className="h-3.5 w-3.5 text-red-600" />
              </Button>
            </>
          )}
          {canWrite && (
            <>
              <Button
                variant="ghost"
                size="sm"
                title="Reserve stock"
                disabled={r.availableQty <= 0}
                onClick={() => {
                  setQty(1)
                  setOrderId(orders[0]?.id ?? '')
                  setReason('')
                  setActionModal({ mode: 'reserve', item: r })
                }}
              >
                <Lock className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                title="Release reservation"
                disabled={r.reservedQty <= 0}
                onClick={() => {
                  setQty(Math.min(1, r.reservedQty))
                  setReason('')
                  setActionModal({ mode: 'release', item: r })
                }}
              >
                <Unlock className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                title="Transfer location"
                onClick={() => {
                  setToLocation(settings.dictionaries.locations[0] ?? '')
                  setReason('')
                  setActionModal({ mode: 'transfer', item: r })
                }}
              >
                <ArrowRightLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                title="Stock adjustment"
                onClick={() => {
                  setQty(-1)
                  setReason('')
                  setActionModal({ mode: 'adjust', item: r })
                }}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
              </Button>
            </>
          )}
        </div>
      ),
    },
  ]

  const moveColumns: ColumnDef<StockMovement>[] = [
    {
      key: 'timestamp',
      header: 'Timestamp',
      sortable: true,
      sortValue: (m) => m.timestamp,
      render: (m) => <span className="text-[var(--text-muted)]">{formatDateTime(m.timestamp)}</span>,
    },
    {
      key: 'item',
      header: 'Item Ref',
      render: (m) => <span className="font-mono font-semibold">{m.itemRefLabel}</span>,
    },
    {
      key: 'type',
      header: 'Movement',
      render: (m) => <StatusBadge status={m.movementType} />,
    },
    {
      key: 'delta',
      header: 'Qty Delta',
      align: 'right',
      render: (m) => (
        <span className={`font-semibold tabular-nums ${m.quantityDelta < 0 ? 'text-red-600' : m.quantityDelta > 0 ? 'text-pine-700' : ''}`}>
          {m.quantityDelta > 0 ? '+' : ''}
          {m.quantityDelta}
        </span>
      ),
    },
    {
      key: 'reason',
      header: 'Reason / Note',
      render: (m) => <span className="text-[var(--text-secondary)]">{m.reason}</span>,
    },
    {
      key: 'actor',
      header: 'Recorded By',
      render: (m) => <span>{m.actorName}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (m) => <StatusBadge status={m.status} />,
    },
  ]

  const submitAction = () => {
    if (!actionModal) return
    const { mode, item } = actionModal
    let res: { ok: boolean; error?: string } = { ok: false, error: 'Unknown action' }
    if (mode === 'reserve') res = reserveStock(item.id, Number(qty), orderId, reason || 'Manual reservation')
    if (mode === 'release') res = releaseStock(item.id, Number(qty), reason || 'Manual release')
    if (mode === 'transfer') res = transferStock(item.id, toLocation, reason || 'Bay transfer')
    if (mode === 'adjust') res = adjustStock(item.id, Number(qty), reason || 'Manual count adjustment')
    if (!res.ok) return toast(res.error ?? 'Action failed', 'error')
    toast(`Stock ${mode} applied to ${item.itemRefLabel}.`)
    setActionModal(null)
  }

  return (
    <div>
      <PageHeader
        title="Stock & Allocation"
        subtitle="Safe reserve, release, bay transfer, and adjustment approval ledger. Overselling and negative balances are blocked."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Stock & Allocation' }]}
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              exportToCSV(
                'leo-timbertrack-stock',
                ['Ref ID', 'Type', 'Item Ref', 'Total', 'Available', 'Reserved', 'Unit', 'Vol cft', 'Location', 'Status'],
                stockItems.map((st) => [st.refId, st.itemType, st.itemRefLabel, st.totalQty, st.availableQty, st.reservedQty, st.unitLabel, st.volumeCft, st.location, st.adjustmentStatus]),
              )
              toast('Stock balance CSV exported.')
            }}
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </Button>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <MetricCard label="Tracked SKUs / Logs" value={String(totals.skus)} tone="default" />
        <MetricCard label="Available Volume" value={`${formatNumber(totals.availVol, 1)} cft`} tone="pine" />
        <MetricCard label="Reserved Volume" value={`${formatNumber(totals.resVol, 1)} cft`} tone="walnut" />
        <MetricCard label="Pending Adjustments" value={String(totals.pendingAdj)} tone={totals.pendingAdj > 0 ? 'amber' : 'pine'} />
      </div>

      <div className="mb-4">
        <Tabs
          tabs={[
            { id: 'balances', label: 'Stock Balances', count: stockItems.length },
            { id: 'movements', label: 'Movement History', count: stockMovements.length },
            { id: 'approvals', label: 'Adjustment Queue', count: totals.pendingAdj },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>

      {tab === 'movements' ? (
        <DataTable
          data={stockMovements}
          columns={moveColumns}
          searchPlaceholder="Search movements by SKU, reason, actor..."
          searchFilter={(m, q) =>
            m.itemRefLabel.toLowerCase().includes(q) ||
            m.reason.toLowerCase().includes(q) ||
            m.actorName.toLowerCase().includes(q)
          }
        />
      ) : (
        <DataTable
          data={filteredStock}
          columns={columns}
          searchPlaceholder="Search log ID, SKU, location..."
          searchFilter={(r, q) =>
            r.itemRefLabel.toLowerCase().includes(q) ||
            r.refId.toLowerCase().includes(q) ||
            r.location.toLowerCase().includes(q)
          }
          toolbarExtra={
            <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="w-32 h-8.5 text-xs">
              <option value="all">All Types</option>
              <option value="board">Boards</option>
              <option value="log">Logs</option>
            </Select>
          }
        />
      )}

      <Modal
        open={Boolean(actionModal)}
        onClose={() => setActionModal(null)}
        title={
          actionModal
            ? `${actionModal.mode.charAt(0).toUpperCase() + actionModal.mode.slice(1)} Stock — ${actionModal.item.itemRefLabel}`
            : ''
        }
        subtitle={
          actionModal
            ? `Current: ${actionModal.item.availableQty} available · ${actionModal.item.reservedQty} reserved (${actionModal.item.location})`
            : ''
        }
        maxWidth="max-w-md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setActionModal(null)}>Cancel</Button>
            <Button variant="primary" onClick={submitAction}>Apply Action</Button>
          </>
        }
      >
        {actionModal && (
          <div className="space-y-3.5">
            {actionModal.mode === 'transfer' ? (
              <Field label="Destination Location" required>
                <Select value={toLocation} onChange={(e) => setToLocation(e.target.value)}>
                  {settings.dictionaries.locations.map((loc) => (
                    <option key={loc} value={loc}>{loc}</option>
                  ))}
                </Select>
              </Field>
            ) : (
              <Field
                label={actionModal.mode === 'adjust' ? 'Quantity Delta (+/-)' : 'Quantity'}
                required
              >
                <Input
                  type="number"
                  value={qty}
                  onChange={(e) => setQty(Number(e.target.value))}
                />
              </Field>
            )}
            {actionModal.mode === 'reserve' && (
              <Field label="Linked Order (Optional)">
                <Select value={orderId} onChange={(e) => setOrderId(e.target.value)}>
                  <option value="">General Reservation</option>
                  {orders.filter((o) => o.status !== 'cancelled').map((o) => (
                    <option key={o.id} value={o.id}>{o.orderNumber}</option>
                  ))}
                </Select>
              </Field>
            )}
            <Field label="Reason / Note" required>
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Enter operational reason..."
              />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  )
}
