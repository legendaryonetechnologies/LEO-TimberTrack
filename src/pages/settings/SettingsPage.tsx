import { useRef, useState } from 'react'
import { Download, Upload, RotateCcw, ShieldCheck, Save } from 'lucide-react'
import { useTimberStore } from '../../store/useTimberStore'
import { ROLES, ROLE_PERMISSIONS } from '../../lib/permissions'
import { exportJSONFile } from '../../lib/exports'
import { validateBackupIntegrity } from '../../lib/validation'
import { formatDateTime } from '../../lib/format'
import type { LengthUnit, TimberTrackState, VolumeFormula, VolumeUnit } from '../../types/domain'
import {
  Button,
  Card,
  ConfirmDialog,
  Field,
  Input,
  Select,
  Tabs,
  Textarea,
  toast,
} from '../../components/ui/primitives'
import { PageHeader } from '../../components/shared/PageChrome'

export function SettingsPage() {
  const store = useTimberStore()
  const { settings, auditLog, updateSettings, restoreState, resetDemoData } = store

  const [tab, setTab] = useState<'profile' | 'rules' | 'roles' | 'data' | 'audit'>('profile')
  const [profile, setProfile] = useState({
    companyName: settings.companyName,
    gstinLabel: settings.gstinLabel,
    phone: settings.phone,
    email: settings.email,
    address: settings.address,
    workingHours: settings.workingHours,
    invoiceFooterNote: settings.invoiceFooterNote,
  })
  const [rules, setRules] = useState({
    defaultVolumeFormula: settings.defaultVolumeFormula,
    defaultVolumeUnit: settings.defaultVolumeUnit,
    defaultLengthUnit: settings.defaultLengthUnit,
    roundingDecimals: settings.roundingDecimals,
    requireApprovalForIntake: settings.requireApprovalForIntake,
    requireApprovalForAdjustments: settings.requireApprovalForAdjustments,
  })
  const [resetConfirm, setResetConfirm] = useState(false)
  const [restorePreview, setRestorePreview] = useState<{
    data: TimberTrackState
    summary: string
    warnings: string[]
  } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const handleBackup = () => {
    const snapshot: TimberTrackState = {
      schemaVersion: store.schemaVersion,
      settings: store.settings,
      suppliers: store.suppliers,
      buyers: store.buyers,
      purchaseLots: store.purchaseLots,
      intakes: store.intakes,
      boards: store.boards,
      stockItems: store.stockItems,
      stockMovements: store.stockMovements,
      cutJobs: store.cutJobs,
      orders: store.orders,
      costs: store.costs,
      auditLog: store.auditLog,
      notifications: store.notifications,
    }
    exportJSONFile('leo-timbertrack-backup.json', snapshot)
    toast('Workspace JSON backup downloaded.')
  }

  const handleFileSelected = async (file: File) => {
    try {
      const text = await file.text()
      const parsed = JSON.parse(text)
      const check = validateBackupIntegrity(parsed)
      if (!check.ok || !check.summary) {
        return toast(check.error ?? 'Invalid backup JSON file.', 'error')
      }
      const s = check.summary
      setRestorePreview({
        data: parsed as TimberTrackState,
        summary: `${s.intakes} intakes, ${s.boards} boards, ${s.stockItems} stock rows, ${s.cutJobs} cut jobs, ${s.orders} orders, ${s.costs} cost rows.`,
        warnings: check.warnings,
      })
    } catch {
      toast('Could not parse JSON file. Existing data was not modified.', 'error')
    }
  }

  return (
    <div>
      <PageHeader
        title="Settings & Administration"
        subtitle="Business profile, calculation defaults, simulated role permissions, local JSON backup/restore, and audit history."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Settings & Data' }]}
      />

      <div className="mb-5">
        <Tabs
          tabs={[
            { id: 'profile', label: 'Business Profile' },
            { id: 'rules', label: 'Units & Rules' },
            { id: 'roles', label: 'Role Matrix' },
            { id: 'data', label: 'Backup & Data' },
            { id: 'audit', label: 'Audit History', count: auditLog.length },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>

      {tab === 'profile' && (
        <Card className="p-5 max-w-2xl space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Company Name" required>
              <Input value={profile.companyName} onChange={(e) => setProfile({ ...profile, companyName: e.target.value })} />
            </Field>
            <Field label="Tax / Registration Label (Demo)">
              <Input value={profile.gstinLabel} onChange={(e) => setProfile({ ...profile, gstinLabel: e.target.value })} />
            </Field>
            <Field label="Phone (Demo)">
              <Input value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} />
            </Field>
            <Field label="Email (Demo)">
              <Input value={profile.email} onChange={(e) => setProfile({ ...profile, email: e.target.value })} />
            </Field>
          </div>
          <Field label="Address">
            <Input value={profile.address} onChange={(e) => setProfile({ ...profile, address: e.target.value })} />
          </Field>
          <Field label="Working Hours">
            <Input value={profile.workingHours} onChange={(e) => setProfile({ ...profile, workingHours: e.target.value })} />
          </Field>
          <Field label="Invoice Print Footer Note">
            <Textarea rows={2} value={profile.invoiceFooterNote} onChange={(e) => setProfile({ ...profile, invoiceFooterNote: e.target.value })} />
          </Field>
          <Button
            variant="primary"
            onClick={() => {
              updateSettings(profile)
              toast('Business profile saved.')
            }}
          >
            <Save className="h-4 w-4" /> Save Profile
          </Button>
        </Card>
      )}

      {tab === 'rules' && (
        <Card className="p-5 max-w-2xl space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Default Volume Formula">
              <Select value={rules.defaultVolumeFormula} onChange={(e) => setRules({ ...rules, defaultVolumeFormula: e.target.value as VolumeFormula })}>
                <option value="hoppus">Hoppus Quarter-Girth</option>
                <option value="cylindrical">Cylindrical</option>
                <option value="manual">Manual Entry</option>
              </Select>
            </Field>
            <Field label="Default Volume Unit">
              <Select value={rules.defaultVolumeUnit} onChange={(e) => setRules({ ...rules, defaultVolumeUnit: e.target.value as VolumeUnit })}>
                <option value="cft">cft (Cubic Feet)</option>
                <option value="m3">m³ (Cubic Meters)</option>
              </Select>
            </Field>
            <Field label="Default Dimension Unit">
              <Select value={rules.defaultLengthUnit} onChange={(e) => setRules({ ...rules, defaultLengthUnit: e.target.value as LengthUnit })}>
                <option value="ft">ft</option>
                <option value="mm">mm</option>
                <option value="cm">cm</option>
                <option value="in">in</option>
                <option value="m">m</option>
              </Select>
            </Field>
            <Field label="Rounding Decimals">
              <Input type="number" min="0" max="4" value={rules.roundingDecimals} onChange={(e) => setRules({ ...rules, roundingDecimals: Number(e.target.value) })} />
            </Field>
          </div>
          <div className="space-y-2 pt-2 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={rules.requireApprovalForIntake}
                onChange={(e) => setRules({ ...rules, requireApprovalForIntake: e.target.checked })}
                className="accent-pine-700"
              />
              Require approval before newly registered logs post into stock
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={rules.requireApprovalForAdjustments}
                onChange={(e) => setRules({ ...rules, requireApprovalForAdjustments: e.target.checked })}
                className="accent-pine-700"
              />
              Require Yard owner approval for stock adjustments by non-admin roles
            </label>
          </div>
          <Button
            variant="primary"
            onClick={() => {
              updateSettings(rules)
              toast('Unit & workflow rules saved.')
            }}
          >
            <Save className="h-4 w-4" /> Save Rules
          </Button>
        </Card>
      )}

      {tab === 'roles' && (
        <Card className="p-5">
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>
              Simulated frontend permission matrix only — not production authentication or security enforcement.
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
                <tr>
                  <th className="py-2 text-left">Role</th>
                  <th className="py-2 text-left">Default Demo User</th>
                  <th className="py-2 text-left">Granted Permissions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {ROLES.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 font-semibold">{r.label}</td>
                    <td className="py-3 text-[var(--text-secondary)]">{r.defaultUser}</td>
                    <td className="py-3">
                      <div className="flex flex-wrap gap-1">
                        {ROLE_PERMISSIONS[r.id].slice(0, 8).map((p) => (
                          <span key={p} className="rounded bg-[var(--badge-cream-bg)] px-1.5 py-0.5 font-mono text-[10px]">
                            {p}
                          </span>
                        ))}
                        {ROLE_PERMISSIONS[r.id].length > 8 && (
                          <span className="text-[10px] text-[var(--text-muted)]">
                            +{ROLE_PERMISSIONS[r.id].length - 8} more
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'data' && (
        <div className="grid grid-cols-1 gap-5 max-w-2xl">
          <Card className="p-5 space-y-3">
            <h2 className="text-sm font-semibold">Local Browser Backup & Restore</h2>
            <p className="text-xs text-[var(--text-muted)]">
              All records persist in browser LocalStorage. Export a validated JSON backup or restore a previous snapshot. Invalid files will never overwrite existing data.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" size="sm" onClick={handleBackup}>
                <Download className="h-3.5 w-3.5" /> Export JSON Backup
              </Button>
              <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()}>
                <Upload className="h-3.5 w-3.5" /> Restore JSON Backup
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept=".json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) handleFileSelected(file)
                  e.target.value = ''
                }}
              />
            </div>

            {restorePreview && (
              <div className="mt-3 rounded-lg border border-pine-300 bg-pine-50 p-3 text-xs space-y-2 dark:bg-pine-950/40">
                <div className="font-semibold text-pine-900 dark:text-pine-100">Ready to Restore Backup</div>
                <div className="text-[var(--text-secondary)]">{restorePreview.summary}</div>
                {restorePreview.warnings.length > 0 && (
                  <div className="text-amber-700 text-[11px]">
                    Warnings: {restorePreview.warnings.slice(0, 3).join(' ')}
                  </div>
                )}
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      restoreState(restorePreview.data)
                      setRestorePreview(null)
                      toast('Backup restored successfully.')
                    }}
                  >
                    Confirm Restore
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setRestorePreview(null)}>
                    Cancel
                  </Button>
                </div>
              </div>
            )}
          </Card>

          <Card className="p-5 border-red-200 dark:border-red-900 space-y-3">
            <h2 className="text-sm font-semibold text-red-700 dark:text-red-400">Reset Demo Data</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Clears all edits made in this browser and restores the original realistic Tamil Nadu timber yard demonstration dataset.
            </p>
            <Button variant="danger" size="sm" onClick={() => setResetConfirm(true)}>
              <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Data
            </Button>
          </Card>
        </div>
      )}

      {tab === 'audit' && (
        <Card className="divide-y divide-[var(--border-subtle)]">
          {auditLog.map((a) => (
            <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="rounded bg-[var(--badge-cream-bg)] px-1.5 py-0.5 font-mono text-[10px]">
                  {a.action}
                </span>
                <span className="font-mono text-[11px] font-semibold text-walnut-700 dark:text-walnut-300">
                  {a.entityRef}
                </span>
                <span className="text-[var(--text-primary)]">{a.summary}</span>
              </div>
              <span className="text-[11px] text-[var(--text-muted)] shrink-0">
                {a.actorName} ({a.actorRole.replace('_', ' ')}) · {formatDateTime(a.timestamp)}
              </span>
            </div>
          ))}
        </Card>
      )}

      <ConfirmDialog
        open={resetConfirm}
        onClose={() => setResetConfirm(false)}
        onConfirm={() => {
          resetDemoData()
          toast('Workspace reset to initial demo dataset.', 'info')
        }}
        title="Reset all demo data?"
        message="This will permanently erase any records you created or edited in local browser storage and restore the default seed data."
        confirmLabel="Yes, Reset Data"
        danger
      />
    </div>
  )
}
