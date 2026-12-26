import React, { useMemo, useState } from 'react'
import { Plus, Download, FileSpreadsheet } from 'lucide-react'
import { useTimberStore } from '../../store/useTimberStore'
import { can } from '../../lib/permissions'
import { exportToCSV, exportToExcel, exportToPDF } from '../../lib/exports'
import { formatDate, formatINR, formatNumber, todayISO } from '../../lib/format'
import type { CostStatus, LotCostRecord } from '../../types/domain'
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
import { MetricCard, PageHeader } from '../../components/shared/PageChrome'

export function CostsPage() {
  const settings = useTimberStore((s) => s.settings)
  const costs = useTimberStore((s) => s.costs)
  const purchaseLots = useTimberStore((s) => s.purchaseLots)
  const addCost = useTimberStore((s) => s.addCost)
  const updateCost = useTimberStore((s) => s.updateCost)

  const canWrite = can(settings.activeRole, 'cost:write')
  const canExport = can(settings.activeRole, 'reports:export')

  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState({
    lotId: purchaseLots[0]?.id ?? '',
    branchId: settings.defaultBranchId,
    purchaseCost: 45000,
    labourCostInput: 4500,
    handlingCostInput: 2000,
    otherCostInput: 500,
    inputVolumeCft: 24,
    outputEstimateCft: 18,
    wastageCategory: settings.dictionaries.wastageTags[0] ?? 'Normal Trim / Saw Kerf',
    invoiceAmount: 62000,
    paidAmount: 40000,
    status: 'draft' as CostStatus,
    recordedDate: todayISO(),
    notes: '',
  })

  const activeCosts = useMemo(() => costs.filter((c) => !c.archived), [costs])
  const getLotNum = (id: string) => purchaseLots.find((l) => l.id === id)?.lotNumber ?? id

  const summary = useMemo(() => {
    const totalCost = activeCosts.reduce((s, c) => s + c.totalCost, 0)
    const totalInv = activeCosts.reduce((s, c) => s + c.invoiceAmount, 0)
    const totalMargin = totalInv - totalCost
    const totalBal = activeCosts.reduce((s, c) => s + c.balanceAmount, 0)
    const avgMarginPct = totalInv > 0 ? (totalMargin / totalInv) * 100 : 0
    return { totalCost, totalInv, totalMargin, totalBal, avgMarginPct }
  }, [activeCosts])

  const columns: ColumnDef<LotCostRecord>[] = [
    {
      key: 'refId',
      header: 'Ref ID',
      sortable: true,
      sortValue: (c) => c.refId,
      render: (c) => <span className="font-mono text-[11px] text-[var(--text-muted)]">{c.refId}</span>,
    },
    {
      key: 'lot',
      header: 'Purchase Lot',
      sortable: true,
      sortValue: (c) => getLotNum(c.lotId),
      render: (c) => <span className="font-mono font-semibold">{getLotNum(c.lotId)}</span>,
    },
    {
      key: 'purchaseCost',
      header: 'Purchase',
      align: 'right',
      render: (c) => <span className="tabular-nums">{formatINR(c.purchaseCost)}</span>,
    },
    {
      key: 'labour',
      header: 'Labour / Input',
      align: 'right',
      render: (c) => <span className="tabular-nums">{formatINR(c.labourCostInput + c.handlingCostInput + c.otherCostInput)}</span>,
    },
    {
      key: 'totalCost',
      header: 'Total Cost',
      align: 'right',
      sortable: true,
      sortValue: (c) => c.totalCost,
      render: (c) => <span className="font-medium tabular-nums">{formatINR(c.totalCost)}</span>,
    },
    {
      key: 'wastage',
      header: 'Wastage Tag',
      render: (c) => <span className="text-[11px]">{c.wastageCategory}</span>,
    },
    {
      key: 'invoice',
      header: 'Invoice Amt',
      align: 'right',
      sortable: true,
      sortValue: (c) => c.invoiceAmount,
      render: (c) => <span className="tabular-nums font-medium">{formatINR(c.invoiceAmount)}</span>,
    },
    {
      key: 'margin',
      header: 'Est. Margin',
      align: 'right',
      sortable: true,
      sortValue: (c) => c.estimatedMargin,
      render: (c) => (
        <span className={`font-semibold tabular-nums ${c.estimatedMargin >= 0 ? 'text-pine-700' : 'text-red-600'}`}>
          {formatINR(c.estimatedMargin)} ({formatNumber(c.estimatedMarginPct, 1)}%)
        </span>
      ),
    },
    {
      key: 'balance',
      header: 'Balance',
      align: 'right',
      render: (c) => <span className="tabular-nums">{formatINR(c.balanceAmount)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      sortValue: (c) => c.status,
      render: (c) => (
        <div onClick={(e) => e.stopPropagation()}>
          {canWrite ? (
            <Select
              value={c.status}
              onChange={(e) => {
                updateCost(c.id, { status: e.target.value as CostStatus })
                toast(`Updated ${c.refId} status to ${e.target.value}.`)
              }}
              className="h-7 text-[11px] w-28"
            >
              <option value="draft">Draft</option>
              <option value="posted">Posted</option>
              <option value="reconciled">Reconciled</option>
              <option value="voided">Voided</option>
            </Select>
          ) : (
            <StatusBadge status={c.status} />
          )}
        </div>
      ),
    },
    {
      key: 'date',
      header: 'Date',
      defaultHidden: true,
      render: (c) => <span className="text-[var(--text-muted)]">{formatDate(c.recordedDate)}</span>,
    },
  ]

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    const res = addCost({
      lotId: form.lotId,
      branchId: form.branchId,
      purchaseCost: Number(form.purchaseCost),
      labourCostInput: Number(form.labourCostInput),
      handlingCostInput: Number(form.handlingCostInput),
      otherCostInput: Number(form.otherCostInput),
      inputVolumeCft: Number(form.inputVolumeCft),
      outputEstimateCft: Number(form.outputEstimateCft),
      wastageCategory: form.wastageCategory,
      wastageVolumeCft: Math.max(0, Number(form.inputVolumeCft) - Number(form.outputEstimateCft)),
      invoiceAmount: Number(form.invoiceAmount),
      paidAmount: Number(form.paidAmount),
      status: form.status,
      recordedDate: form.recordedDate,
      notes: form.notes,
    })
    if (!res.ok) return toast(res.error ?? 'Failed', 'error')
    toast('Lot cost record added.')
    setModalOpen(false)
  }

  return (
    <div>
      <PageHeader
        title="Costs & Lot Ledger"
        subtitle="Calculate recorded cost/volume and margin estimates from manually entered fictional values."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Costs & Lot Ledger' }]}
        actions={
          <>
            {canExport && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    exportToCSV(
                      'leo-timbertrack-costs',
                      ['Ref ID', 'Lot', 'Purchase', 'Total Cost', 'Invoice', 'Paid', 'Balance', 'Margin', 'Margin %', 'Status'],
                      activeCosts.map((c) => [c.refId, getLotNum(c.lotId), c.purchaseCost, c.totalCost, c.invoiceAmount, c.paidAmount, c.balanceAmount, c.estimatedMargin, c.estimatedMarginPct, c.status]),
                    )
                    toast('Costs CSV exported.')
                  }}
                >
                  <Download className="h-3.5 w-3.5" /> CSV
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    exportToExcel(
                      'leo-timbertrack-costs',
                      'Lot Costing',
                      ['Ref ID', 'Lot', 'Purchase', 'Total Cost', 'Invoice', 'Paid', 'Balance', 'Margin', 'Margin %', 'Status'],
                      activeCosts.map((c) => [c.refId, getLotNum(c.lotId), c.purchaseCost, c.totalCost, c.invoiceAmount, c.paidAmount, c.balanceAmount, c.estimatedMargin, c.estimatedMarginPct, c.status]),
                    )
                    toast('Costs Excel exported.')
                  }}
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    exportToPDF({
                      filename: 'leo-timbertrack-costs',
                      title: 'Lot Costing & Margin Estimate Ledger',
                      companyName: settings.companyName,
                      headers: ['Ref ID', 'Lot', 'Total Cost', 'Invoice Amt', 'Paid', 'Balance', 'Margin', 'Status'],
                      rows: activeCosts.map((c) => [
                        c.refId,
                        getLotNum(c.lotId),
                        formatINR(c.totalCost),
                        formatINR(c.invoiceAmount),
                        formatINR(c.paidAmount),
                        formatINR(c.balanceAmount),
                        `${formatINR(c.estimatedMargin)} (${c.estimatedMarginPct}%)`,
                        c.status,
                      ]),
                      summaryLines: [
                        `Total Recorded Cost: ${formatINR(summary.totalCost)} | Total Invoiced: ${formatINR(summary.totalInv)} | Est. Margin: ${formatINR(summary.totalMargin)} (${formatNumber(summary.avgMarginPct, 1)}%)`,
                      ],
                    })
                    toast('Costs PDF exported.')
                  }}
                >
                  <Download className="h-3.5 w-3.5" /> PDF
                </Button>
              </>
            )}
            {canWrite && (
              <Button variant="walnut" size="md" onClick={() => setModalOpen(true)}>
                <Plus className="h-4 w-4" /> Record Lot Cost
              </Button>
            )}
          </>
        }
      />

      <div className="mb-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="Total Recorded Cost" value={formatINR(summary.totalCost)} tone="walnut" />
        <MetricCard label="Total Invoiced Value" value={formatINR(summary.totalInv)} tone="pine" />
        <MetricCard
          label="Estimated Margin"
          value={formatINR(summary.totalMargin)}
          sublabel={`${formatNumber(summary.avgMarginPct, 1)}% blended`}
          tone={summary.totalMargin >= 0 ? 'pine' : 'danger'}
        />
        <MetricCard label="Open Lot Balances" value={formatINR(summary.totalBal)} tone={summary.totalBal > 0 ? 'amber' : 'pine'} />
      </div>

      <DataTable
        data={activeCosts}
        columns={columns}
        searchPlaceholder="Search ref ID, lot #, wastage tag..."
        searchFilter={(c, q) =>
          c.refId.toLowerCase().includes(q) ||
          getLotNum(c.lotId).toLowerCase().includes(q) ||
          c.wastageCategory.toLowerCase().includes(q)
        }
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Lot Costing Entry"
        subtitle="Demo financial calculations only — manual entries with no tax/compliance determination."
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleSave}>Save Cost Entry</Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Purchase Lot" required>
              <Select value={form.lotId} onChange={(e) => setForm({ ...form, lotId: e.target.value })}>
                {purchaseLots.map((l) => (
                  <option key={l.id} value={l.id}>{l.lotNumber}</option>
                ))}
              </Select>
            </Field>
            <Field label="Recorded Date">
              <Input type="date" value={form.recordedDate} onChange={(e) => setForm({ ...form, recordedDate: e.target.value })} />
            </Field>
            <Field label="Purchase Cost (INR)">
              <Input type="number" min="0" value={form.purchaseCost} onChange={(e) => setForm({ ...form, purchaseCost: Number(e.target.value) })} />
            </Field>
            <Field label="Labour Cost Input (INR)">
              <Input type="number" min="0" value={form.labourCostInput} onChange={(e) => setForm({ ...form, labourCostInput: Number(e.target.value) })} />
            </Field>
            <Field label="Handling Cost (INR)">
              <Input type="number" min="0" value={form.handlingCostInput} onChange={(e) => setForm({ ...form, handlingCostInput: Number(e.target.value) })} />
            </Field>
            <Field label="Other Cost (INR)">
              <Input type="number" min="0" value={form.otherCostInput} onChange={(e) => setForm({ ...form, otherCostInput: Number(e.target.value) })} />
            </Field>
            <Field label="Input Volume (cft)">
              <Input type="number" min="0" step="0.1" value={form.inputVolumeCft} onChange={(e) => setForm({ ...form, inputVolumeCft: Number(e.target.value) })} />
            </Field>
            <Field label="Output Estimate (cft)">
              <Input type="number" min="0" step="0.1" value={form.outputEstimateCft} onChange={(e) => setForm({ ...form, outputEstimateCft: Number(e.target.value) })} />
            </Field>
            <Field label="Invoice Amount (INR)">
              <Input type="number" min="0" value={form.invoiceAmount} onChange={(e) => setForm({ ...form, invoiceAmount: Number(e.target.value) })} />
            </Field>
            <Field label="Paid Amount (INR)">
              <Input type="number" min="0" value={form.paidAmount} onChange={(e) => setForm({ ...form, paidAmount: Number(e.target.value) })} />
            </Field>
            <Field label="Wastage Category">
              <Select value={form.wastageCategory} onChange={(e) => setForm({ ...form, wastageCategory: e.target.value })}>
                {settings.dictionaries.wastageTags.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </Select>
            </Field>
            <Field label="Status">
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as CostStatus })}>
                <option value="draft">Draft</option>
                <option value="posted">Posted</option>
                <option value="reconciled">Reconciled</option>
              </Select>
            </Field>
          </div>
          <Field label="Notes">
            <Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
        </form>
      </Modal>
    </div>
  )
}
