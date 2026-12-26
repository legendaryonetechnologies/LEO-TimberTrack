import type { UserRole } from '../types/domain'

export type PermissionAction =
  | 'intake:read'
  | 'intake:write'
  | 'intake:approve'
  | 'catalogue:read'
  | 'catalogue:write'
  | 'stock:read'
  | 'stock:write'
  | 'stock:approve_adjustment'
  | 'cut_job:read'
  | 'cut_job:write'
  | 'cut_job:close'
  | 'order:read'
  | 'order:write'
  | 'order:dispatch'
  | 'order:return'
  | 'cost:read'
  | 'cost:write'
  | 'reports:read'
  | 'reports:export'
  | 'settings:manage'
  | 'data:backup_restore'
  | 'record:archive'

export interface RoleMeta {
  id: UserRole
  label: string
  defaultUser: string
  description: string
}

export const ROLES: RoleMeta[] = [
  {
    id: 'yard_owner',
    label: 'Yard owner',
    defaultUser: 'Arjun Sundaram',
    description: 'Full demonstration control across all yard modules, approvals, costing, and settings.',
  },
  {
    id: 'procurement_clerk',
    label: 'Procurement clerk',
    defaultUser: 'Kavitha Rajan',
    description: 'Registers supplier log intakes, lots, and views catalogue & stock status.',
  },
  {
    id: 'estimator',
    label: 'Estimator',
    defaultUser: 'Prakash Venkat',
    description: 'Manages board catalogue dimensions, cut job planning, quotes, and lot costing.',
  },
  {
    id: 'workshop_recorder',
    label: 'Workshop recorder',
    defaultUser: 'Senthil Murugan',
    description: 'Records cut job outputs, offcuts, grades, and internal stock movements.',
  },
  {
    id: 'sales_manager',
    label: 'Sales manager',
    defaultUser: 'Deepa Narayanan',
    description: 'Creates buyer orders, reserves/dispatches stock, invoices, and handles returns.',
  },
]

const ALL_PERMISSIONS: PermissionAction[] = [
  'intake:read',
  'intake:write',
  'intake:approve',
  'catalogue:read',
  'catalogue:write',
  'stock:read',
  'stock:write',
  'stock:approve_adjustment',
  'cut_job:read',
  'cut_job:write',
  'cut_job:close',
  'order:read',
  'order:write',
  'order:dispatch',
  'order:return',
  'cost:read',
  'cost:write',
  'reports:read',
  'reports:export',
  'settings:manage',
  'data:backup_restore',
  'record:archive',
]

export const ROLE_PERMISSIONS: Record<UserRole, PermissionAction[]> = {
  yard_owner: ALL_PERMISSIONS,
  procurement_clerk: [
    'intake:read',
    'intake:write',
    'catalogue:read',
    'stock:read',
    'cost:read',
    'reports:read',
  ],
  estimator: [
    'intake:read',
    'catalogue:read',
    'catalogue:write',
    'stock:read',
    'cut_job:read',
    'cut_job:write',
    'order:read',
    'order:write',
    'cost:read',
    'cost:write',
    'reports:read',
    'reports:export',
  ],
  workshop_recorder: [
    'intake:read',
    'catalogue:read',
    'catalogue:write',
    'stock:read',
    'stock:write',
    'cut_job:read',
    'cut_job:write',
    'cut_job:close',
    'reports:read',
  ],
  sales_manager: [
    'catalogue:read',
    'stock:read',
    'stock:write',
    'cut_job:read',
    'order:read',
    'order:write',
    'order:dispatch',
    'order:return',
    'reports:read',
    'reports:export',
  ],
}

export function can(role: UserRole, action: PermissionAction): boolean {
  return ROLE_PERMISSIONS[role]?.includes(action) ?? false
}

export function getRoleMeta(role: UserRole): RoleMeta {
  return ROLES.find((r) => r.id === role) ?? ROLES[0]
}
