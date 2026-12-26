import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Lock,
  Truck,
  FileText,
  Printer,
  IndianRupee,
  RotateCcw,
  XCircle,
} from 'lucide-react'
import { useTimberStore } from '../../store/useTimberStore'
import { can } from '../../lib/permissions'
import { formatDate, formatINR, formatNumber, todayISO } from '../../lib/format'
import type { PaymentEntry } from '../../types/domain'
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

export function OrderDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const settings = useTimberStore((s) => s.settings)
  const orders = useTimberStore((s) => s.orders)
  const buyers = useTimberStore((s) => s.buyers)
  const reserveOrderStock = useTimberStore((s) => s.reserveOrderStock)
  const dispatchOrder = useTimberStore((s) => s.dispatchOrder)
  const generateInvoice = useTimberStore((s) => s.generateInvoice)
  const recordPayment = useTimberStore((s) => s.recordPayment)
  const reversePayment = useTimberStore((s) => s.reversePayment)
  const processReturn = useTimberStore((s) => s.processReturn)
  const cancelOrder = useTimberStore((s) => s.cancelOrder)

  const canDispatch = can(settings.activeRole, 'order:dispatch')
  const canReturn = can(settings.activeRole, 'order:return')

  const [payModal, setPayModal] = useState(false)
  const [returnModal, setReturnModal] = useState<{ itemId: string; maxQty: number; sku: string } | null>(null)
  const [invoiceModal, setInvoiceModal] = useState(false)
  const [payForm, setPayForm] = useState({
    amount: 0,
    method: 'Bank Transfer (Demo)' as PaymentEntry['method'],
    reference: 'DEMO-REF-001',
    date: todayISO(),
    notes: '',
  })
  const [returnQty, setReturnQty] = useState(1)
  const [returnReason, setReturnReason] = useState('')

  const order = orders.find((o) => o.id === id)
  if (!order) {
    return (
      <EmptyState
        title="Order Not Found"
        description="This order record does not exist in the workspace."
        action={<Button onClick={() => navigate('/orders')}>Back to Orders</Button>}
      />
    )
  }

  const buyer = buyers.find((b) => b.id === order.buyerId)

  return (
    <div>
      <PageHeader
        title={`${order.orderNumber}${order.invoiceNumber ? ` · ${order.invoiceNumber}` : ''}`}
        subtitle={`${buyer?.alias ?? 'Buyer'} · Ordered ${formatDate(order.orderDate)} · Due ${formatDate(order.dueDate)}`}
        breadcrumbs={[
          { label: 'Dashboard', to: '/' },
          { label: 'Orders & Dispatch', to: '/orders' },
          { label: order.orderNumber },
        ]}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => navigate('/orders')}>
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </Button>
            {canDispatch && order.status === 'quote' && (
              <Button
                variant="walnut"
                size="sm"
                onClick={() => {
                  const res = reserveOrderStock(order.id)
                  if (!res.ok) return toast(res.error ?? 'Failed to reserve', 'error')
                  toast('Stock reserved atomically for this order.')
                }}
              >
                <Lock className="h-3.5 w-3.5" /> Reserve Stock
              </Button>
            )}
            {canDispatch && (order.status === 'reserved' || order.status === 'quote') && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  const res = dispatchOrder(order.id)
                  if (!res.ok) return toast(res.error ?? 'Dispatch failed', 'error')
                  toast('Order dispatched & stock deducted.')
                }}
              >
                <Truck className="h-3.5 w-3.5" /> Dispatch
              </Button>
            )}
            {!order.invoiceNumber && order.status !== 'cancelled' && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  const res = generateInvoice(order.id)
                  if (!res.ok) return toast(res.error ?? 'Failed', 'error')
                  toast('Local demo invoice generated.')
                }}
              >
                <FileText className="h-3.5 w-3.5" /> Generate Invoice
              </Button>
            )}
            {order.invoiceNumber && (
              <Button variant="outline" size="sm" onClick={() => setInvoiceModal(true)}>
                <Printer className="h-3.5 w-3.5" /> Printable Invoice
              </Button>
            )}
            {order.balanceAmount > 0 && order.status !== 'cancelled' && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setPayForm((f) => ({ ...f, amount: order.balanceAmount }))
                  setPayModal(true)
                }}
              >
                <IndianRupee className="h-3.5 w-3.5" /> Record Demo Payment
              </Button>
            )}
            {order.status !== 'dispatched' && order.status !== 'closed' && order.status !== 'cancelled' && canDispatch && (
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  const res = cancelOrder(order.id, 'Cancelled from order detail')
                  if (!res.ok) return toast(res.error ?? 'Failed', 'error')
                  toast('Order cancelled & reservations released.', 'warning')
                }}
              >
                <XCircle className="h-3.5 w-3.5" /> Cancel
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-5">
          <Card className="p-5">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3 mb-4">
              <h2 className="text-sm font-semibold">Order Line Items</h2>
              <div className="flex items-center gap-2">
                <StatusBadge status={order.status} />
                <StatusBadge status={order.paymentStatus} />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
                  <tr>
                    <th className="py-2 text-left">Board SKU</th>
                    <th className="py-2 text-left">Material / Grade</th>
                    <th className="py-2 text-right">Ord</th>
                    <th className="py-2 text-right">Deliv</th>
                    <th className="py-2 text-right">Ret</th>
                    <th className="py-2 text-right">Vol (cft)</th>
                    <th className="py-2 text-right">Line Total</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {order.items.map((item) => {
                    const returnable = item.deliveredQty - item.returnedQty
                    return (
                      <tr key={item.id}>
                        <td className="py-2.5 font-mono font-semibold">{item.boardSku}</td>
                        <td className="py-2.5">{item.materialLabel} · {item.grade}</td>
                        <td className="py-2.5 text-right tabular-nums">{item.orderedQty}</td>
                        <td className="py-2.5 text-right tabular-nums">{item.deliveredQty}</td>
                        <td className="py-2.5 text-right tabular-nums text-amber-700">{item.returnedQty}</td>
                        <td className="py-2.5 text-right tabular-nums">{formatNumber(item.volumeCft, 3)}</td>
                        <td className="py-2.5 text-right font-medium tabular-nums">{formatINR(item.lineTotal)}</td>
                        <td className="py-2.5 text-right">
                          {canReturn && returnable > 0 && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setReturnQty(1)
                                setReturnReason('')
                                setReturnModal({ itemId: item.id, maxQty: returnable, sku: item.boardSku })
                              }}
                              title="Authorise return"
                            >
                              <RotateCcw className="h-3.5 w-3.5" /> Return
                            </Button>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex flex-col items-end gap-1 border-t border-[var(--border-subtle)] pt-3 text-xs">
              <div className="flex w-56 justify-between">
                <span className="text-[var(--text-muted)]">Subtotal</span>
                <span className="tabular-nums">{formatINR(order.subtotal)}</span>
              </div>
              <div className="flex w-56 justify-between">
                <span className="text-[var(--text-muted)]">Discount</span>
                <span className="tabular-nums">−{formatINR(order.discountAmount)}</span>
              </div>
              <div className="flex w-56 justify-between text-sm font-semibold border-t border-[var(--border-subtle)] pt-1.5">
                <span>Total</span>
                <span className="tabular-nums">{formatINR(order.totalAmount)}</span>
              </div>
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold mb-3">Local Demo Payment Ledger</h2>
            {order.payments.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No payment entries recorded yet.</p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)] text-xs">
                {order.payments.map((pm) => (
                  <div key={pm.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <div className={`font-medium ${pm.reversed ? 'line-through text-[var(--text-muted)]' : ''}`}>
                        {formatINR(pm.amount)} · {pm.method}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {formatDate(pm.date)} · Ref {pm.reference} · {pm.recordedBy}
                      </div>
                    </div>
                    {!pm.reversed ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          reversePayment(order.id, pm.id)
                          toast('Payment entry reversed.', 'warning')
                        }}
                      >
                        Reverse
                      </Button>
                    ) : (
                      <StatusBadge status="reversed" />
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-5">
          <Card className="p-4 text-xs space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)] mb-2">
              Buyer Profile (Demo)
            </h3>
            <div className="text-sm font-semibold">{buyer?.alias}</div>
            <div className="text-[var(--text-muted)]">{buyer?.contactName}</div>
            <div className="text-[var(--text-muted)]">{buyer?.phone}</div>
            <div className="text-[var(--text-muted)]">{buyer?.city}, {buyer?.state}</div>
          </Card>

          <Card className="p-4 text-xs space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Balance Summary
            </h3>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Invoiced Total</span>
              <span className="font-semibold tabular-nums">{formatINR(order.totalAmount)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Paid (Demo)</span>
              <span className="font-semibold text-pine-700 tabular-nums">{formatINR(order.paidAmount)}</span>
            </div>
            <div className="flex justify-between border-t border-[var(--border-subtle)] pt-2">
              <span className="font-medium">Balance Due</span>
              <span className={`font-semibold tabular-nums ${order.balanceAmount > 0 ? 'text-red-600' : 'text-pine-700'}`}>
                {formatINR(order.balanceAmount)}
              </span>
            </div>
          </Card>
        </div>
      </div>

      {/* Payment Modal */}
      <Modal
        open={payModal}
        onClose={() => setPayModal(false)}
        title="Record Local Demo Payment"
        subtitle="Demonstration ledger entry only — no real payment gateway is called."
        maxWidth="max-w-md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPayModal(false)}>Cancel</Button>
            <Button
              variant="primary"
              onClick={() => {
                const res = recordPayment(order.id, {
                  amount: Number(payForm.amount),
                  method: payForm.method,
                  reference: payForm.reference,
                  date: payForm.date,
                  notes: payForm.notes,
                })
                if (!res.ok) return toast(res.error ?? 'Failed', 'error')
                toast(`Recorded demo payment of ${formatINR(payForm.amount)}.`)
                setPayModal(false)
              }}
            >
              Save Entry
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Amount (INR)" required>
            <Input type="number" min="1" max={order.balanceAmount} value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: Number(e.target.value) })} />
          </Field>
          <Field label="Method (Simulated)">
            <Select value={payForm.method} onChange={(e) => setPayForm({ ...payForm, method: e.target.value as PaymentEntry['method'] })}>
              <option value="Bank Transfer (Demo)">Bank Transfer (Demo)</option>
              <option value="UPI (Demo)">UPI (Demo)</option>
              <option value="Cheque (Demo)">Cheque (Demo)</option>
              <option value="Cash (Demo)">Cash (Demo)</option>
            </Select>
          </Field>
          <Field label="Reference Label">
            <Input value={payForm.reference} onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })} />
          </Field>
          <Field label="Date">
            <Input type="date" value={payForm.date} onChange={(e) => setPayForm({ ...payForm, date: e.target.value })} />
          </Field>
        </div>
      </Modal>

      {/* Authorised Return Modal */}
      <Modal
        open={Boolean(returnModal)}
        onClose={() => setReturnModal(null)}
        title={`Authorised Return — ${returnModal?.sku}`}
        subtitle="Restocks returned quantity and adjusts order balance credit."
        maxWidth="max-w-md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setReturnModal(null)}>Cancel</Button>
            <Button
              variant="primary"
              onClick={() => {
                if (!returnModal) return
                const res = processReturn(order.id, returnModal.itemId, Number(returnQty), returnReason || 'Authorised return')
                if (!res.ok) return toast(res.error ?? 'Failed', 'error')
                toast(`Processed return of ${returnQty} pcs & restocked.`)
                setReturnModal(null)
              }}
            >
              Confirm Return
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={`Return Quantity (max ${returnModal?.maxQty ?? 0})`}>
            <Input type="number" min="1" max={returnModal?.maxQty ?? 1} value={returnQty} onChange={(e) => setReturnQty(Number(e.target.value))} />
          </Field>
          <Field label="Return Reason" required>
            <Input value={returnReason} onChange={(e) => setReturnReason(e.target.value)} placeholder="e.g. Size mismatch return" />
          </Field>
        </div>
      </Modal>

      {/* Printable Invoice Modal */}
      <Modal
        open={invoiceModal}
        onClose={() => setInvoiceModal(false)}
        title={`Printable Invoice — ${order.invoiceNumber}`}
        maxWidth="max-w-2xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setInvoiceModal(false)}>Close</Button>
            <Button variant="primary" onClick={() => window.print()}>
              <Printer className="h-4 w-4" /> Print Invoice
            </Button>
          </>
        }
      >
        <div className="rounded-lg border border-[var(--border-subtle)] bg-white p-6 text-stone-900 print-surface">
          <div className="flex items-start justify-between border-b border-stone-200 pb-4">
            <div className="flex items-center gap-3">
              <img src="/logo.png" alt="Legendary One" className="h-10 w-10 object-contain" />
              <div>
                <h3 className="text-base font-bold text-[#2B1C12]">{settings.companyName}</h3>
                <p className="text-[11px] text-stone-600">{settings.address}</p>
                <p className="text-[11px] text-stone-500">Demo Label: {settings.gstinLabel}</p>
              </div>
            </div>
            <div className="text-right text-xs">
              <div className="font-bold text-[#1F4E3D] text-sm">DEMO INVOICE</div>
              <div className="font-mono">{order.invoiceNumber}</div>
              <div className="text-stone-500">Date: {formatDate(order.invoiceDate)}</div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-4 text-xs">
            <div>
              <div className="font-semibold text-stone-500 uppercase text-[10px]">Bill To</div>
              <div className="font-semibold mt-0.5">{buyer?.alias}</div>
              <div>{buyer?.contactName}</div>
              <div>{buyer?.city}, {buyer?.state}</div>
            </div>
            <div className="text-right">
              <div className="font-semibold text-stone-500 uppercase text-[10px]">Order Ref</div>
              <div className="font-mono mt-0.5">{order.orderNumber}</div>
              <div>Due: {formatDate(order.dueDate)}</div>
            </div>
          </div>

          <table className="mt-5 w-full text-xs border-collapse">
            <thead>
              <tr className="border-y border-stone-300 bg-stone-50 text-left">
                <th className="py-2 px-2">SKU</th>
                <th className="py-2 px-2">Description</th>
                <th className="py-2 px-2 text-right">Qty</th>
                <th className="py-2 px-2 text-right">Vol (cft)</th>
                <th className="py-2 px-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item) => (
                <tr key={item.id} className="border-b border-stone-200">
                  <td className="py-2 px-2 font-mono">{item.boardSku}</td>
                  <td className="py-2 px-2">{item.materialLabel} ({item.grade})</td>
                  <td className="py-2 px-2 text-right tabular-nums">{item.orderedQty - item.returnedQty}</td>
                  <td className="py-2 px-2 text-right tabular-nums">{formatNumber(item.volumeCft, 3)}</td>
                  <td className="py-2 px-2 text-right tabular-nums">{formatINR(item.lineTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-4 flex justify-end text-xs">
            <div className="w-56 space-y-1">
              <div className="flex justify-between"><span>Total:</span><strong>{formatINR(order.totalAmount)}</strong></div>
              <div className="flex justify-between"><span>Paid:</span><span>{formatINR(order.paidAmount)}</span></div>
              <div className="flex justify-between border-t border-stone-300 pt-1 text-sm font-bold">
                <span>Balance Due:</span><span>{formatINR(order.balanceAmount)}</span>
              </div>
            </div>
          </div>

          <div className="mt-6 border-t border-stone-200 pt-3 text-[10px] text-stone-500 flex justify-between">
            <span>{settings.invoiceFooterNote}</span>
            <span className="font-medium shrink-0 ml-4">Powered by Legendary One</span>
          </div>
        </div>
      </Modal>
    </div>
  )
}
