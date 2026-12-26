import React from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, ArrowUpRight } from 'lucide-react'
import { cn } from '../ui/primitives'

export function PageHeader({
  title,
  subtitle,
  breadcrumbs,
  actions,
}: {
  title: string
  subtitle?: string
  breadcrumbs?: { label: string; to?: string }[]
  actions?: React.ReactNode
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {breadcrumbs && breadcrumbs.length > 0 && (
          <nav className="mb-1 flex items-center gap-1 text-[11px] text-[var(--text-muted)]" aria-label="Breadcrumb">
            {breadcrumbs.map((b, i) => (
              <React.Fragment key={i}>
                {i > 0 && <ChevronRight className="h-3 w-3 opacity-60" />}
                {b.to ? (
                  <Link to={b.to} className="hover:text-[var(--text-primary)] transition-colors">
                    {b.label}
                  </Link>
                ) : (
                  <span className="text-[var(--text-secondary)]">{b.label}</span>
                )}
              </React.Fragment>
            ))}
          </nav>
        )}
        <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">{title}</h1>
        {subtitle && <p className="mt-0.5 text-xs text-[var(--text-muted)]">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function MetricCard({
  label,
  value,
  sublabel,
  icon,
  tone = 'default',
  to,
}: {
  label: string
  value: string
  sublabel?: string
  icon?: React.ReactNode
  tone?: 'default' | 'pine' | 'walnut' | 'amber' | 'danger'
  to?: string
}) {
  const toneBorder = {
    default: 'border-l-walnut-400',
    pine: 'border-l-pine-700',
    walnut: 'border-l-walnut-700',
    amber: 'border-l-amber-600',
    danger: 'border-l-red-600',
  }[tone]

  const content = (
    <div
      className={cn(
        'group rounded-xl border border-[var(--border-subtle)] border-l-[3px] bg-[var(--bg-surface)] p-4 shadow-xs transition-all',
        toneBorder,
        to && 'hover:border-[var(--border-strong)] hover:shadow-sm cursor-pointer',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
          {label}
        </span>
        <div className="flex items-center gap-1 text-[var(--text-muted)]">
          {icon}
          {to && <ArrowUpRight className="h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-100" />}
        </div>
      </div>
      <div className="mt-2 text-xl font-semibold tracking-tight text-[var(--text-primary)] tabular-nums">
        {value}
      </div>
      {sublabel && <p className="mt-1 text-[11px] text-[var(--text-muted)] truncate">{sublabel}</p>}
    </div>
  )

  return to ? <Link to={to}>{content}</Link> : content
}
