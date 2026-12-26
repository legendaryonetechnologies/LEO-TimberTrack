import React, { useEffect, useMemo, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  Truck,
  Layers,
  Warehouse,
  Scissors,
  ShoppingBag,
  Calculator,
  BarChart3,
  Settings,
  Search,
  Bell,
  Sun,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  UserCheck,
  Trees,
} from 'lucide-react'
import { useTimberStore } from '../../store/useTimberStore'
import { ROLES, getRoleMeta } from '../../lib/permissions'
import { cn, ToastViewport } from '../ui/primitives'
import { formatDateTime } from '../../lib/format'

interface NavItem {
  label: string
  to: string
  icon: React.ComponentType<{ className?: string }>
  badgeKey?: 'pendingIntakes' | 'pendingAdj' | 'activeOrders'
}

const NAV_GROUPS: { heading: string; items: NavItem[] }[] = [
  {
    heading: 'Overview',
    items: [{ label: 'Dashboard', to: '/', icon: LayoutDashboard }],
  },
  {
    heading: 'Operations',
    items: [
      { label: 'Supplier & Log Intake', to: '/intake', icon: Truck, badgeKey: 'pendingIntakes' },
      { label: 'Timber & Board Catalogue', to: '/catalogue', icon: Layers },
      { label: 'Stock & Allocation', to: '/stock', icon: Warehouse, badgeKey: 'pendingAdj' },
      { label: 'Cut Job & Output', to: '/cut-jobs', icon: Scissors },
    ],
  },
  {
    heading: 'Commercial',
    items: [
      { label: 'Orders & Dispatch', to: '/orders', icon: ShoppingBag, badgeKey: 'activeOrders' },
      { label: 'Costs & Lot Ledger', to: '/costs', icon: Calculator },
      { label: 'Reports Centre', to: '/reports', icon: BarChart3 },
    ],
  },
  {
    heading: 'Administration',
    items: [{ label: 'Settings & Data', to: '/settings', icon: Settings }],
  },
]

export function BrandLogo({ compact = false }: { compact?: boolean }) {
  const [imgErr, setImgErr] = useState(false)
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cream-50 p-1 shadow-xs overflow-hidden">
        {!imgErr ? (
          <img
            src="/logo.png"
            alt="Legendary One logo"
            className="h-full w-full object-contain"
            onError={() => setImgErr(true)}
          />
        ) : (
          <Trees className="h-5 w-5 text-pine-700" />
        )}
      </div>
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div className="truncate text-sm font-semibold tracking-tight text-cream-50">
            LEO TimberTrack
          </div>
          <div className="truncate text-[10px] text-walnut-300">Powered by Legendary One</div>
        </div>
      )}
    </div>
  )
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate()
  const location = useLocation()
  const settings = useTimberStore((s) => s.settings)
  const intakes = useTimberStore((s) => s.intakes)
  const boards = useTimberStore((s) => s.boards)
  const stockItems = useTimberStore((s) => s.stockItems)
  const cutJobs = useTimberStore((s) => s.cutJobs)
  const orders = useTimberStore((s) => s.orders)
  const notifications = useTimberStore((s) => s.notifications)
  const toggleTheme = useTimberStore((s) => s.toggleTheme)
  const setRole = useTimberStore((s) => s.setRole)
  const markNotificationRead = useTimberStore((s) => s.markNotificationRead)
  const markAllNotificationsRead = useTimberStore((s) => s.markAllNotificationsRead)

  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [roleOpen, setRoleOpen] = useState(false)

  useEffect(() => {
    const root = document.documentElement
    if (settings.theme === 'dark') root.classList.add('dark')
    else root.classList.remove('dark')
  }, [settings.theme])

  useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname])

  const badges = {
    pendingIntakes: intakes.filter((i) => !i.archived && i.status === 'pending_review').length,
    pendingAdj: stockItems.filter((st) => st.adjustmentStatus === 'pending_approval').length,
    activeOrders: orders.filter((o) => !o.archived && ['confirmed', 'reserved', 'invoiced'].includes(o.status)).length,
  }

  const unreadCount = notifications.filter((n) => !n.read).length
  const activeRoleMeta = getRoleMeta(settings.activeRole)

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return []
    const out: { label: string; sub: string; category: string; to: string }[] = []
    intakes
      .filter(
        (i) =>
          i.logId.toLowerCase().includes(q) ||
          i.refId.toLowerCase().includes(q) ||
          i.speciesLabel.toLowerCase().includes(q),
      )
      .slice(0, 4)
      .forEach((i) =>
        out.push({ label: i.logId, sub: `${i.speciesLabel} · ${i.refId}`, category: 'Log Intake', to: `/intake/${i.id}` }),
      )
    boards
      .filter(
        (b) =>
          b.boardSku.toLowerCase().includes(q) ||
          b.materialLabel.toLowerCase().includes(q) ||
          b.grade.toLowerCase().includes(q),
      )
      .slice(0, 4)
      .forEach((b) =>
        out.push({ label: b.boardSku, sub: `${b.materialLabel} · ${b.grade}`, category: 'Board', to: `/catalogue/${b.id}` }),
      )
    cutJobs
      .filter((c) => c.jobNumber.toLowerCase().includes(q) || c.pieceRequirements.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((c) =>
        out.push({ label: c.jobNumber, sub: `${c.stage.replace('_', ' ')}`, category: 'Cut Job', to: `/cut-jobs/${c.id}` }),
      )
    orders
      .filter((o) => o.orderNumber.toLowerCase().includes(q) || (o.invoiceNumber?.toLowerCase().includes(q) ?? false))
      .slice(0, 3)
      .forEach((o) =>
        out.push({ label: o.orderNumber, sub: o.invoiceNumber ?? o.status, category: 'Order', to: `/orders/${o.id}` }),
      )
    return out
  }, [searchQuery, intakes, boards, cutJobs, orders])

  const sidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-[var(--bg-sidebar)] text-cream-100">
      {/* Brand */}
      <div className="flex h-15 items-center justify-between border-b border-white/10 px-3.5">
        <NavLink to="/" className="min-w-0">
          <BrandLogo compact={!isMobile && collapsed} />
        </NavLink>
        {isMobile && (
          <button
            onClick={() => setMobileOpen(false)}
            className="rounded-md p-1 text-walnut-300 hover:bg-white/10 hover:text-cream-50 cursor-pointer"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Nav Groups */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.heading}>
            {(!collapsed || isMobile) && (
              <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-walnut-400">
                {group.heading}
              </div>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon
                const count = item.badgeKey ? badges[item.badgeKey] : 0
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    title={!isMobile && collapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors',
                        isActive
                          ? 'bg-[var(--bg-sidebar-active)] text-cream-50 shadow-xs'
                          : 'text-walnut-200 hover:bg-[var(--bg-sidebar-hover)] hover:text-cream-50',
                        !isMobile && collapsed && 'justify-center px-2',
                      )
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {(!collapsed || isMobile) && (
                      <>
                        <span className="truncate flex-1">{item.label}</span>
                        {count > 0 && (
                          <span className="rounded-full bg-amber-500/25 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200 tabular-nums">
                            {count}
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                )
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className="border-t border-white/10 p-3">
        {(!collapsed || isMobile) ? (
          <div className="rounded-lg bg-white/5 px-2.5 py-2 text-[11px] text-walnut-200">
            <div className="font-medium text-cream-100 truncate">{settings.companyName}</div>
            <div className="mt-0.5 text-[10px] text-walnut-400">
              Demo Session · Local Storage
            </div>
          </div>
        ) : null}
        {!isMobile && (
          <button
            onClick={() => setCollapsed((v) => !v)}
            className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs text-walnut-300 hover:bg-white/10 hover:text-cream-50 cursor-pointer"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            {!collapsed && <span>Collapse</span>}
          </button>
        )}
      </div>
    </div>
  )

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[var(--bg-app)]">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden md:block shrink-0 transition-[width] duration-200 no-print',
          collapsed ? 'w-[68px]' : 'w-[248px]',
        )}
      >
        {sidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden no-print">
          <div className="w-[260px] shrink-0 shadow-2xl">{sidebarContent(true)}</div>
          <div className="flex-1 bg-black/50" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Topbar */}
        <header className="flex h-15 shrink-0 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 no-print">
          <div className="flex flex-1 items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-alt)] md:hidden cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Global Search */}
            <div className="relative w-full max-w-md">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                placeholder="Search log IDs, SKUs, cut jobs, orders..."
                className="h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-pine-600 focus:bg-[var(--bg-surface)] focus:outline-none focus:ring-2 focus:ring-pine-500/20"
              />
              {searchFocused && searchQuery.trim() && (
                <div className="absolute left-0 right-0 top-10 z-40 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1.5 shadow-xl">
                  {searchResults.length === 0 ? (
                    <div className="px-3 py-4 text-center text-xs text-[var(--text-muted)]">
                      No records matched "{searchQuery}"
                    </div>
                  ) : (
                    searchResults.map((res) => (
                      <button
                        key={res.to}
                        onMouseDown={() => {
                          navigate(res.to)
                          setSearchQuery('')
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs hover:bg-[var(--bg-surface-alt)] cursor-pointer"
                      >
                        <div>
                          <div className="font-medium text-[var(--text-primary)] font-mono">{res.label}</div>
                          <div className="text-[11px] text-[var(--text-muted)]">{res.sub}</div>
                        </div>
                        <span className="rounded bg-[var(--badge-cream-bg)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                          {res.category}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Theme toggle */}
            <button
              onClick={toggleTheme}
              className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-alt)] hover:text-[var(--text-primary)] cursor-pointer"
              title="Toggle light/dark mode"
              aria-label="Toggle theme"
            >
              {settings.theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => {
                  setNotifOpen((v) => !v)
                  setRoleOpen(false)
                }}
                className="relative inline-flex h-8.5 w-8.5 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-alt)] hover:text-[var(--text-primary)] cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-bold text-white tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 top-10 z-40 w-80 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl">
                  <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3.5 py-2.5">
                    <span className="text-xs font-semibold text-[var(--text-primary)]">Notifications & Queue</span>
                    <button
                      onClick={markAllNotificationsRead}
                      className="text-[11px] font-medium text-pine-700 hover:underline cursor-pointer"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-subtle)]">
                    {notifications.length === 0 ? (
                      <div className="px-4 py-6 text-center text-xs text-[var(--text-muted)]">All caught up.</div>
                    ) : (
                      notifications.slice(0, 10).map((n) => (
                        <button
                          key={n.id}
                          onClick={() => {
                            markNotificationRead(n.id)
                            setNotifOpen(false)
                            if (n.linkTo) navigate(n.linkTo)
                          }}
                          className={cn(
                            'flex w-full flex-col gap-0.5 px-3.5 py-2.5 text-left hover:bg-[var(--bg-surface-alt)] cursor-pointer',
                            !n.read && 'bg-pine-50/40 dark:bg-pine-950/20',
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-[var(--text-primary)]">{n.title}</span>
                            {!n.read && <span className="h-1.5 w-1.5 rounded-full bg-pine-600 shrink-0" />}
                          </div>
                          <span className="text-[11px] text-[var(--text-muted)]">{n.message}</span>
                          <span className="text-[10px] text-[var(--text-muted)]">{formatDateTime(n.timestamp)}</span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Role Switcher */}
            <div className="relative">
              <button
                onClick={() => {
                  setRoleOpen((v) => !v)
                  setNotifOpen(false)
                }}
                className="flex h-8.5 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] px-2.5 text-xs hover:border-[var(--border-strong)] cursor-pointer"
              >
                <UserCheck className="h-3.5 w-3.5 text-pine-700" />
                <div className="hidden sm:flex flex-col items-start leading-none">
                  <span className="font-medium text-[var(--text-primary)]">{activeRoleMeta.defaultUser}</span>
                  <span className="text-[10px] text-[var(--text-muted)]">{activeRoleMeta.label}</span>
                </div>
              </button>
              {roleOpen && (
                <div className="absolute right-0 top-10 z-40 w-72 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-2 shadow-xl">
                  <div className="px-2 pb-1.5 pt-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Switch Demo Role (Simulated)
                  </div>
                  <div className="space-y-0.5">
                    {ROLES.map((r) => (
                      <button
                        key={r.id}
                        onClick={() => {
                          setRole(r.id)
                          setRoleOpen(false)
                        }}
                        className={cn(
                          'flex w-full flex-col rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer',
                          settings.activeRole === r.id
                            ? 'bg-pine-100 text-pine-900 dark:bg-pine-900/60 dark:text-pine-100'
                            : 'hover:bg-[var(--bg-surface-alt)] text-[var(--text-primary)]',
                        )}
                      >
                        <div className="flex items-center justify-between text-xs font-medium">
                          <span>{r.label}</span>
                          <span className="text-[10px] opacity-75">{r.defaultUser}</span>
                        </div>
                        <span className="mt-0.5 text-[10px] text-[var(--text-muted)]">{r.description}</span>
                      </button>
                    ))}
                  </div>
                  <div className="mt-2 border-t border-[var(--border-subtle)] px-2 pt-2 text-[10px] text-[var(--text-muted)]">
                    Frontend-only role simulation; not production authentication.
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable page body */}
        <main className="flex-1 overflow-y-auto px-4 py-5 sm:px-6 lg:px-7">
          <div className="mx-auto max-w-[1440px]">{children}</div>
          <footer className="mt-8 border-t border-[var(--border-subtle)] pt-3 pb-2 text-[11px] text-[var(--text-muted)] flex flex-wrap items-center justify-between gap-2 no-print">
            <span>
              LEO TimberTrack · Product #128 · Powered by{' '}
              <a
                href="https://www.legendaryone.in"
                target="_blank"
                rel="noreferrer"
                className="font-medium text-walnut-700 hover:underline dark:text-walnut-300"
              >
                Legendary One
              </a>
            </span>
            <span>All figures & records are local browser demonstration data.</span>
          </footer>
        </main>
      </div>
      <ToastViewport />
    </div>
  )
}
