import React, { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Truck,
  Layers,
  Scissors,
  Trash2,
  PackageCheck,
  IndianRupee,
  ArrowRight,
  AlertTriangle,
  Clock,
  Plus,
  CheckCircle2,
} from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts'
import { useTimberStore } from '../store/useTimberStore'
import { formatDate, formatINR, formatNumber, isOverdue } from '../lib/format'
import { convertVolume } from '../lib/calculations'
import { Button, Card, Select, StatusBadge } from '../components/ui/primitives'
import { MetricCard, PageHeader } from '../components/shared/PageChrome'

const CHART_COLORS = ['#1F4E3D', '#5F402B', '#347F64', '#8D6448', '#B89578', '#56A084', '#3B271A']

export function DashboardPage() {
  const navigate = useNavigate()
  const settings = useTimberStore((s) => s.settings)
  const intakes = useTimberStore((s) => s.intakes)
  const boards = useTimberStore((s) => s.boards)
  const stockItems = useTimberStore((s) => s.stockItems)
  const cutJobs = useTimberStore((s) => s.cutJobs)
  const orders = useTimberStore((s) => s.orders)
  const buyers = useTimberStore((s) => s.buyers)
  const suppliers = useTimberStore((s) => s.suppliers)
  const auditLog = useTimberStore((s) => s.auditLog)

  const [branchFilter, setBranchFilter] = useState<string>('all')

  const fIntakes = useMemo(
    () => intakes.filter((i) => !i.archived && (branchFilter === 'all' || i.branchId === branchFilter)),
    [intakes, branchFilter],
  )
  const fBoards = useMemo(
    () => boards.filter((b) => !b.archived && (branchFilter === 'all' || b.branchId === branchFilter)),
    [boards, branchFilter],
  )
  const fStock = useMemo(
    () => stockItems.filter((st) => branchFilter === 'all' || st.branchId === branchFilter),
    [stockItems, branchFilter],
  )
  const fJobs = useMemo(
    () => cutJobs.filter((c) => !c.archived && (branchFilter === 'all' || c.branchId === branchFilter)),
    [cutJobs, branchFilter],
  )
  const fOrders = useMemo(
    () => orders.filter((o) => !o.archived && (branchFilter === 'all' || o.branchId === branchFilter)),
    [orders, branchFilter],
  )

  const kpis = useMemo(() => {
    const incomingVolCft = fIntakes
      .filter((i) => i.status !== 'rejected')
      .reduce((sum, i) => sum + convertVolume(i.volumeEstimate, i.volumeUnit, 'cft'), 0)
    const boardsInStock = fStock
      .filter((st) => st.itemType === 'board')
      .reduce((sum, st) => sum + st.totalQty, 0)
    const boardAvail = fStock
      .filter((st) => st.itemType === 'board')
      .reduce((sum, st) => sum + st.availableQty, 0)
    const allocatedJobs = fJobs.filter((j) =>
      ['allocated', 'output_recorded', 'quality_graded'].includes(j.stage),
    ).length
    const scrapCft = fJobs.reduce((sum, j) => sum + j.offcutVolumeCft, 0)
    const dispatchCount = fOrders.filter((o) =>
      ['dispatched', 'invoiced', 'closed'].includes(o.status),
    ).length
    const buyerDues = fOrders
      .filter((o) => o.status !== 'cancelled')
      .reduce((sum, o) => sum + o.balanceAmount, 0)

    return {
      incomingVolCft,
      boardsInStock,
      boardAvail,
      allocatedJobs,
      scrapCft,
      dispatchCount,
      buyerDues,
    }
  }, [fIntakes, fStock, fJobs, fOrders])

  const speciesChartData = useMemo(() => {
    const map = new Map<string, number>()
    fIntakes
      .filter((i) => i.status !== 'rejected')
      .forEach((i) => {
        const vol = convertVolume(i.volumeEstimate, i.volumeUnit, 'cft')
        map.set(i.speciesLabel, (map.get(i.speciesLabel) ?? 0) + vol)
      })
    return Array.from(map.entries())
      .map(([name, cft]) => ({ name, cft: Number(cft.toFixed(2)) }))
      .sort((a, b) => b.cft - a.cft)
  }, [fIntakes])

  const boardStatusData = useMemo(() => {
    const map = new Map<string, number>()
    fBoards.forEach((b) => {
      map.set(b.status, (map.get(b.status) ?? 0) + b.pieceCount)
    })
    return Array.from(map.entries()).map(([name, value]) => ({
      name: name.replace(/_/g, ' '),
      raw: name,
      value,
    }))
  }, [fBoards])

  // Priority Working Queue (industry-specific workflow queue!)
  const workingQueue = useMemo(() => {
    const items: {
      id: string
      type: string
      ref: string
      detail: string
      status: string
      urgent?: boolean
      to: string
    }[] = []
    fIntakes
      .filter((i) => i.status === 'pending_review' || i.status === 'held')
      .forEach((i) => {
        const sup = suppliers.find((s) => s.id === i.supplierId)?.alias ?? 'Supplier'
        items.push({
          id: `in-${i.id}`,
          type: 'Log Intake Review',
          ref: i.logId,
          detail: `${i.speciesLabel} · ${formatNumber(i.volumeEstimate)} ${i.volumeUnit} · ${sup}`,
          status: i.status,
          urgent: i.status === 'held',
          to: `/intake/${i.id}`,
        })
      })
    fStock
      .filter((st) => st.adjustmentStatus === 'pending_approval')
      .forEach((st) => {
        items.push({
          id: `st-${st.id}`,
          type: 'Stock Adjustment',
          ref: st.itemRefLabel,
          detail: st.notes,
          status: 'pending_approval',
          urgent: true,
          to: '/stock',
        })
      })
    fJobs
      .filter((j) => j.stage === 'allocated' || j.stage === 'output_recorded')
      .forEach((j) => {
        items.push({
          id: `cj-${j.id}`,
          type: j.stage === 'allocated' ? 'Record Cut Output' : 'Grade Cut Job',
          ref: j.jobNumber,
          detail: `${formatNumber(j.inputVolumeCft)} cft allocated · Due ${formatDate(j.scheduledDate)}`,
          status: j.stage,
          to: `/cut-jobs/${j.id}`,
        })
      })
    fOrders
      .filter((o) => isOverdue(o.dueDate, o.status))
      .forEach((o) => {
        const buyer = buyers.find((b) => b.id === o.buyerId)?.alias ?? 'Buyer'
        items.push({
          id: `or-${o.id}`,
          type: 'Overdue Dispatch',
          ref: o.orderNumber,
          detail: `${buyer} · Due ${formatDate(o.dueDate)} · ${formatINR(o.balanceAmount)} due`,
          status: o.status,
          urgent: true,
          to: `/orders/${o.id}`,
        })
      })
    return items
  }, [fIntakes, fStock, fJobs, fOrders, suppliers, buyers])

  return (
    <div>
      <PageHeader
        title="Yard Operations Console"
        subtitle="Live log intake, dimension ledger, cut job queue, and dispatch reconciliation — all calculated from local records."
        actions={
          <>
            <Select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="w-48 h-9 text-xs"
              aria-label="Filter by branch"
            >
              <option value="all">All Yard Branches</option>
              {settings.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
            <Button variant="walnut" size="md" onClick={() => navigate('/intake')}>
              <Plus className="h-4 w-4" />
              Log Intake
            </Button>
            <Button variant="primary" size="md" onClick={() => navigate('/orders')}>
              <Plus className="h-4 w-4" />
              New Order
            </Button>
          </>
        }
      />

      {/* 6 Industry KPIs */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <MetricCard
          label="Incoming Log Vol."
          value={`${formatNumber(kpis.incomingVolCft, 1)} cft`}
          sublabel={`${fIntakes.filter((i) => i.status === 'pending_review').length} pending review`}
          icon={<Truck className="h-4 w-4" />}
          tone="walnut"
          to="/intake"
        />
        <MetricCard
          label="Boards in Stock"
          value={`${kpis.boardsInStock} pcs`}
          sublabel={`${kpis.boardAvail} available · ${kpis.boardsInStock - kpis.boardAvail} reserved`}
          icon={<Layers className="h-4 w-4" />}
          tone="pine"
          to="/stock"
        />
        <MetricCard
          label="Allocated Jobs"
          value={String(kpis.allocatedJobs)}
          sublabel={`${fJobs.filter((j) => j.stage === 'planned').length} planned`}
          icon={<Scissors className="h-4 w-4" />}
          tone="default"
          to="/cut-jobs"
        />
        <MetricCard
          label="Scrap / Offcuts"
          value={`${formatNumber(kpis.scrapCft, 1)} cft`}
          sublabel="Recorded across cut jobs"
          icon={<Trash2 className="h-4 w-4" />}
          tone="amber"
          to="/cut-jobs"
        />
        <MetricCard
          label="Dispatched Orders"
          value={String(kpis.dispatchCount)}
          sublabel={`${fOrders.filter((o) => isOverdue(o.dueDate, o.status)).length} overdue`}
          icon={<PackageCheck className="h-4 w-4" />}
          tone="pine"
          to="/orders"
        />
        <MetricCard
          label="Buyer Dues"
          value={formatINR(kpis.buyerDues)}
          sublabel="Open receivable balance"
          icon={<IndianRupee className="h-4 w-4" />}
          tone={kpis.buyerDues > 0 ? 'danger' : 'pine'}
          to="/reports"
        />
      </div>

      {/* End-to-End Quick Workflow Strip */}
      <Card className="mt-5 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Yard Workflow Journey
          </span>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {[
              { label: '1. Log Intake', to: '/intake' },
              { label: '2. Accepted Stock', to: '/stock' },
              { label: '3. Board Order', to: '/orders' },
              { label: '4. Allocate & Cut', to: '/cut-jobs' },
              { label: '5. Grade & Catalogue', to: '/catalogue' },
              { label: '6. Cost & Reports', to: '/costs' },
            ].map((step, idx, arr) => (
              <React.Fragment key={step.to}>
                <Link
                  to={step.to}
                  className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:border-pine-600 hover:text-pine-700 transition-colors"
                >
                  {step.label}
                </Link>
                {idx < arr.length - 1 && <ArrowRight className="h-3 w-3 text-[var(--text-muted)]" />}
              </React.Fragment>
            ))}
          </div>
        </div>
      </Card>

      {/* Main grid: Working Queue (priority!) + Charts */}
      <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Working Queue */}
        <Card className="xl:col-span-5 flex flex-col">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">Active Working Queue</h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Items requiring review, grading, or dispatch attention
              </p>
            </div>
            <span className="rounded-full bg-[var(--badge-cream-bg)] px-2 py-0.5 text-xs font-semibold text-[var(--text-primary)] tabular-nums">
              {workingQueue.length}
            </span>
          </div>
          <div className="flex-1 divide-y divide-[var(--border-subtle)] overflow-y-auto max-h-[380px]">
            {workingQueue.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center text-xs text-[var(--text-muted)]">
                <CheckCircle2 className="mb-2 h-6 w-6 text-pine-600" />
                Queue is clear for the selected branch.
              </div>
            ) : (
              workingQueue.map((item) => (
                <Link
                  key={item.id}
                  to={item.to}
                  className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-[var(--bg-surface-alt)] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      {item.urgent ? (
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                      ) : (
                        <Clock className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
                      )}
                      <span className="text-xs font-semibold text-[var(--text-primary)]">{item.type}</span>
                      <span className="font-mono text-[11px] text-walnut-700 dark:text-walnut-300">
                        {item.ref}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--text-muted)] truncate">{item.detail}</p>
                  </div>
                  <StatusBadge status={item.status} />
                </Link>
              ))
            )}
          </div>
        </Card>

        {/* Charts */}
        <div className="xl:col-span-7 grid grid-cols-1 gap-5 md:grid-cols-2">
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Intake Volume by Species
                </h2>
                <p className="text-[11px] text-[var(--text-muted)]">Normalized cft (excl. rejected)</p>
              </div>
              <Link to="/intake" className="text-[11px] font-medium text-pine-700 hover:underline">
                View ledger
              </Link>
            </div>
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={speciesChartData} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={92}
                    tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-strong)',
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Bar
                    dataKey="cft"
                    fill="#1F4E3D"
                    radius={[0, 4, 4, 0]}
                    onClick={() => navigate('/intake')}
                    className="cursor-pointer"
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Board Stock by Status
                </h2>
                <p className="text-[11px] text-[var(--text-muted)]">Piece count across catalogue</p>
              </div>
              <Link to="/catalogue" className="text-[11px] font-medium text-pine-700 hover:underline">
                Catalogue
              </Link>
            </div>
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={boardStatusData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={86}
                    paddingAngle={2}
                    onClick={() => navigate('/catalogue')}
                    className="cursor-pointer"
                  >
                    {boardStatusData.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-strong)',
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 justify-center text-[11px] text-[var(--text-secondary)]">
              {boardStatusData.map((d, idx) => (
                <span key={d.raw} className="inline-flex items-center gap-1 capitalize">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                  />
                  {d.name}: <strong className="tabular-nums">{d.value}</strong>
                </span>
              ))}
            </div>
          </Card>
        </div>
      </div>

      {/* Recent Activity */}
      <Card className="mt-5">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Recent Yard Activity</h2>
          <Link to="/settings" className="text-[11px] font-medium text-pine-700 hover:underline">
            Full audit history
          </Link>
        </div>
        <div className="divide-y divide-[var(--border-subtle)]">
          {auditLog.slice(0, 6).map((a) => (
            <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="rounded bg-[var(--badge-cream-bg)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-walnut-800 dark:text-walnut-200">
                  {a.entityRef}
                </span>
                <span className="text-[var(--text-primary)] truncate">{a.summary}</span>
              </div>
              <div className="text-[11px] text-[var(--text-muted)] shrink-0">
                {a.actorName} · {formatDate(a.timestamp)}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}
