import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Eye, Download, AlertTriangle } from 'lucide-react'
import { useTimberStore } from '../../store/useTimberStore'
import { can } from '../../lib/permissions'
import { calculateLineTotal } from '../../lib/calculations'
import { exportToCSV, exportToExcel } from '../../lib/exports'
import { formatDate, formatINR, isOverdue, todayISO } from '../../lib/format'
import type { OrderRecord } from '../../types/domain'
import {
  Button,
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

export function OrdersPage() {
  const navigate = useNavigate()
  const settings = useTimberStore((s) => s.settings)
  const orders = useTimberStore((s) => s.orders)
  const buyers = useTimberStore((s) => s.buyers)
  const boards = useTimberStore((s) => s.boards)
  const addOrder = useTimberStore((s) => s.addOrder)

  const canWrite = can(settings.activeRole, 'order:write')
  const canExport = can(settings.activeRole, 'reports:export')

  const [statusFilter, setStatusFilter] = useState('all')
  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState({
    orderNumber: `ORD-2026-0${505 + orders.length}`,
    buyerId: buyers[0]?.id ?? '',
    branchId: settings.defaultBranchId,
    boardId: boards.find((b) => !b.archived && b.status === 'available')?.id ?? boards[0]?.id ?? '',
    orderedQty: 5,
    discountAmount: 0,
    dueDate: todayISO(),
    notes: '',
  })

  const filtered = useMemo(
    () =>
      orders.filter((o) => {
        if (o.archived) return false
        if (statusFilter !== 'all' && o.status !== statusFilter) return false
        return true
      }),
    [orders, statusFilter],
  )

  const getBuyerName = (id: string) => buyers.find((b) => b.id === id)?.alias ?? 'Unknown'
  const selectedBoard = boards.find((b) => b.id === form.boardId)
  const estVol = selectedBoard && selectedBoard.pieceCount > 0
    ? (selectedBoard.volumeCft / selectedBoard.pieceCount) * form.orderedQty
    : 0
  const estSubtotal = selectedBoard
    ? calculateLineTotal({
        qty: form.orderedQty,
        unitPrice: selectedBoard.unitPrice,
        pricingBasis: selectedBoard.pricingBasis,
        volumeCft: estVol,
      })
    : 0
  const estTotal = Math.max(0, estSubtotal - form.discountAmount)

  const columns: ColumnDef<OrderRecord>[] = [
    {
      key: 'orderNumber',
      header: 'Order #',
      sortable: true,
      sortValue: (o) => o.orderNumber,
      render: (o) => (
        <div className="flex items-center gap-1.5">
          <span className="font-mono font-semibold text-walnut-800 dark:text-walnut-200">{o.orderNumber}</span>
          {isOverdue(o.dueDate, o.status) && (
            <AlertTriangle className="h-3.5 w-3.5 text-red-600" />
          )}
        </div>
      ),
    },
    {
      key: 'buyer',
      header: 'Buyer Alias',
      sortable: true,
      sortValue: (o) => getBuyerName(o.buyerId),
      render: (o) => <span className="font-medium">{getBuyerName(o.buyerId)}</span>,
    },
    {
      key: 'items',
      header: 'Item Summary',
      render: (o) => (
        <span className="text-[11px]">
          {o.items[0]?.boardSku ?? '—'}
          {o.items.length > 1 ? ` +${o.items.length - 1}` : ''}
        </span>
      ),
    },
    {
      key: 'qty',
      header: 'Ord / Deliv',
      align: 'right',
      render: (o) => {
        const ord = o.items.reduce((s, i) => s + i.orderedQty, 0)
        const del = o.items.reduce((s, i) => s + i.deliveredQty, 0)
        return <span className="tabular-nums">{ord} / {del}</span>
      },
    },
    {
      key: 'total',
      header: 'Total (INR)',
      sortable: true,
      align: 'right',
      sortValue: (o) => o.totalAmount,
      render: (o) => <span className="font-medium tabular-nums">{formatINR(o.totalAmount)}</span>,
    },
    {
      key: 'balance',
      header: 'Balance Due',
      sortable: true,
      align: 'right',
      sortValue: (o) => o.balanceAmount,
      render: (o) => (
        <span className={`tabular-nums font-medium ${o.balanceAmount > 0 ? 'text-red-600' : 'text-pine-700'}`}>
          {formatINR(o.balanceAmount)}
        </span>
      ),
    },
    {
      key: 'dueDate',
      header: 'Due Date',
      sortable: true,
      sortValue: (o) => o.dueDate,
      render: (o) => (
        <span className={isOverdue(o.dueDate, o.status) ? 'font-semibold text-red-600' : 'text-[var(--text-muted)]'}>
          {formatDate(o.dueDate)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      sortValue: (o) => o.status,
      render: (o) => <StatusBadge status={o.status} />,
    },
    {
      key: 'payment',
      header: 'Payment',
      render: (o) => <StatusBadge status={o.paymentStatus} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (o) => (
        <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); navigate(`/orders/${o.id}`) }}>
          <Eye className="h-3.5 w-3.5" />
        </Button>
      ),
    },
  ]

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedBoard) return toast('Select a board item', 'error')
    if (form.orderedQty <= 0) return toast('Quantity must be positive', 'error')

    const res = addOrder({
      orderNumber: form.orderNumber.trim().toUpperCase(),
      buyerId: form.buyerId,
      branchId: form.branchId,
      items: [
        {
          id: `OI-${Date.now()}`,
          boardId: selectedBoard.id,
          boardSku: selectedBoard.boardSku,
          materialLabel: selectedBoard.materialLabel,
          grade: selectedBoard.grade,
          orderedQty: Number(form.orderedQty),
          deliveredQty: 0,
          returnedQty: 0,
          unitPrice: selectedBoard.unitPrice,
          pricingBasis: selectedBoard.pricingBasis,
          volumeCft: Number(estVol.toFixed(3)),
          lineTotal: estSubtotal,
        },
      ],
      orderDate: todayISO(),
      dueDate: form.dueDate,
      subtotal: estSubtotal,
      discountAmount: Number(form.discountAmount),
      totalAmount: estTotal,
      paidAmount: 0,
      balanceAmount: estTotal,
      paymentStatus: 'unpaid',
      payments: [],
      status: 'quote',
      notes: form.notes,
    })
    if (!res.ok) return toast(res.error ?? 'Failed to create order', 'error')
    toast(`Created order ${form.orderNumber}.`)
    setModalOpen(false)
    navigate(`/orders/${res.id}`)
  }

  return (
    <div>
      <PageHeader
        title="Orders & Dispatch"
        subtitle="Quote, reserve stock atomically, dispatch, invoice locally, record demo payments, and process authorised returns."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Orders & Dispatch' }]}
        actions={
          <>
            {canExport && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    exportToCSV(
                      'leo-timbertrack-orders',
                      ['Order #', 'Buyer', 'Total INR', 'Paid INR', 'Balance INR', 'Due Date', 'Status', 'Payment', 'Invoice'],
                      filtered.map((o) => [o.orderNumber, getBuyerName(o.buyerId), o.totalAmount, o.paidAmount, o.balanceAmount, o.dueDate, o.status, o.paymentStatus, o.invoiceNumber ?? '']),
                    )
                    toast('Orders CSV exported.')
                  }}
                >
                  <Download className="h-3.5 w-3.5" /> CSV
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    exportToExcel(
                      'leo-timbertrack-orders',
                      'Orders',
                      ['Order #', 'Buyer', 'Total INR', 'Paid INR', 'Balance INR', 'Due Date', 'Status', 'Payment', 'Invoice'],
                      filtered.map((o) => [o.orderNumber, getBuyerName(o.buyerId), o.totalAmount, o.paidAmount, o.balanceAmount, o.dueDate, o.status, o.paymentStatus, o.invoiceNumber ?? '']),
                    )
                    toast('Orders Excel exported.')
                  }}
                >
                  <Download className="h-3.5 w-3.5" /> Excel
                </Button>
              </>
            )}
            {canWrite && (
              <Button variant="primary" size="md" onClick={() => setModalOpen(true)}>
                <Plus className="h-4 w-4" /> New Order
              </Button>
            )}
          </>
        }
      />

      <DataTable
        data={filtered}
        columns={columns}
        searchPlaceholder="Search order #, buyer, SKU, invoice..."
        searchFilter={(o, q) =>
          o.orderNumber.toLowerCase().includes(q) ||
          getBuyerName(o.buyerId).toLowerCase().includes(q) ||
          (o.invoiceNumber?.toLowerCase().includes(q) ?? false) ||
          o.items.some((i) => i.boardSku.toLowerCase().includes(q))
        }
        onRowClick={(o) => navigate(`/orders/${o.id}`)}
        toolbarExtra={
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-40 h-8.5 text-xs">
            <option value="all">All Statuses</option>
            <option value="quote">Quote</option>
            <option value="reserved">Reserved</option>
            <option value="dispatched">Dispatched</option>
            <option value="invoiced">Invoiced</option>
            <option value="closed">Closed</option>
            <option value="cancelled">Cancelled</option>
          </Select>
        }
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create Customer Order / Quote"
        subtitle="Creates a quote record; reserve stock from the order detail view."
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleCreate}>Create Order</Button>
          </>
        }
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Field label="Order Number" required>
              <Input value={form.orderNumber} onChange={(e) => setForm({ ...form, orderNumber: e.target.value })} />
            </Field>
            <Field label="Buyer Alias" required>
              <Select value={form.buyerId} onChange={(e) => setForm({ ...form, buyerId: e.target.value })}>
                {buyers.map((b) => (
                  <option key={b.id} value={b.id}>{b.alias} ({b.city})</option>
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
            <Field label="Due Date" required>
              <Input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
            </Field>
          </div>
          <Field label="Board Catalogue Item" required>
            <Select value={form.boardId} onChange={(e) => setForm({ ...form, boardId: e.target.value })}>
              {boards.filter((b) => !b.archived).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.boardSku} — {b.materialLabel} ({b.grade}) · {formatINR(b.unitPrice)}/{b.pricingBasis === 'per_cft' ? 'cft' : 'pc'}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3.5">
            <Field label="Quantity (Pieces)" required>
              <Input type="number" min="1" value={form.orderedQty} onChange={(e) => setForm({ ...form, orderedQty: Number(e.target.value) })} />
            </Field>
            <Field label="Discount (INR)">
              <Input type="number" min="0" value={form.discountAmount} onChange={(e) => setForm({ ...form, discountAmount: Number(e.target.value) })} />
            </Field>
          </div>
          <div className="flex flex-wrap items-center justify-between rounded-lg bg-pine-50 px-3.5 py-2.5 text-xs text-pine-900 dark:bg-pine-950/50 dark:text-pine-100">
            <span>Est. Volume: <strong className="tabular-nums">{estVol.toFixed(3)} cft</strong></span>
            <span>Order Total: <strong className="tabular-nums">{formatINR(estTotal)}</strong></span>
          </div>
          <Field label="Notes">
            <Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
        </form>
      </Modal>
    </div>
  )
}
