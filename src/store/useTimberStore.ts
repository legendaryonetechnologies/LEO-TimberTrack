import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import type {
  AuditEntry,
  BoardCatalogueRecord,
  BoardStatus,
  Branch,
  BusinessSettings,
  Buyer,
  CutJobRecord,
  CutJobStage,
  CutOutputLine,
  IntakeStatus,
  LogIntakeRecord,
  LotCostRecord,
  MovementType,
  NotificationItem,
  OrderRecord,
  PaymentEntry,
  PurchaseLot,
  StockAllocationRecord,
  StockMovement,
  Supplier,
  TimberTrackState,
  UserRole,
} from '../types/domain'
import { createSeedState, SCHEMA_VERSION } from '../data/seedData'
import { generateId, nowISO, todayISO } from '../lib/format'
import { calculateMargin, roundTo } from '../lib/calculations'
import { getRoleMeta } from '../lib/permissions'

export interface ActionResult {
  ok: boolean
  error?: string
  id?: string
}

interface TimberStoreActions {
  // Meta / Role / Theme
  setRole: (role: UserRole) => void
  toggleTheme: () => void
  updateSettings: (patch: Partial<BusinessSettings>) => void
  addBranch: (branch: Omit<Branch, 'id'>) => ActionResult
  markNotificationRead: (id: string) => void
  markAllNotificationsRead: () => void

  // Reference entities
  addSupplier: (data: Omit<Supplier, 'id'>) => ActionResult
  updateSupplier: (id: string, patch: Partial<Supplier>) => ActionResult
  addBuyer: (data: Omit<Buyer, 'id'>) => ActionResult
  updateBuyer: (id: string, patch: Partial<Buyer>) => ActionResult
  addPurchaseLot: (data: Omit<PurchaseLot, 'id'>) => ActionResult

  // 01. Supplier & Log Intake
  addIntake: (data: Omit<LogIntakeRecord, 'id' | 'refId' | 'revision' | 'createdAt' | 'updatedAt' | 'archived'>) => ActionResult
  updateIntake: (id: string, patch: Partial<LogIntakeRecord>) => ActionResult
  reviewIntake: (id: string, decision: IntakeStatus, note?: string) => ActionResult
  archiveIntake: (id: string, archived: boolean) => ActionResult
  importIntakesBatch: (rows: Omit<LogIntakeRecord, 'id' | 'refId' | 'revision' | 'createdAt' | 'updatedAt' | 'archived'>[]) => { added: number; skipped: number; errors: string[] }

  // 02. Timber & Board Catalogue
  addBoard: (data: Omit<BoardCatalogueRecord, 'id' | 'refId' | 'revision' | 'createdAt' | 'updatedAt' | 'archived'>) => ActionResult
  updateBoard: (id: string, patch: Partial<BoardCatalogueRecord>) => ActionResult
  archiveBoard: (id: string, archived: boolean) => ActionResult

  // 03. Stock & Allocation
  reserveStock: (stockId: string, qty: number, orderId: string, reason: string) => ActionResult
  releaseStock: (stockId: string, qty: number, reason: string) => ActionResult
  transferStock: (stockId: string, toLocation: string, reason: string) => ActionResult
  adjustStock: (stockId: string, deltaQty: number, reason: string) => ActionResult
  approveStockAdjustment: (stockId: string, approve: boolean) => ActionResult

  // 04. Cut Job & Output Record
  addCutJob: (data: Omit<CutJobRecord, 'id' | 'refId' | 'revision' | 'createdAt' | 'updatedAt' | 'archived'>) => ActionResult
  updateCutJob: (id: string, patch: Partial<CutJobRecord>) => ActionResult
  transitionCutJobStage: (id: string, stage: CutJobStage) => ActionResult
  recordCutJobOutputs: (jobId: string, lines: Omit<CutOutputLine, 'id' | 'createdBoardId'>[], wastageReason: string) => ActionResult
  archiveCutJob: (id: string, archived: boolean) => ActionResult

  // 05. Orders & Dispatch
  addOrder: (data: Omit<OrderRecord, 'id' | 'refId' | 'revision' | 'createdAt' | 'updatedAt' | 'archived'>) => ActionResult
  updateOrder: (id: string, patch: Partial<OrderRecord>) => ActionResult
  reserveOrderStock: (orderId: string) => ActionResult
  dispatchOrder: (orderId: string) => ActionResult
  generateInvoice: (orderId: string) => ActionResult
  recordPayment: (orderId: string, payment: Omit<PaymentEntry, 'id' | 'recordedBy'>) => ActionResult
  reversePayment: (orderId: string, paymentId: string) => ActionResult
  processReturn: (orderId: string, itemId: string, returnQty: number, reason: string) => ActionResult
  cancelOrder: (orderId: string, reason: string) => ActionResult
  archiveOrder: (id: string, archived: boolean) => ActionResult

  // 06. Costs
  addCost: (data: Omit<LotCostRecord, 'id' | 'refId' | 'totalCost' | 'balanceAmount' | 'estimatedMargin' | 'estimatedMarginPct' | 'createdAt' | 'updatedAt' | 'archived'>) => ActionResult
  updateCost: (id: string, patch: Partial<LotCostRecord>) => ActionResult
  archiveCost: (id: string, archived: boolean) => ActionResult

  // Backup / Restore / Reset
  restoreState: (next: TimberTrackState) => ActionResult
  resetDemoData: () => void
}

type FullStore = TimberTrackState & TimberStoreActions

function makeAudit(
  state: TimberTrackState,
  action: string,
  entityType: AuditEntry['entityType'],
  entityId: string,
  entityRef: string,
  summary: string,
  previousValue?: string,
  newValue?: string,
): AuditEntry {
  return {
    id: generateId('AU'),
    timestamp: nowISO(),
    actorName: state.settings.activeUserName,
    actorRole: state.settings.activeRole,
    action,
    entityType,
    entityId,
    entityRef,
    summary,
    previousValue,
    newValue,
  }
}

function makeNotif(
  title: string,
  message: string,
  severity: NotificationItem['severity'],
  linkTo?: string,
): NotificationItem {
  return {
    id: generateId('NT'),
    title,
    message,
    severity,
    timestamp: nowISO(),
    read: false,
    linkTo,
  }
}

const STORAGE_KEY = 'leo-timbertrack-state-v1'

export const useTimberStore = create<FullStore>()(
  persist(
    (set, get) => ({
      ...createSeedState(),

      setRole: (role) =>
        set((s) => {
          const meta = getRoleMeta(role)
          return {
            settings: {
              ...s.settings,
              activeRole: role,
              activeUserName: meta.defaultUser,
            },
            auditLog: [
              makeAudit(
                s,
                'ROLE_SWITCHED',
                'settings',
                role,
                meta.label,
                `Switched demo session role to ${meta.label} (${meta.defaultUser}).`,
              ),
              ...s.auditLog,
            ].slice(0, 200),
          }
        }),

      toggleTheme: () =>
        set((s) => ({
          settings: {
            ...s.settings,
            theme: s.settings.theme === 'light' ? 'dark' : 'light',
          },
        })),

      updateSettings: (patch) =>
        set((s) => ({
          settings: { ...s.settings, ...patch },
          auditLog: [
            makeAudit(
              s,
              'SETTINGS_UPDATED',
              'settings',
              'SETTINGS',
              s.settings.companyName,
              'Updated application settings.',
            ),
            ...s.auditLog,
          ].slice(0, 200),
        })),

      addBranch: (branch) => {
        const s = get()
        if (s.settings.branches.some((b: Branch) => b.code.toLowerCase() === branch.code.toLowerCase())) {
          return { ok: false, error: 'Branch code already exists.' }
        }
        const id = generateId('BR')
        set((state) => ({
          settings: {
            ...state.settings,
            branches: [...state.settings.branches, { ...branch, id }],
          },
          auditLog: [
            makeAudit(state, 'BRANCH_ADDED', 'settings', id, branch.code, `Added branch ${branch.name}.`),
            ...state.auditLog,
          ].slice(0, 200),
        }))
        return { ok: true, id }
      },

      markNotificationRead: (id) =>
        set((s) => ({
          notifications: s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
        })),

      markAllNotificationsRead: () =>
        set((s) => ({
          notifications: s.notifications.map((n) => ({ ...n, read: true })),
        })),

      addSupplier: (data) => {
        const s = get()
        if (s.suppliers.some((x) => x.alias.toLowerCase() === data.alias.trim().toLowerCase())) {
          return { ok: false, error: 'Supplier alias already exists.' }
        }
        const id = generateId('SUP')
        set((state) => ({
          suppliers: [{ ...data, id }, ...state.suppliers],
          auditLog: [
            makeAudit(state, 'SUPPLIER_CREATED', 'supplier', id, data.alias, `Added supplier ${data.alias}.`),
            ...state.auditLog,
          ].slice(0, 200),
        }))
        return { ok: true, id }
      },

      updateSupplier: (id, patch) => {
        set((s) => ({
          suppliers: s.suppliers.map((x) => (x.id === id ? { ...x, ...patch } : x)),
        }))
        return { ok: true, id }
      },

      addBuyer: (data) => {
        const s = get()
        if (s.buyers.some((x) => x.alias.toLowerCase() === data.alias.trim().toLowerCase())) {
          return { ok: false, error: 'Buyer alias already exists.' }
        }
        const id = generateId('BUY')
        set((state) => ({
          buyers: [{ ...data, id }, ...state.buyers],
          auditLog: [
            makeAudit(state, 'BUYER_CREATED', 'buyer', id, data.alias, `Added buyer ${data.alias}.`),
            ...state.auditLog,
          ].slice(0, 200),
        }))
        return { ok: true, id }
      },

      updateBuyer: (id, patch) => {
        set((s) => ({
          buyers: s.buyers.map((x) => (x.id === id ? { ...x, ...patch } : x)),
        }))
        return { ok: true, id }
      },

      addPurchaseLot: (data) => {
        const s = get()
        if (s.purchaseLots.some((l) => l.lotNumber.toLowerCase() === data.lotNumber.trim().toLowerCase())) {
          return { ok: false, error: 'Purchase lot number already exists.' }
        }
        const id = generateId('LOT')
        set((state) => ({
          purchaseLots: [{ ...data, id }, ...state.purchaseLots],
          auditLog: [
            makeAudit(state, 'LOT_CREATED', 'intake', id, data.lotNumber, `Created purchase lot ${data.lotNumber}.`),
            ...state.auditLog,
          ].slice(0, 200),
        }))
        return { ok: true, id }
      },

      // 01. Supplier & Log Intake
      addIntake: (data) => {
        const s = get()
        if (s.intakes.some((x) => x.logId.toLowerCase() === data.logId.trim().toLowerCase() && !x.archived)) {
          return { ok: false, error: `Duplicate Log ID "${data.logId}" already exists.` }
        }
        if (data.volumeEstimate <= 0) {
          return { ok: false, error: 'Volume estimate must be greater than zero.' }
        }
        const id = generateId('IN')
        const seq = String(s.intakes.length + 101).padStart(4, '0')
        const refId = `${s.settings.numbering.intakePrefix}-2026-${seq}`
        const ts = nowISO()
        const status: IntakeStatus = s.settings.requireApprovalForIntake
          ? data.status === 'draft'
            ? 'draft'
            : 'pending_review'
          : 'approved'

        const rec: LogIntakeRecord = {
          ...data,
          id,
          refId,
          status,
          totalPrice: roundTo(data.volumeEstimate * data.pricePerUnit, 2),
          revision: 1,
          createdAt: ts,
          updatedAt: ts,
          archived: false,
        }

        const extraStock: StockAllocationRecord[] = []
        const extraMove: StockMovement[] = []
        if (status === 'approved') {
          const stId = generateId('ST')
          extraStock.push({
            id: stId,
            refId: `${s.settings.numbering.stockPrefix}-${String(s.stockItems.length + 1).padStart(4, '0')}`,
            itemType: 'log',
            itemId: id,
            itemRefLabel: rec.logId,
            branchId: rec.branchId,
            location: rec.location,
            totalQty: 1,
            availableQty: 1,
            reservedQty: 0,
            unitLabel: 'log',
            volumeCft: rec.volumeUnit === 'cft' ? rec.volumeEstimate : roundTo(rec.volumeEstimate / 0.0283168466, 2),
            reservedVolumeCft: 0,
            movementType: 'intake_receipt',
            adjustmentStatus: 'posted',
            notes: `Auto-created from approved intake ${rec.refId}.`,
            lastEventDate: rec.receiveDate,
            createdAt: ts,
            updatedAt: ts,
          })
          extraMove.push({
            id: generateId('MV'),
            stockId: stId,
            itemRefLabel: rec.logId,
            movementType: 'intake_receipt',
            quantityDelta: 1,
            volumeDeltaCft: rec.volumeUnit === 'cft' ? rec.volumeEstimate : roundTo(rec.volumeEstimate / 0.0283168466, 2),
            toLocation: rec.location,
            reason: `Approved log intake ${rec.refId}`,
            status: 'posted',
            actorName: s.settings.activeUserName,
            actorRole: s.settings.activeRole,
            timestamp: ts,
          })
        }

        set((state) => ({
          intakes: [rec, ...state.intakes],
          stockItems: [...extraStock, ...state.stockItems],
          stockMovements: [...extraMove, ...state.stockMovements],
          auditLog: [
            makeAudit(
              state,
              'INTAKE_CREATED',
              'intake',
              id,
              rec.logId,
              `Registered log ${rec.logId} (${rec.speciesLabel}, ${rec.volumeEstimate} ${rec.volumeUnit}).`,
            ),
            ...state.auditLog,
          ].slice(0, 200),
          notifications:
            status === 'pending_review'
              ? [
                  makeNotif(
                    `Review pending: ${rec.logId}`,
                    `${rec.speciesLabel} (${rec.volumeEstimate} ${rec.volumeUnit}) awaiting approval.`,
                    'warning',
                    `/intake/${id}`,
                  ),
                  ...state.notifications,
                ].slice(0, 40)
              : state.notifications,
        }))
        return { ok: true, id }
      },

      updateIntake: (id, patch) => {
        const s = get()
        const existing = s.intakes.find((x) => x.id === id)
        if (!existing) return { ok: false, error: 'Intake record not found.' }
        if (
          patch.logId &&
          patch.logId.toLowerCase() !== existing.logId.toLowerCase() &&
          s.intakes.some((x) => x.logId.toLowerCase() === patch.logId!.toLowerCase() && x.id !== id)
        ) {
          return { ok: false, error: `Log ID "${patch.logId}" already exists.` }
        }
        const vol = patch.volumeEstimate ?? existing.volumeEstimate
        const ppu = patch.pricePerUnit ?? existing.pricePerUnit
        set((state) => ({
          intakes: state.intakes.map((x) =>
            x.id === id
              ? {
                  ...x,
                  ...patch,
                  totalPrice: roundTo(vol * ppu, 2),
                  revision: x.revision + 1,
                  updatedAt: nowISO(),
                }
              : x,
          ),
          auditLog: [
            makeAudit(
              state,
              'INTAKE_UPDATED',
              'intake',
              id,
              existing.logId,
              `Updated intake record ${existing.logId} (rev ${existing.revision + 1}).`,
            ),
            ...state.auditLog,
          ].slice(0, 200),
        }))
        return { ok: true, id }
      },

      reviewIntake: (id, decision, note) => {
        const s = get()
        const existing = s.intakes.find((x) => x.id === id)
        if (!existing) return { ok: false, error: 'Intake record not found.' }
        const ts = nowISO()

        const alreadyInStock = s.stockItems.some((st) => st.itemType === 'log' && st.itemId === id)
        const extraStock: StockAllocationRecord[] = []
        const extraMove: StockMovement[] = []
        if (decision === 'approved' && !alreadyInStock) {
          const stId = generateId('ST')
          const volCft =
            existing.volumeUnit === 'cft'
              ? existing.volumeEstimate
              : roundTo(existing.volumeEstimate / 0.0283168466, 2)
          extraStock.push({
            id: stId,
            refId: `${s.settings.numbering.stockPrefix}-${String(s.stockItems.length + 1).padStart(4, '0')}`,
            itemType: 'log',
            itemId: id,
            itemRefLabel: existing.logId,
            branchId: existing.branchId,
            location: existing.location,
            totalQty: 1,
            availableQty: 1,
            reservedQty: 0,
            unitLabel: 'log',
            volumeCft: volCft,
            reservedVolumeCft: 0,
            movementType: 'intake_receipt',
            adjustmentStatus: 'posted',
            notes: `Stock receipt on approval of ${existing.refId}.`,
            lastEventDate: todayISO(),
            createdAt: ts,
            updatedAt: ts,
          })
          extraMove.push({
            id: generateId('MV'),
            stockId: stId,
            itemRefLabel: existing.logId,
            movementType: 'intake_receipt',
            quantityDelta: 1,
            volumeDeltaCft: volCft,
            toLocation: existing.location,
            reason: `Approved log intake ${existing.refId}`,
            status: 'posted',
            actorName: s.settings.activeUserName,
            actorRole: s.settings.activeRole,
            timestamp: ts,
          })
        }

        set((state) => ({
          intakes: state.intakes.map((x) =>
            x.id === id
              ? {
                  ...x,
                  status: decision,
                  reviewerNote: note ?? x.reviewerNote,
                  revision: x.revision + 1,
                  updatedAt: ts,
                }
              : x,
          ),
          stockItems: [...extraStock, ...state.stockItems],
          stockMovements: [...extraMove, ...state.stockMovements],
          auditLog: [
            makeAudit(
              state,
              'INTAKE_REVIEWED',
              'intake',
              id,
              existing.logId,
              `Marked ${existing.logId} as ${decision}${note ? `: ${note}` : '.'}`,
              existing.status,
              decision,
            ),
            ...state.auditLog,
          ].slice(0, 200),
          notifications: [
            makeNotif(
              `Log ${existing.logId} ${decision.replace('_', ' ')}`,
              note || `Status updated by ${s.settings.activeUserName}.`,
              decision === 'rejected' ? 'danger' : decision === 'held' ? 'warning' : 'success',
              `/intake/${id}`,
            ),
            ...state.notifications,
          ].slice(0, 40),
        }))
        return { ok: true, id }
      },

      archiveIntake: (id, archived) => {
        set((s) => ({
          intakes: s.intakes.map((x) =>
            x.id === id ? { ...x, archived, updatedAt: nowISO() } : x,
          ),
        }))
        return { ok: true, id }
      },

      importIntakesBatch: (rows) => {
        let added = 0
        let skipped = 0
        const errors: string[] = []
        rows.forEach((r, idx) => {
          const res = get().addIntake(r)
          if (res.ok) added++
          else {
            skipped++
            errors.push(`Row ${idx + 1}: ${res.error}`)
          }
        })
        return { added, skipped, errors }
      },

      // 02. Timber & Board Catalogue
      addBoard: (data) => {
        const s = get()
        if (s.boards.some((b) => b.boardSku.toLowerCase() === data.boardSku.trim().toLowerCase() && !b.archived)) {
          return { ok: false, error: `Board SKU "${data.boardSku}" already exists.` }
        }
        const id = generateId('BD')
        const seq = String(s.boards.length + 201).padStart(4, '0')
        const refId = `${s.settings.numbering.boardPrefix}-2026-${seq}`
        const ts = nowISO()
        const rec: BoardCatalogueRecord = {
          ...data,
          id,
          refId,
          revision: 1,
          createdAt: ts,
          updatedAt: ts,
          archived: false,
        }
        const stId = generateId('ST')
        const stockRec: StockAllocationRecord = {
          id: stId,
          refId: `${s.settings.numbering.stockPrefix}-${String(s.stockItems.length + 1).padStart(4, '0')}`,
          itemType: 'board',
          itemId: id,
          itemRefLabel: rec.boardSku,
          branchId: rec.branchId,
          location: rec.location,
          totalQty: rec.pieceCount,
          availableQty: rec.status === 'available' || rec.status === 'reworked' ? rec.pieceCount : 0,
          reservedQty: 0,
          unitLabel: 'pcs',
          volumeCft: rec.volumeCft,
          reservedVolumeCft: 0,
          movementType: 'intake_receipt',
          adjustmentStatus: 'posted',
          notes: `Linked stock entry for ${rec.boardSku}.`,
          lastEventDate: todayISO(),
          createdAt: ts,
          updatedAt: ts,
        }
        set((state) => ({
          boards: [rec, ...state.boards],
          stockItems: [stockRec, ...state.stockItems],
          auditLog: [
            makeAudit(
              state,
              'BOARD_CREATED',
              'catalogue',
              id,
              rec.boardSku,
              `Added board ${rec.boardSku} (${rec.pieceCount} pcs, ${rec.volumeCft} cft).`,
            ),
            ...state.auditLog,
          ].slice(0, 200),
        }))
        return { ok: true, id }
      },

      updateBoard: (id, patch) => {
        const s = get()
        const existing = s.boards.find((b) => b.id === id)
        if (!existing) return { ok: false, error: 'Board not found.' }
        if (
          patch.boardSku &&
          patch.boardSku.toLowerCase() !== existing.boardSku.toLowerCase() &&
          s.boards.some((b) => b.boardSku.toLowerCase() === patch.boardSku!.toLowerCase() && b.id !== id)
        ) {
          return { ok: false, error: `Board SKU "${patch.boardSku}" already exists.` }
        }
        set((state) => ({
          boards: state.boards.map((b) =>
            b.id === id ? { ...b, ...patch, revision: b.revision + 1, updatedAt: nowISO() } : b,
          ),
          stockItems: state.stockItems.map((st) =>
            st.itemType === 'board' && st.itemId === id
              ? {
                  ...st,
                  itemRefLabel: patch.boardSku ?? st.itemRefLabel,
                  location: patch.location ?? st.location,
                  updatedAt: nowISO(),
                }
              : st,
          ),
          auditLog: [
            makeAudit(state, 'BOARD_UPDATED', 'catalogue', id, existing.boardSku, `Updated ${existing.boardSku}.`),
            ...state.auditLog,
          ].slice(0, 200),
        }))
        return { ok: true, id }
      },

      archiveBoard: (id, archived) => {
        set((s) => ({
          boards: s.boards.map((b) => (b.id === id ? { ...b, archived, updatedAt: nowISO() } : b)),
        }))
        return { ok: true, id }
      },

      // 03. Stock & Allocation
      reserveStock: (stockId, qty, orderId, reason) => {
        const s = get()
        const st = s.stockItems.find((x) => x.id === stockId)
        if (!st) return { ok: false, error: 'Stock record not found.' }
        if (qty <= 0) return { ok: false, error: 'Quantity must be greater than zero.' }
        if (qty > st.availableQty) {
          return {
            ok: false,
            error: `Cannot reserve ${qty} ${st.unitLabel}; only ${st.availableQty} available (overselling blocked).`,
          }
        }
        const volPerUnit = st.totalQty > 0 ? st.volumeCft / st.totalQty : 0
        const volDelta = roundTo(volPerUnit * qty, 3)
        const ts = nowISO()

        set((state) => ({
          stockItems: state.stockItems.map((x) =>
            x.id === stockId
              ? {
                  ...x,
                  availableQty: x.availableQty - qty,
                  reservedQty: x.reservedQty + qty,
                  reservedVolumeCft: roundTo(x.reservedVolumeCft + volDelta, 3),
                  orderId,
                  movementType: 'reserve' as MovementType,
                  lastEventDate: todayISO(),
                  updatedAt: ts,
                }
              : x,
          ),
          stockMovements: [
            {
              id: generateId('MV'),
              stockId,
              itemRefLabel: st.itemRefLabel,
              movementType: 'reserve',
              quantityDelta: -qty,
              volumeDeltaCft: -volDelta,
              orderId,
              reason,
              status: 'posted',
              actorName: state.settings.activeUserName,
              actorRole: state.settings.activeRole,
              timestamp: ts,
            },
            ...state.stockMovements,
          ],
          auditLog: [
            makeAudit(
              state,
              'STOCK_RESERVED',
              'stock',
              stockId,
              st.itemRefLabel,
              `Reserved ${qty} ${st.unitLabel} of ${st.itemRefLabel}${orderId ? ` for order ${orderId}` : ''}.`,
            ),
            ...state.auditLog,
          ].slice(0, 200),
        }))
        return { ok: true, id: stockId }
      },

      releaseStock: (stockId, qty, reason) => {
        const s = get()
        const st = s.stockItems.find((x) => x.id === stockId)
        if (!st) return { ok: false, error: 'Stock record not found.' }
        if (qty <= 0) return { ok: false, error: 'Quantity must be greater than zero.' }
        if (qty > st.reservedQty) {
          return { ok: false, error: `Only ${st.reservedQty} ${st.unitLabel} currently reserved.` }
        }
        const volPerUnit = st.totalQty > 0 ? st.volumeCft / st.totalQty : 0
        const volDelta = roundTo(volPerUnit * qty, 3)
        const ts = nowISO()

        set((state) => ({
          stockItems: state.stockItems.map((x) =>
            x.id === stockId
              ? {
                  ...x,
                  availableQty: x.availableQty + qty,
                  reservedQty: x.reservedQty - qty,
                  reservedVolumeCft: Math.max(0, roundTo(x.reservedVolumeCft - volDelta, 3)),
                  orderId: x.reservedQty - qty === 0 ? undefined : x.orderId,
                  movementType: 'release' as MovementType,
                  lastEventDate: todayISO(),
                  updatedAt: ts,
                }
              : x,
          ),
          stockMovements: [
            {
              id: generateId('MV'),
              stockId,
              itemRefLabel: st.itemRefLabel,
              movementType: 'release',
              quantityDelta: qty,
              volumeDeltaCft: volDelta,
              reason,
              status: 'posted',
              actorName: state.settings.activeUserName,
              actorRole: state.settings.activeRole,
              timestamp: ts,
            },
            ...state.stockMovements,
          ],
          auditLog: [
            makeAudit(
              state,
              'STOCK_RELEASED',
              'stock',
              stockId,
              st.itemRefLabel,
              `Released ${qty} ${st.unitLabel} of ${st.itemRefLabel}: ${reason}`,
            ),
            ...state.auditLog,
          ].slice(0, 200),
        }))
        return { ok: true, id: stockId }
      },

      transferStock: (stockId, toLocation, reason) => {
        const s = get()
        const st = s.stockItems.find((x) => x.id === stockId)
        if (!st) return { ok: false, error: 'Stock record not found.' }
        if (!toLocation.trim()) return { ok: false, error: 'Destination location is required.' }
        const ts = nowISO()
        set((state) => ({
          stockItems: state.stockItems.map((x) =>
            x.id === stockId
              ? { ...x, location: toLocation, movementType: 'transfer', lastEventDate: todayISO(), updatedAt: ts }
              : x,
          ),
          boards:
            st.itemType === 'board'
              ? state.boards.map((b) => (b.id === st.itemId ? { ...b, location: toLocation, updatedAt: ts } : b))
              : state.boards,
          stockMovements: [
            {
              id: generateId('MV'),
              stockId,
              itemRefLabel: st.itemRefLabel,
              movementType: 'transfer',
              quantityDelta: 0,
              volumeDeltaCft: 0,
              fromLocation: st.location,
              toLocation,
              reason,
              status: 'posted',
              actorName: state.settings.activeUserName,
              actorRole: state.settings.activeRole,
              timestamp: ts,
            },
            ...state.stockMovements,
          ],
          auditLog: [
            makeAudit(
              state,
              'STOCK_TRANSFERRED',
              'stock',
              stockId,
              st.itemRefLabel,
              `Transferred ${st.itemRefLabel} from ${st.location} to ${toLocation}.`,
            ),
            ...state.auditLog,
          ].slice(0, 200),
        }))
        return { ok: true, id: stockId }
      },

      adjustStock: (stockId, deltaQty, reason) => {
        const s = get()
        const st = s.stockItems.find((x) => x.id === stockId)
        if (!st) return { ok: false, error: 'Stock record not found.' }
        if (deltaQty === 0) return { ok: false, error: 'Adjustment quantity cannot be zero.' }
        if (st.availableQty + deltaQty < 0) {
          return { ok: false, error: 'Adjustment would result in negative available stock.' }
        }
        const ts = nowISO()
        const requireApproval = s.settings.requireApprovalForAdjustments && s.settings.activeRole !== 'yard_owner'
        const volPerUnit = st.totalQty > 0 ? st.volumeCft / st.totalQty : 0
        const volDelta = roundTo(volPerUnit * deltaQty, 3)

        set((state) => ({
          stockItems: state.stockItems.map((x) =>
            x.id === stockId
              ? {
                  ...x,
                  totalQty: requireApproval ? x.totalQty : x.totalQty + deltaQty,
                  availableQty: requireApproval ? x.availableQty : x.availableQty + deltaQty,
                  volumeCft: requireApproval ? x.volumeCft : Math.max(0, roundTo(x.volumeCft + volDelta, 3)),
                  movementType: 'adjustment',
                  adjustmentStatus: requireApproval ? 'pending_approval' : 'posted',
                  notes: reason,
                  lastEventDate: todayISO(),
                  updatedAt: ts,
                }
              : x,
          ),
          stockMovements: [
            {
              id: generateId('MV'),
              stockId,
              itemRefLabel: st.itemRefLabel,
              movementType: 'adjustment',
              quantityDelta: deltaQty,
              volumeDeltaCft: volDelta,
              reason,
              status: requireApproval ? 'pending_approval' : 'posted',
              actorName: state.settings.activeUserName,
              actorRole: state.settings.activeRole,
              timestamp: ts,
            },
            ...state.stockMovements,
          ],
          auditLog: [
            makeAudit(
              state,
              requireApproval ? 'ADJUSTMENT_PENDING' : 'STOCK_ADJUSTED',
              'stock',
              stockId,
              st.itemRefLabel,
              `${requireApproval ? 'Requested' : 'Applied'} adjustment of ${deltaQty > 0 ? '+' : ''}${deltaQty} ${st.unitLabel} on ${st.itemRefLabel}.`,
            ),
            ...state.auditLog,
          ].slice(0, 200),
        }))
        return { ok: true, id: stockId }
      },

      approveStockAdjustment: (stockId, approve) => {
        const s = get()
        const st = s.stockItems.find((x) => x.id === stockId)
        if (!st) return { ok: false, error: 'Stock record not found.' }
        const pendingMove = s.stockMovements.find(
          (m) => m.stockId === stockId && m.status === 'pending_approval',
        )
        const ts = nowISO()
        set((state) => ({
          stockItems: state.stockItems.map((x) => {
            if (x.id !== stockId) return x
            if (!approve) return { ...x, adjustmentStatus: 'rejected', updatedAt: ts }
            const dq = pendingMove?.quantityDelta ?? 0
            const dv = pendingMove?.volumeDeltaCft ?? 0
            const nextAvail = Math.max(0, x.availableQty + dq)
            return {
              ...x,
              totalQty: Math.max(0, x.totalQty + dq),
              availableQty: nextAvail,
              volumeCft: Math.max(0, roundTo(x.volumeCft + dv, 3)),
              adjustmentStatus: 'approved',
              updatedAt: ts,
            }
          }),
          stockMovements: state.stockMovements.map((m) =>
            m.id === pendingMove?.id ? { ...m, status: approve ? 'approved' : 'rejected' } : m,
          ),
          auditLog: [
            makeAudit(
              state,
              approve ? 'ADJUSTMENT_APPROVED' : 'ADJUSTMENT_REJECTED',
              'stock',
              stockId,
              st.itemRefLabel,
              `${approve ? 'Approved' : 'Rejected'} stock adjustment for ${st.itemRefLabel}.`,
            ),
            ...state.auditLog,
          ].slice(0, 200),
        }))
        return { ok: true, id: stockId }
      },

      // 04. Cut Job & Output Record
      addCutJob: (data) => {
        const s = get()
        if (s.cutJobs.some((c) => c.jobNumber.toLowerCase() === data.jobNumber.trim().toLowerCase() && !c.archived)) {
          return { ok: false, error: `Cut job number "${data.jobNumber}" already exists.` }
        }
        const id = generateId('CJ')
        const seq = String(s.cutJobs.length + 301).padStart(4, '0')
        const refId = `${s.settings.numbering.cutJobPrefix}-2026-${seq}`
        const ts = nowISO()
        const rec: CutJobRecord = {
          ...data,
          id,
          refId,
          revision: 1,
          createdAt: ts,
          updatedAt: ts,
          archived: false,
        }
        set((state) => ({
          cutJobs: [rec, ...state.cutJobs],
          intakes:
            data.stage === 'allocated' || data.stage === 'output_recorded'
              ? state.intakes.map((i) =>
                  data.allocatedLogIds.includes(i.id) && i.status === 'approved'
                    ? { ...i, status: 'allocated', updatedAt: ts }
                    : i,
                )
              : state.intakes,
          auditLog: [
            makeAudit(
              state,
              'CUT_JOB_CREATED',
              'cut_job',
              id,
              rec.jobNumber,
              `Created cut job ${rec.jobNumber} (${data.allocatedLogIds.length} log(s), ${data.inputVolumeCft} cft).`,
            ),
            ...state.auditLog,
          ].slice(0, 200),
        }))
        return { ok: true, id }
      },

      updateCutJob: (id, patch) => {
        const s = get()
        const existing = s.cutJobs.find((c) => c.id === id)
        if (!existing) return { ok: false, error: 'Cut job not found.' }
        set((state) => ({
          cutJobs: state.cutJobs.map((c) =>
            c.id === id ? { ...c, ...patch, revision: c.revision + 1, updatedAt: nowISO() } : c,
          ),
          auditLog: [
            makeAudit(state, 'CUT_JOB_UPDATED', 'cut_job', id, existing.jobNumber, `Updated cut job ${existing.jobNumber}.`),
            ...state.auditLog,
          ].slice(0, 200),
        }))
        return { ok: true, id }
      },

      transitionCutJobStage: (id, stage) => {
        const s = get()
        const existing = s.cutJobs.find((c) => c.id === id)
        if (!existing) return { ok: false, error: 'Cut job not found.' }
        const ts = nowISO()
        set((state) => ({
          cutJobs: state.cutJobs.map((c) =>
            c.id === id
              ? {
                  ...c,
                  stage,
                  completedDate: stage === 'closed' || stage === 'quality_graded' ? todayISO() : c.completedDate,
                  revision: c.revision + 1,
                  updatedAt: ts,
                }
              : c,
          ),
          auditLog: [
            makeAudit(
              state,
              'CUT_JOB_STAGE_CHANGED',
              'cut_job',
              id,
              existing.jobNumber,
              `Moved ${existing.jobNumber} from ${existing.stage} to ${stage}.`,
              existing.stage,
              stage,
            ),
            ...state.auditLog,
          ].slice(0, 200),
        }))
        return { ok: true, id }
      },

      recordCutJobOutputs: (jobId, lines, wastageReason) => {
        const s = get()
        const job = s.cutJobs.find((c) => c.id === jobId)
        if (!job) return { ok: false, error: 'Cut job not found.' }
        if (lines.length === 0) return { ok: false, error: 'Add at least one output board line.' }

        const ts = nowISO()
        const newBoards: BoardCatalogueRecord[] = []
        const newStock: StockAllocationRecord[] = []
        const newMoves: StockMovement[] = []
        const savedLines: CutOutputLine[] = []
        let totalOut = 0

        lines.forEach((line, idx) => {
          totalOut += line.volumeCft
          const bdId = generateId('BD')
          const lineId = generateId('CL')
          const sku = line.boardSku.trim() || `${job.jobNumber}-B${idx + 1}`
          newBoards.push({
            id: bdId,
            refId: `${s.settings.numbering.boardPrefix}-2026-${String(s.boards.length + idx + 201).padStart(4, '0')}`,
            boardSku: sku,
            materialLabel: line.materialLabel,
            length: line.length,
            width: line.width,
            thickness: line.thickness,
            dimensionUnit: line.dimensionUnit,
            pieceCount: line.pieceCount,
            volumeCft: line.volumeCft,
            grade: line.grade,
            sourceLogId: job.allocatedLogIds[0],
            sourceCutJobId: job.id,
            branchId: job.branchId,
            location: line.location,
            unitPrice: line.unitPrice,
            pricingBasis: 'per_cft',
            status: 'available',
            notes: `Recorded output from cut job ${job.jobNumber}.`,
            revision: 1,
            createdAt: ts,
            updatedAt: ts,
            archived: false,
          })
          const stId = generateId('ST')
          newStock.push({
            id: stId,
            refId: `${s.settings.numbering.stockPrefix}-${String(s.stockItems.length + idx + 1).padStart(4, '0')}`,
            itemType: 'board',
            itemId: bdId,
            itemRefLabel: sku,
            branchId: job.branchId,
            location: line.location,
            totalQty: line.pieceCount,
            availableQty: line.pieceCount,
            reservedQty: 0,
            unitLabel: 'pcs',
            volumeCft: line.volumeCft,
            reservedVolumeCft: 0,
            movementType: 'cut_output',
            adjustmentStatus: 'posted',
            notes: `Cut output from ${job.jobNumber}.`,
            lastEventDate: todayISO(),
            createdAt: ts,
            updatedAt: ts,
          })
          newMoves.push({
            id: generateId('MV'),
            stockId: stId,
            itemRefLabel: sku,
            movementType: 'cut_output',
            quantityDelta: line.pieceCount,
            volumeDeltaCft: line.volumeCft,
            toLocation: line.location,
            cutJobId: job.id,
            reason: `Recorded output from ${job.jobNumber}`,
            status: 'posted',
            actorName: s.settings.activeUserName,
            actorRole: s.settings.activeRole,
            timestamp: ts,
          })
          savedLines.push({ ...line, id: lineId, boardSku: sku, createdBoardId: bdId })
        })

        const outVol = roundTo(job.outputVolumeCft + totalOut, 3)
        const offcutVol = Math.max(0, roundTo(job.inputVolumeCft - outVol, 3))

        set((state) => ({
          cutJobs: state.cutJobs.map((c) =>
            c.id === jobId
              ? {
                  ...c,
                  outputLines: [...c.outputLines, ...savedLines],
                  outputVolumeCft: outVol,
                  offcutVolumeCft: offcutVol,
                  wastageReason,
                  stage: 'output_recorded',
                  revision: c.revision + 1,
                  updatedAt: ts,
                }
              : c,
          ),
          boards: [...newBoards, ...state.boards],
          stockItems: [...newStock, ...state.stockItems],
          stockMovements: [...newMoves, ...state.stockMovements],
          auditLog: [
            makeAudit(
              state,
              'CUT_OUTPUT_RECORDED',
              'cut_job',
              jobId,
              job.jobNumber,
              `Recorded ${savedLines.length} board output line(s) (${roundTo(totalOut, 2)} cft) into catalogue & stock.`,
            ),
            ...state.auditLog,
          ].slice(0, 200),
          notifications: [
            makeNotif(
              `Cut output added: ${job.jobNumber}`,
              `${savedLines.length} new board SKU(s) created in catalogue & stock.`,
              'success',
              `/cut-jobs/${jobId}`,
            ),
            ...state.notifications,
          ].slice(0, 40),
        }))
        return { ok: true, id: jobId }
      },

      archiveCutJob: (id, archived) => {
        set((s) => ({
          cutJobs: s.cutJobs.map((c) => (c.id === id ? { ...c, archived, updatedAt: nowISO() } : c)),
        }))
        return { ok: true, id }
      },

      // 05. Orders & Dispatch
      addOrder: (data) => {
        const s = get()
        if (s.orders.some((o) => o.orderNumber.toLowerCase() === data.orderNumber.trim().toLowerCase() && !o.archived)) {
          return { ok: false, error: `Order number "${data.orderNumber}" already exists.` }
        }
        const id = generateId('OR')
        const seq = String(s.orders.length + 501).padStart(4, '0')
        const refId = `${s.settings.numbering.orderPrefix}-2026-${seq}`
        const ts = nowISO()
        const rec: OrderRecord = {
          ...data,
          id,
          refId,
          revision: 1,
          createdAt: ts,
          updatedAt: ts,
          archived: false,
        }
        set((state) => ({
          orders: [rec, ...state.orders],
          auditLog: [
            makeAudit(
              state,
              'ORDER_CREATED',
              'order',
              id,
              rec.orderNumber,
              `Created order ${rec.orderNumber} (${rec.items.length} item(s), ₹${rec.totalAmount.toLocaleString('en-IN')}).`,
            ),
            ...state.auditLog,
          ].slice(0, 200),
        }))
        return { ok: true, id }
      },

      updateOrder: (id, patch) => {
        set((s) => ({
          orders: s.orders.map((o) =>
            o.id === id ? { ...o, ...patch, revision: o.revision + 1, updatedAt: nowISO() } : o,
          ),
        }))
        return { ok: true, id }
      },

      reserveOrderStock: (orderId) => {
        const s = get()
        const order = s.orders.find((o) => o.id === orderId)
        if (!order) return { ok: false, error: 'Order not found.' }

        // Pre-validate every item has sufficient available stock
        for (const item of order.items) {
          const st = s.stockItems.find((x) => x.itemType === 'board' && x.itemId === item.boardId)
          if (!st) {
            return { ok: false, error: `No stock record found for ${item.boardSku}.` }
          }
          if (st.availableQty < item.orderedQty) {
            return {
              ok: false,
              error: `Insufficient stock for ${item.boardSku}: requested ${item.orderedQty}, available ${st.availableQty}.`,
            }
          }
        }

        // Atomic reserve per line item
        for (const item of order.items) {
          const st = get().stockItems.find((x) => x.itemType === 'board' && x.itemId === item.boardId)!
          get().reserveStock(st.id, item.orderedQty, order.id, `Reserved for ${order.orderNumber}`)
        }

        set((state) => ({
          orders: state.orders.map((o) =>
            o.id === orderId ? { ...o, status: 'reserved', revision: o.revision + 1, updatedAt: nowISO() } : o,
          ),
          boards: state.boards.map((b) =>
            order.items.some((i) => i.boardId === b.id) && b.status === 'available'
              ? { ...b, status: 'reserved' as BoardStatus, updatedAt: nowISO() }
              : b,
          ),
        }))
        return { ok: true, id: orderId }
      },

      dispatchOrder: (orderId) => {
        const s = get()
        const order = s.orders.find((o) => o.id === orderId)
        if (!order) return { ok: false, error: 'Order not found.' }
        if (['dispatched', 'invoiced', 'closed', 'cancelled'].includes(order.status)) {
          return { ok: false, error: `Order is already ${order.status}.` }
        }
        const ts = nowISO()

        set((state) => {
          let nextStock = [...state.stockItems]
          const nextMoves: StockMovement[] = []
          order.items.forEach((item) => {
            const idx = nextStock.findIndex((x) => x.itemType === 'board' && x.itemId === item.boardId)
            if (idx >= 0) {
              const st = nextStock[idx]
              const toDispatch = item.orderedQty - item.deliveredQty
              const fromRes = Math.min(st.reservedQty, toDispatch)
              const fromAvail = Math.max(0, toDispatch - fromRes)
              const volPerUnit = st.totalQty > 0 ? st.volumeCft / st.totalQty : 0
              const volDelta = roundTo(volPerUnit * toDispatch, 3)

              nextStock[idx] = {
                ...st,
                totalQty: Math.max(0, st.totalQty - toDispatch),
                reservedQty: Math.max(0, st.reservedQty - fromRes),
                availableQty: Math.max(0, st.availableQty - fromAvail),
                volumeCft: Math.max(0, roundTo(st.volumeCft - volDelta, 3)),
                reservedVolumeCft: Math.max(0, roundTo(st.reservedVolumeCft - volPerUnit * fromRes, 3)),
                movementType: 'dispatch',
                lastEventDate: todayISO(),
                updatedAt: ts,
              }
              nextMoves.push({
                id: generateId('MV'),
                stockId: st.id,
                itemRefLabel: st.itemRefLabel,
                movementType: 'dispatch',
                quantityDelta: -toDispatch,
                volumeDeltaCft: -volDelta,
                orderId: order.id,
                reason: `Dispatched for ${order.orderNumber}`,
                status: 'posted',
                actorName: state.settings.activeUserName,
                actorRole: state.settings.activeRole,
                timestamp: ts,
              })
            }
          })

          return {
            stockItems: nextStock,
            stockMovements: [...nextMoves, ...state.stockMovements],
            boards: state.boards.map((b) => {
              const st = nextStock.find((x) => x.itemType === 'board' && x.itemId === b.id)
              if (order.items.some((i) => i.boardId === b.id) && st && st.totalQty === 0) {
                return { ...b, status: 'delivered' as BoardStatus, updatedAt: ts }
              }
              return b
            }),
            orders: state.orders.map((o) =>
              o.id === orderId
                ? {
                    ...o,
                    status: 'dispatched',
                    items: o.items.map((i) => ({ ...i, deliveredQty: i.orderedQty })),
                    revision: o.revision + 1,
                    updatedAt: ts,
                  }
                : o,
            ),
            auditLog: [
              makeAudit(
                state,
                'ORDER_DISPATCHED',
                'order',
                orderId,
                order.orderNumber,
                `Dispatched order ${order.orderNumber} and deducted stock.`,
              ),
              ...state.auditLog,
            ].slice(0, 200),
          }
        })
        return { ok: true, id: orderId }
      },

      generateInvoice: (orderId) => {
        const s = get()
        const order = s.orders.find((o) => o.id === orderId)
        if (!order) return { ok: false, error: 'Order not found.' }
        if (order.invoiceNumber) return { ok: true, id: orderId }
        const seq = String(s.orders.filter((o) => o.invoiceNumber).length + 105).padStart(4, '0')
        const invNum = `${s.settings.numbering.invoicePrefix}-2026-${seq}`
        const ts = nowISO()
        set((state) => ({
          orders: state.orders.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  invoiceNumber: invNum,
                  invoiceDate: todayISO(),
                  status: o.status === 'dispatched' ? 'invoiced' : o.status,
                  revision: o.revision + 1,
                  updatedAt: ts,
                }
              : o,
          ),
          auditLog: [
            makeAudit(
              state,
              'INVOICE_GENERATED',
              'order',
              orderId,
              invNum,
              `Generated demo invoice ${invNum} for ${order.orderNumber}.`,
            ),
            ...state.auditLog,
          ].slice(0, 200),
        }))
        return { ok: true, id: orderId }
      },

      recordPayment: (orderId, payment) => {
        const s = get()
        const order = s.orders.find((o) => o.id === orderId)
        if (!order) return { ok: false, error: 'Order not found.' }
        if (payment.amount <= 0) return { ok: false, error: 'Payment amount must be positive.' }
        if (payment.amount > order.balanceAmount + 0.01) {
          return { ok: false, error: `Payment exceeds balance due (₹${order.balanceAmount}).` }
        }
        const entry: PaymentEntry = {
          ...payment,
          id: generateId('PM'),
          recordedBy: s.settings.activeUserName,
        }
        const paid = roundTo(order.paidAmount + payment.amount, 2)
        const balance = Math.max(0, roundTo(order.totalAmount - paid, 2))
        const payStatus = balance === 0 ? 'paid' : 'partial'
        const ts = nowISO()

        set((state) => ({
          orders: state.orders.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  payments: [...o.payments, entry],
                  paidAmount: paid,
                  balanceAmount: balance,
                  paymentStatus: payStatus,
                  status: balance === 0 && o.invoiceNumber ? 'closed' : o.status,
                  revision: o.revision + 1,
                  updatedAt: ts,
                }
              : o,
          ),
          auditLog: [
            makeAudit(
              state,
              'PAYMENT_RECORDED',
              'order',
              orderId,
              order.orderNumber,
              `Recorded demo payment ₹${payment.amount} (${payment.method}) on ${order.orderNumber}.`,
            ),
            ...state.auditLog,
          ].slice(0, 200),
        }))
        return { ok: true, id: entry.id }
      },

      reversePayment: (orderId, paymentId) => {
        const s = get()
        const order = s.orders.find((o) => o.id === orderId)
        if (!order) return { ok: false, error: 'Order not found.' }
        const pm = order.payments.find((p) => p.id === paymentId && !p.reversed)
        if (!pm) return { ok: false, error: 'Active payment entry not found.' }
        const paid = Math.max(0, roundTo(order.paidAmount - pm.amount, 2))
        const balance = roundTo(order.totalAmount - paid, 2)

        set((state) => ({
          orders: state.orders.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  payments: o.payments.map((p) => (p.id === paymentId ? { ...p, reversed: true } : p)),
                  paidAmount: paid,
                  balanceAmount: balance,
                  paymentStatus: paid === 0 ? 'unpaid' : 'partial',
                  status: o.status === 'closed' ? 'invoiced' : o.status,
                  updatedAt: nowISO(),
                }
              : o,
          ),
          auditLog: [
            makeAudit(
              state,
              'PAYMENT_REVERSED',
              'order',
              orderId,
              order.orderNumber,
              `Reversed payment ₹${pm.amount} (${pm.reference}) on ${order.orderNumber}.`,
            ),
            ...state.auditLog,
          ].slice(0, 200),
        }))
        return { ok: true, id: paymentId }
      },

      processReturn: (orderId, itemId, returnQty, reason) => {
        const s = get()
        const order = s.orders.find((o) => o.id === orderId)
        if (!order) return { ok: false, error: 'Order not found.' }
        const item = order.items.find((i) => i.id === itemId)
        if (!item) return { ok: false, error: 'Order line item not found.' }
        if (returnQty <= 0 || returnQty > item.deliveredQty - item.returnedQty) {
          return { ok: false, error: 'Invalid return quantity.' }
        }
        const creditRatio = item.orderedQty > 0 ? returnQty / item.orderedQty : 0
        const creditAmt = roundTo(item.lineTotal * creditRatio, 2)
        const ts = nowISO()

        set((state) => ({
          orders: state.orders.map((o) => {
            if (o.id !== orderId) return o
            const nextTotal = Math.max(0, roundTo(o.totalAmount - creditAmt, 2))
            const nextBal = Math.max(0, roundTo(nextTotal - o.paidAmount, 2))
            return {
              ...o,
              items: o.items.map((i) =>
                i.id === itemId ? { ...i, returnedQty: i.returnedQty + returnQty } : i,
              ),
              totalAmount: nextTotal,
              balanceAmount: nextBal,
              updatedAt: ts,
            }
          }),
          stockItems: state.stockItems.map((st) =>
            st.itemType === 'board' && st.itemId === item.boardId
              ? {
                  ...st,
                  totalQty: st.totalQty + returnQty,
                  availableQty: st.availableQty + returnQty,
                  movementType: 'return_restock',
                  lastEventDate: todayISO(),
                  updatedAt: ts,
                }
              : st,
          ),
          stockMovements: [
            {
              id: generateId('MV'),
              stockId: state.stockItems.find((st) => st.itemId === item.boardId)?.id ?? '',
              itemRefLabel: item.boardSku,
              movementType: 'return_restock',
              quantityDelta: returnQty,
              volumeDeltaCft: roundTo((item.volumeCft / Math.max(1, item.orderedQty)) * returnQty, 3),
              orderId,
              reason: `Authorised return: ${reason}`,
              status: 'posted',
              actorName: state.settings.activeUserName,
              actorRole: state.settings.activeRole,
              timestamp: ts,
            },
            ...state.stockMovements,
          ],
          auditLog: [
            makeAudit(
              state,
              'ORDER_RETURN_PROCESSED',
              'order',
              orderId,
              order.orderNumber,
              `Returned ${returnQty} pcs of ${item.boardSku} (credit ₹${creditAmt}).`,
            ),
            ...state.auditLog,
          ].slice(0, 200),
        }))
        return { ok: true, id: orderId }
      },

      cancelOrder: (orderId, reason) => {
        const s = get()
        const order = s.orders.find((o) => o.id === orderId)
        if (!order) return { ok: false, error: 'Order not found.' }
        if (order.status === 'dispatched' || order.status === 'closed') {
          return { ok: false, error: 'Dispatched/closed orders require an authorised return instead of cancellation.' }
        }
        // Release reserved stock if any
        if (order.status === 'reserved') {
          order.items.forEach((item) => {
            const st = get().stockItems.find((x) => x.itemType === 'board' && x.itemId === item.boardId)
            if (st && st.reservedQty >= item.orderedQty) {
              get().releaseStock(st.id, item.orderedQty, `Order ${order.orderNumber} cancelled: ${reason}`)
            }
          })
        }
        set((state) => ({
          orders: state.orders.map((o) =>
            o.id === orderId ? { ...o, status: 'cancelled', notes: `${o.notes}\n[Cancelled] ${reason}`.trim(), updatedAt: nowISO() } : o,
          ),
          auditLog: [
            makeAudit(state, 'ORDER_CANCELLED', 'order', orderId, order.orderNumber, `Cancelled order ${order.orderNumber}: ${reason}`),
            ...state.auditLog,
          ].slice(0, 200),
        }))
        return { ok: true, id: orderId }
      },

      archiveOrder: (id, archived) => {
        set((s) => ({
          orders: s.orders.map((o) => (o.id === id ? { ...o, archived, updatedAt: nowISO() } : o)),
        }))
        return { ok: true, id }
      },

      // 06. Costs
      addCost: (data) => {
        const s = get()
        const id = generateId('CS')
        const seq = String(s.costs.length + 1).padStart(4, '0')
        const refId = `${s.settings.numbering.costPrefix}-2026-${seq}`
        const totalCost = roundTo(
          data.purchaseCost + data.labourCostInput + data.handlingCostInput + data.otherCostInput,
          2,
        )
        const balanceAmount = Math.max(0, roundTo(data.invoiceAmount - data.paidAmount, 2))
        const { margin, marginPct } = calculateMargin(data.invoiceAmount, totalCost)
        const ts = nowISO()

        const rec: LotCostRecord = {
          ...data,
          id,
          refId,
          totalCost,
          balanceAmount,
          estimatedMargin: margin,
          estimatedMarginPct: marginPct,
          createdAt: ts,
          updatedAt: ts,
          archived: false,
        }
        set((state) => ({
          costs: [rec, ...state.costs],
          auditLog: [
            makeAudit(state, 'COST_CREATED', 'cost', id, refId, `Added cost ledger ${refId} (total ₹${totalCost}).`),
            ...state.auditLog,
          ].slice(0, 200),
        }))
        return { ok: true, id }
      },

      updateCost: (id, patch) => {
        const s = get()
        const existing = s.costs.find((c) => c.id === id)
        if (!existing) return { ok: false, error: 'Cost record not found.' }
        const next = { ...existing, ...patch }
        const totalCost = roundTo(
          next.purchaseCost + next.labourCostInput + next.handlingCostInput + next.otherCostInput,
          2,
        )
        const balanceAmount = Math.max(0, roundTo(next.invoiceAmount - next.paidAmount, 2))
        const { margin, marginPct } = calculateMargin(next.invoiceAmount, totalCost)
        set((state) => ({
          costs: state.costs.map((c) =>
            c.id === id
              ? {
                  ...next,
                  totalCost,
                  balanceAmount,
                  estimatedMargin: margin,
                  estimatedMarginPct: marginPct,
                  updatedAt: nowISO(),
                }
              : c,
          ),
          auditLog: [
            makeAudit(state, 'COST_UPDATED', 'cost', id, existing.refId, `Updated cost ledger ${existing.refId}.`),
            ...state.auditLog,
          ].slice(0, 200),
        }))
        return { ok: true, id }
      },

      archiveCost: (id, archived) => {
        set((s) => ({
          costs: s.costs.map((c) => (c.id === id ? { ...c, archived, updatedAt: nowISO() } : c)),
        }))
        return { ok: true, id }
      },

      // Backup / Restore / Reset
      restoreState: (next) => {
        set(() => ({
          ...next,
          schemaVersion: next.schemaVersion || SCHEMA_VERSION,
          auditLog: [
            makeAudit(
              next,
              'DATA_RESTORED',
              'system',
              'RESTORE',
              'JSON',
              'Restored workspace data from validated JSON backup.',
            ),
            ...next.auditLog,
          ].slice(0, 200),
        }))
        return { ok: true }
      },

      resetDemoData: () => {
        set(() => ({ ...createSeedState() }))
      },
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
    },
  ),
)
