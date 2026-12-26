// Domain types for LEO TimberTrack (Product #128 | Legendary One)
// All records represent manually entered fictional demonstration data.

export type UserRole =
  | 'yard_owner'
  | 'procurement_clerk'
  | 'estimator'
  | 'workshop_recorder'
  | 'sales_manager'

export type LengthUnit = 'ft' | 'm' | 'cm' | 'in' | 'mm'
export type VolumeUnit = 'cft' | 'm3'
export type VolumeFormula = 'hoppus' | 'cylindrical' | 'manual'

export type LogCondition =
  | 'Sound / Straight'
  | 'Minor Knot'
  | 'Surface Check'
  | 'Tapered'
  | 'Damaged / Hold'

export type IntakeStatus =
  | 'draft'
  | 'pending_review'
  | 'approved'
  | 'held'
  | 'rejected'
  | 'allocated'
  | 'archived'

export type BoardStatus =
  | 'available'
  | 'reserved'
  | 'held'
  | 'rejected'
  | 'reworked'
  | 'delivered'
  | 'archived'

export type MovementType =
  | 'intake_receipt'
  | 'cut_output'
  | 'reserve'
  | 'release'
  | 'transfer'
  | 'dispatch'
  | 'return_restock'
  | 'adjustment'

export type AdjustmentStatus =
  | 'posted'
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'reversed'

export type CutJobStage =
  | 'planned'
  | 'allocated'
  | 'output_recorded'
  | 'quality_graded'
  | 'closed'
  | 'cancelled'

export type OrderStatus =
  | 'quote'
  | 'confirmed'
  | 'reserved'
  | 'partially_dispatched'
  | 'dispatched'
  | 'invoiced'
  | 'closed'
  | 'cancelled'

export type PaymentStatus = 'unpaid' | 'partial' | 'paid' | 'refunded'

export type CostStatus = 'draft' | 'posted' | 'reconciled' | 'voided'

export interface AuditEntry {
  id: string
  timestamp: string
  actorName: string
  actorRole: UserRole
  action: string
  entityType:
    | 'intake'
    | 'catalogue'
    | 'stock'
    | 'cut_job'
    | 'order'
    | 'cost'
    | 'supplier'
    | 'buyer'
    | 'settings'
    | 'system'
  entityId: string
  entityRef: string
  summary: string
  previousValue?: string
  newValue?: string
}

export interface NotificationItem {
  id: string
  title: string
  message: string
  severity: 'info' | 'warning' | 'danger' | 'success'
  timestamp: string
  read: boolean
  linkTo?: string
}

export interface Branch {
  id: string
  code: string
  name: string
  city: string
  state: string
  address: string
  phone: string
}

export interface Supplier {
  id: string
  code: string
  alias: string
  contactName: string
  phone: string
  city: string
  state: string
  notes: string
  active: boolean
}

export interface Buyer {
  id: string
  code: string
  alias: string
  contactName: string
  phone: string
  city: string
  state: string
  creditTermsDays: number
  notes: string
  active: boolean
}

export interface PurchaseLot {
  id: string
  lotNumber: string
  supplierId: string
  branchId: string
  receiveDate: string
  totalLogs: number
  notes: string
  status: 'open' | 'closed'
}

export interface LogIntakeRecord {
  id: string
  refId: string
  supplierId: string
  lotId: string
  branchId: string
  speciesLabel: string
  logId: string
  length: number
  diameter: number // mid-diameter or girth equivalent based on label
  girth?: number // optional circumference for Hoppus quarter-girth
  dimensionUnit: LengthUnit
  volumeFormula: VolumeFormula
  volumeUnit: VolumeUnit
  volumeEstimate: number
  pricePerUnit: number
  totalPrice: number
  receiveDate: string
  condition: LogCondition
  location: string
  status: IntakeStatus
  notes: string
  reviewerNote?: string
  revision: number
  createdAt: string
  updatedAt: string
  archived: boolean
}

export interface BoardCatalogueRecord {
  id: string
  refId: string
  boardSku: string
  materialLabel: string
  length: number
  width: number
  thickness: number
  dimensionUnit: LengthUnit
  pieceCount: number
  volumeCft: number // normalized cft total for pieceCount
  grade: string
  sourceLogId?: string // links to LogIntakeRecord.id
  sourceCutJobId?: string // links to CutJobRecord.id
  branchId: string
  location: string
  unitPrice: number // price per piece or per cft depending on pricingBasis
  pricingBasis: 'per_piece' | 'per_cft'
  status: BoardStatus
  notes: string
  revision: number
  createdAt: string
  updatedAt: string
  archived: boolean
}

export interface StockAllocationRecord {
  id: string
  refId: string
  itemType: 'log' | 'board'
  itemId: string // LogIntakeRecord.id or BoardCatalogueRecord.id
  itemRefLabel: string // human-readable logId or boardSku
  branchId: string
  location: string
  totalQty: number
  availableQty: number
  reservedQty: number
  unitLabel: string // 'pcs' | 'cft' | 'm3'
  volumeCft: number
  reservedVolumeCft: number
  orderId?: string // linked order if reserved
  movementType: MovementType
  adjustmentStatus: AdjustmentStatus
  notes: string
  lastEventDate: string
  createdAt: string
  updatedAt: string
}

export interface StockMovement {
  id: string
  stockId: string
  itemRefLabel: string
  movementType: MovementType
  quantityDelta: number
  volumeDeltaCft: number
  fromLocation?: string
  toLocation?: string
  orderId?: string
  cutJobId?: string
  reason: string
  status: AdjustmentStatus
  actorName: string
  actorRole: UserRole
  timestamp: string
}

export interface CutOutputLine {
  id: string
  boardSku: string
  materialLabel: string
  length: number
  width: number
  thickness: number
  dimensionUnit: LengthUnit
  pieceCount: number
  grade: string
  volumeCft: number
  unitPrice: number
  location: string
  createdBoardId?: string
}

export interface CutJobRecord {
  id: string
  refId: string
  jobNumber: string
  orderId?: string
  branchId: string
  allocatedLogIds: string[] // LogIntakeRecord.id[]
  inputVolumeCft: number
  pieceRequirements: string
  outputLines: CutOutputLine[]
  outputVolumeCft: number
  offcutVolumeCft: number
  wastageReason: string
  stage: CutJobStage
  assignedRecorder: string
  scheduledDate: string
  completedDate?: string
  notes: string
  revision: number
  createdAt: string
  updatedAt: string
  archived: boolean
}

export interface OrderLineItem {
  id: string
  boardId: string // BoardCatalogueRecord.id
  boardSku: string
  materialLabel: string
  grade: string
  orderedQty: number
  deliveredQty: number
  returnedQty: number
  unitPrice: number
  pricingBasis: 'per_piece' | 'per_cft'
  volumeCft: number
  lineTotal: number
}

export interface PaymentEntry {
  id: string
  date: string
  amount: number
  method: 'Bank Transfer (Demo)' | 'Cheque (Demo)' | 'Cash (Demo)' | 'UPI (Demo)'
  reference: string
  notes: string
  recordedBy: string
  reversed?: boolean
}

export interface OrderRecord {
  id: string
  refId: string
  orderNumber: string
  buyerId: string
  branchId: string
  items: OrderLineItem[]
  orderDate: string
  dueDate: string
  subtotal: number
  discountAmount: number
  totalAmount: number
  paidAmount: number
  balanceAmount: number
  invoiceNumber?: string
  invoiceDate?: string
  paymentStatus: PaymentStatus
  payments: PaymentEntry[]
  status: OrderStatus
  notes: string
  revision: number
  createdAt: string
  updatedAt: string
  archived: boolean
}

export interface LotCostRecord {
  id: string
  refId: string
  lotId: string
  branchId: string
  purchaseCost: number
  labourCostInput: number
  handlingCostInput: number
  otherCostInput: number
  totalCost: number
  outputEstimateCft: number
  inputVolumeCft: number
  wastageCategory: string
  wastageVolumeCft: number
  invoiceAmount: number
  paidAmount: number
  balanceAmount: number
  estimatedMargin: number
  estimatedMarginPct: number
  status: CostStatus
  notes: string
  recordedDate: string
  createdAt: string
  updatedAt: string
  archived: boolean
}

export interface DictionaryConfig {
  species: string[]
  grades: string[]
  conditions: LogCondition[]
  locations: string[]
  wastageTags: string[]
}

export interface NumberingConfig {
  intakePrefix: string
  boardPrefix: string
  stockPrefix: string
  cutJobPrefix: string
  orderPrefix: string
  invoicePrefix: string
  costPrefix: string
  lotPrefix: string
}

export interface BusinessSettings {
  companyName: string
  brandTagline: string
  gstinLabel: string // fictional demo label
  phone: string
  email: string
  address: string
  currency: 'INR'
  defaultVolumeFormula: VolumeFormula
  defaultVolumeUnit: VolumeUnit
  defaultLengthUnit: LengthUnit
  roundingDecimals: number
  workingHours: string
  requireApprovalForAdjustments: boolean
  requireApprovalForIntake: boolean
  invoiceFooterNote: string
  theme: 'light' | 'dark'
  notificationsEnabled: boolean
  defaultBranchId: string
  activeRole: UserRole
  activeUserName: string
  branches: Branch[]
  dictionaries: DictionaryConfig
  numbering: NumberingConfig
}

export interface TimberTrackState {
  schemaVersion: number
  settings: BusinessSettings
  suppliers: Supplier[]
  buyers: Buyer[]
  purchaseLots: PurchaseLot[]
  intakes: LogIntakeRecord[]
  boards: BoardCatalogueRecord[]
  stockItems: StockAllocationRecord[]
  stockMovements: StockMovement[]
  cutJobs: CutJobRecord[]
  orders: OrderRecord[]
  costs: LotCostRecord[]
  auditLog: AuditEntry[]
  notifications: NotificationItem[]
}
