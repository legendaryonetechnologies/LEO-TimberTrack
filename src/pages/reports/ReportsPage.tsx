import { useMemo, useState } from 'react'
import { Download, FileSpreadsheet } from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts'
import { useTimberStore } from '../../store/useTimberStore'
import { convertVolume } from '../../lib/calculations'
import { exportToCSV, exportToExcel, exportToPDF } from '../../lib/exports'
import { formatINR, formatNumber } from '../../lib/format'
import { Button, Card, Select, Tabs, toast } from '../../components/ui/primitives'
import { MetricCard, PageHeader } from '../../components/shared/PageChrome'

export function ReportsPage() {
  const settings = useTimberStore((s) => s.settings)
  const intakes = useTimberStore((s) => s.intakes)
  const boards = useTimberStore((s) => s.boards)
  const cutJobs = useTimberStore((s) => s.cutJobs)
  const orders = useTimberStore((s) => s.orders)
  const buyers = useTimberStore((s) => s.buyers)
  const costs = useTimberStore((s) => s.costs)
  const purchaseLots = useTimberStore((s) => s.purchaseLots)

  const [tab, setTab] = useState<'species' | 'yield' | 'dues' | 'margin'>('species')
  const [branchFilter, setBranchFilter] = useState('all')

  const speciesRows = useMemo(() => {
    const map = new Map<string, { species: string; logs: number; volumeCft: number; valueINR: number }>()
    intakes
      .filter((i) => !i.archived && i.status !== 'rejected' && (branchFilter === 'all' || i.branchId === branchFilter))
      .forEach((i) => {
        const cur = map.get(i.speciesLabel) ?? { species: i.speciesLabel, logs: 0, volumeCft: 0, valueINR: 0 }
        cur.logs += 1
        cur.volumeCft += convertVolume(i.volumeEstimate, i.volumeUnit, 'cft')
        cur.valueINR += i.totalPrice
        map.set(i.speciesLabel, cur)
      })
    return Array.from(map.values()).sort((a, b) => b.volumeCft - a.volumeCft)
  }, [intakes, branchFilter])

  const yieldRows = useMemo(() => {
    return cutJobs
      .filter((c) => !c.archived && (branchFilter === 'all' || c.branchId === branchFilter))
      .map((c) => ({
        jobNumber: c.jobNumber,
        inputCft: c.inputVolumeCft,
        outputCft: c.outputVolumeCft,
        offcutCft: c.offcutVolumeCft,
        yieldPct: c.inputVolumeCft > 0 ? (c.outputVolumeCft / c.inputVolumeCft) * 100 : 0,
        reason: c.wastageReason,
        stage: c.stage,
      }))
  }, [cutJobs, branchFilter])

  const dueRows = useMemo(() => {
    return orders
      .filter((o) => !o.archived && o.status !== 'cancelled' && (branchFilter === 'all' || o.branchId === branchFilter))
      .map((o) => ({
        orderNumber: o.orderNumber,
        buyer: buyers.find((b) => b.id === o.buyerId)?.alias ?? 'Unknown',
        total: o.totalAmount,
        paid: o.paidAmount,
        balance: o.balanceAmount,
        dueDate: o.dueDate,
        status: o.status,
      }))
  }, [orders, buyers, branchFilter])

  const marginRows = useMemo(() => {
    return costs
      .filter((c) => !c.archived && (branchFilter === 'all' || c.branchId === branchFilter))
      .map((c) => ({
        refId: c.refId,
        lot: purchaseLots.find((l) => l.id === c.lotId)?.lotNumber ?? c.lotId,
        totalCost: c.totalCost,
        invoiceAmount: c.invoiceAmount,
        margin: c.estimatedMargin,
        marginPct: c.estimatedMarginPct,
        status: c.status,
      }))
  }, [costs, purchaseLots, branchFilter])

  const totalBoardVol = boards
    .filter((b) => !b.archived && (branchFilter === 'all' || b.branchId === branchFilter))
    .reduce((s, b) => s + b.volumeCft, 0)
  const totalDues = dueRows.reduce((s, r) => s + r.balance, 0)
  const totalOffcut = yieldRows.reduce((s, r) => s + r.offcutCft, 0)
  const totalMargin = marginRows.reduce((s, r) => s + r.margin, 0)

  const handleExport = (kind: 'csv' | 'excel' | 'pdf') => {
    let title = 'TimberTrack Report'
    let headers: string[] = []
    let rows: (string | number)[][] = []
    if (tab === 'species') {
      title = 'Species & Log Volume Summary'
      headers = ['Species', 'Logs', 'Volume (cft)', 'Value (INR)']
      rows = speciesRows.map((r) => [r.species, r.logs, Number(r.volumeCft.toFixed(2)), Math.round(r.valueINR)])
    } else if (tab === 'yield') {
      title = 'Cut Yield & Offcut Summary'
      headers = ['Job #', 'Input (cft)', 'Output (cft)', 'Offcut (cft)', 'Yield %', 'Tag', 'Stage']
      rows = yieldRows.map((r) => [r.jobNumber, r.inputCft, r.outputCft, r.offcutCft, Number(r.yieldPct.toFixed(1)), r.reason, r.stage])
    } else if (tab === 'dues') {
      title = 'Buyer Dues & Receivables'
      headers = ['Order #', 'Buyer', 'Total INR', 'Paid INR', 'Balance INR', 'Due Date', 'Status']
      rows = dueRows.map((r) => [r.orderNumber, r.buyer, r.total, r.paid, r.balance, r.dueDate, r.status])
    } else {
      title = 'Lot Costing & Margin Ledger'
      headers = ['Ref ID', 'Lot', 'Total Cost', 'Invoice Amt', 'Est. Margin', 'Margin %', 'Status']
      rows = marginRows.map((r) => [r.refId, r.lot, r.totalCost, r.invoiceAmount, r.margin, r.marginPct, r.status])
    }

    if (kind === 'csv') exportToCSV(`leo-timbertrack-${tab}-report`, headers, rows)
    if (kind === 'excel') exportToExcel(`leo-timbertrack-${tab}-report`, title, headers, rows)
    if (kind === 'pdf') {
      exportToPDF({
        filename: `leo-timbertrack-${tab}-report`,
        title,
        companyName: settings.companyName,
        headers,
        rows,
        summaryLines: [`Branch scope: ${branchFilter === 'all' ? 'All Yards' : branchFilter} | Rows: ${rows.length}`],
      })
    }
    toast(`${title} exported as ${kind.toUpperCase()}.`)
  }

  return (
    <div>
      <PageHeader
        title="Reports Centre"
        subtitle="Unified operational and financial analytics derived directly from persisted yard records."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Reports Centre' }]}
        actions={
          <>
            <Select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className="w-44 h-8.5 text-xs">
              <option value="all">All Yard Branches</option>
              {settings.branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </Select>
            <Button variant="secondary" size="sm" onClick={() => handleExport('csv')}>
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
            <Button variant="secondary" size="sm" onClick={() => handleExport('excel')}>
              <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
            </Button>
            <Button variant="primary" size="sm" onClick={() => handleExport('pdf')}>
              <Download className="h-3.5 w-3.5" /> PDF
            </Button>
          </>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <MetricCard label="Catalogue Volume" value={`${formatNumber(totalBoardVol, 1)} cft`} tone="pine" />
        <MetricCard label="Recorded Offcuts" value={`${formatNumber(totalOffcut, 1)} cft`} tone="amber" />
        <MetricCard label="Open Buyer Dues" value={formatINR(totalDues)} tone={totalDues > 0 ? 'danger' : 'pine'} />
        <MetricCard label="Estimated Lot Margin" value={formatINR(totalMargin)} tone="walnut" />
      </div>

      <div className="mb-4">
        <Tabs
          tabs={[
            { id: 'species', label: 'Species & Volume' },
            { id: 'yield', label: 'Cut Yield & Offcuts' },
            { id: 'dues', label: 'Buyer Dues' },
            { id: 'margin', label: 'Lot Margin' },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>

      <Card className="p-5">
        {tab === 'species' && (
          <div className="space-y-5">
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={speciesRows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                  <XAxis dataKey="species" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                  <Tooltip />
                  <Bar dataKey="volumeCft" name="Volume (cft)" fill="#1F4E3D" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
                  <tr>
                    <th className="py-2 text-left">Species</th>
                    <th className="py-2 text-right">Logs</th>
                    <th className="py-2 text-right">Volume (cft)</th>
                    <th className="py-2 text-right">Purchase Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {speciesRows.map((r) => (
                    <tr key={r.species}>
                      <td className="py-2.5 font-medium">{r.species}</td>
                      <td className="py-2.5 text-right tabular-nums">{r.logs}</td>
                      <td className="py-2.5 text-right tabular-nums">{formatNumber(r.volumeCft)}</td>
                      <td className="py-2.5 text-right tabular-nums">{formatINR(r.valueINR)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'yield' && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
                <tr>
                  <th className="py-2 text-left">Job #</th>
                  <th className="py-2 text-right">Input (cft)</th>
                  <th className="py-2 text-right">Output (cft)</th>
                  <th className="py-2 text-right">Offcut (cft)</th>
                  <th className="py-2 text-right">Yield %</th>
                  <th className="py-2 text-left pl-4">Wastage Tag</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {yieldRows.map((r) => (
                  <tr key={r.jobNumber}>
                    <td className="py-2.5 font-mono font-semibold">{r.jobNumber}</td>
                    <td className="py-2.5 text-right tabular-nums">{formatNumber(r.inputCft)}</td>
                    <td className="py-2.5 text-right tabular-nums text-pine-700 font-medium">{formatNumber(r.outputCft)}</td>
                    <td className="py-2.5 text-right tabular-nums text-amber-700">{formatNumber(r.offcutCft)}</td>
                    <td className="py-2.5 text-right tabular-nums">{formatNumber(r.yieldPct, 1)}%</td>
                    <td className="py-2.5 pl-4">{r.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'dues' && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
                <tr>
                  <th className="py-2 text-left">Order #</th>
                  <th className="py-2 text-left">Buyer Alias</th>
                  <th className="py-2 text-right">Total</th>
                  <th className="py-2 text-right">Paid</th>
                  <th className="py-2 text-right">Balance Due</th>
                  <th className="py-2 text-left pl-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {dueRows.map((r) => (
                  <tr key={r.orderNumber}>
                    <td className="py-2.5 font-mono font-semibold">{r.orderNumber}</td>
                    <td className="py-2.5">{r.buyer}</td>
                    <td className="py-2.5 text-right tabular-nums">{formatINR(r.total)}</td>
                    <td className="py-2.5 text-right tabular-nums text-pine-700">{formatINR(r.paid)}</td>
                    <td className="py-2.5 text-right tabular-nums font-semibold text-red-600">{formatINR(r.balance)}</td>
                    <td className="py-2.5 pl-4 capitalize">{r.status.replace('_', ' ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'margin' && (
          <div className="space-y-5">
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={marginRows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                  <XAxis dataKey="lot" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                  <Tooltip />
                  <Bar dataKey="totalCost" name="Total Cost" fill="#5F402B" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="invoiceAmount" name="Invoice Amt" fill="#1F4E3D" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
                  <tr>
                    <th className="py-2 text-left">Lot #</th>
                    <th className="py-2 text-right">Total Cost</th>
                    <th className="py-2 text-right">Invoice Amt</th>
                    <th className="py-2 text-right">Est. Margin</th>
                    <th className="py-2 text-right">Margin %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {marginRows.map((r) => (
                    <tr key={r.refId}>
                      <td className="py-2.5 font-mono font-semibold">{r.lot}</td>
                      <td className="py-2.5 text-right tabular-nums">{formatINR(r.totalCost)}</td>
                      <td className="py-2.5 text-right tabular-nums">{formatINR(r.invoiceAmount)}</td>
                      <td className="py-2.5 text-right tabular-nums font-semibold text-pine-700">{formatINR(r.margin)}</td>
                      <td className="py-2.5 text-right tabular-nums">{formatNumber(r.marginPct, 1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Card>
    </div>
  )
}
