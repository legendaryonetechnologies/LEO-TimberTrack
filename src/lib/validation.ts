import { z } from 'zod'

export const logIntakeSchema = z.object({
  supplierId: z.string().min(1, 'Supplier is required'),
  lotId: z.string().min(1, 'Purchase lot is required'),
  branchId: z.string().min(1, 'Branch is required'),
  speciesLabel: z.string().min(1, 'Species label is required'),
  logId: z.string().trim().min(2, 'Log ID is required (min 2 chars)'),
  length: z.number().positive('Length must be greater than 0'),
  diameter: z.number().positive('Diameter must be greater than 0'),
  girth: z.number().nonnegative('Girth cannot be negative').optional(),
  dimensionUnit: z.enum(['ft', 'm', 'cm', 'in', 'mm']),
  volumeFormula: z.enum(['hoppus', 'cylindrical', 'manual']),
  volumeUnit: z.enum(['cft', 'm3']),
  volumeEstimate: z.number().positive('Volume estimate must be greater than 0'),
  pricePerUnit: z.number().nonnegative('Price cannot be negative'),
  receiveDate: z.string().min(1, 'Receive date is required'),
  condition: z.enum([
    'Sound / Straight',
    'Minor Knot',
    'Surface Check',
    'Tapered',
    'Damaged / Hold',
  ]),
  location: z.string().min(1, 'Location is required'),
  notes: z.string().optional(),
})

export const boardCatalogueSchema = z.object({
  boardSku: z.string().trim().min(2, 'Board SKU is required'),
  materialLabel: z.string().min(1, 'Material label is required'),
  length: z.number().positive('Length must be greater than 0'),
  width: z.number().positive('Width must be greater than 0'),
  thickness: z.number().positive('Thickness must be greater than 0'),
  dimensionUnit: z.enum(['ft', 'm', 'cm', 'in', 'mm']),
  pieceCount: z.number().int('Piece count must be a whole number').nonnegative('Cannot be negative'),
  grade: z.string().min(1, 'Grade is required'),
  sourceLogId: z.string().optional(),
  branchId: z.string().min(1, 'Branch is required'),
  location: z.string().min(1, 'Location is required'),
  unitPrice: z.number().nonnegative('Unit price cannot be negative'),
  pricingBasis: z.enum(['per_piece', 'per_cft']),
  status: z.enum([
    'available',
    'reserved',
    'held',
    'rejected',
    'reworked',
    'delivered',
    'archived',
  ]),
  notes: z.string().optional(),
})

export const backupStateSchema = z.object({
  schemaVersion: z.number().int().positive(),
  settings: z.object({
    companyName: z.string().min(1),
    activeRole: z.string(),
    branches: z.array(z.object({ id: z.string(), name: z.string() }).passthrough()).min(1),
  }).passthrough(),
  suppliers: z.array(z.object({ id: z.string(), alias: z.string() }).passthrough()),
  buyers: z.array(z.object({ id: z.string(), alias: z.string() }).passthrough()),
  purchaseLots: z.array(z.object({ id: z.string(), lotNumber: z.string() }).passthrough()),
  intakes: z.array(z.object({ id: z.string(), logId: z.string(), supplierId: z.string() }).passthrough()),
  boards: z.array(z.object({ id: z.string(), boardSku: z.string() }).passthrough()),
  stockItems: z.array(z.object({ id: z.string(), itemId: z.string() }).passthrough()),
  stockMovements: z.array(z.object({ id: z.string(), stockId: z.string() }).passthrough()),
  cutJobs: z.array(z.object({ id: z.string(), jobNumber: z.string() }).passthrough()),
  orders: z.array(z.object({ id: z.string(), orderNumber: z.string(), buyerId: z.string() }).passthrough()),
  costs: z.array(z.object({ id: z.string(), lotId: z.string() }).passthrough()),
  auditLog: z.array(z.object({ id: z.string() }).passthrough()),
  notifications: z.array(z.object({ id: z.string() }).passthrough()),
})

export function validateBackupIntegrity(raw: unknown): {
  ok: boolean
  error?: string
  warnings: string[]
  summary?: {
    suppliers: number
    buyers: number
    intakes: number
    boards: number
    stockItems: number
    cutJobs: number
    orders: number
    costs: number
  }
} {
  const parsed = backupStateSchema.safeParse(raw)
  if (!parsed.success) {
    const first = parsed.error.issues[0]
    return {
      ok: false,
      error: `Invalid schema at "${first.path.join('.')}": ${first.message}`,
      warnings: [],
    }
  }
  const d = parsed.data
  const warnings: string[] = []
  const supplierIds = new Set(d.suppliers.map((s) => s.id))
  const buyerIds = new Set(d.buyers.map((b) => b.id))

  for (const i of d.intakes) {
    if (!supplierIds.has(i.supplierId)) {
      warnings.push(`Intake log "${i.logId}" references missing supplier ID "${i.supplierId}".`)
    }
  }
  for (const o of d.orders) {
    if (!buyerIds.has(o.buyerId)) {
      warnings.push(`Order "${o.orderNumber}" references missing buyer ID "${o.buyerId}".`)
    }
  }

  return {
    ok: true,
    warnings,
    summary: {
      suppliers: d.suppliers.length,
      buyers: d.buyers.length,
      intakes: d.intakes.length,
      boards: d.boards.length,
      stockItems: d.stockItems.length,
      cutJobs: d.cutJobs.length,
      orders: d.orders.length,
      costs: d.costs.length,
    },
  }
}
