import { describe, expect, it } from 'vitest'
import {
  calculateBoardVolumeCft,
  calculateLineTotal,
  calculateLogVolume,
  calculateMargin,
  convertLength,
  convertVolume,
} from '../lib/calculations'
import { can } from '../lib/permissions'
import { validateBackupIntegrity } from '../lib/validation'
import { createSeedState } from '../data/seedData'

describe('LEO TimberTrack calculations', () => {
  it('converts lengths consistently', () => {
    expect(convertLength(1, 'ft', 'in')).toBeCloseTo(12, 3)
    expect(convertLength(1000, 'mm', 'm')).toBeCloseTo(1, 3)
  })

  it('converts cft and m3 consistently', () => {
    const m3 = convertVolume(100, 'cft', 'm3')
    expect(m3).toBeCloseTo(2.8317, 3)
    expect(convertVolume(m3, 'm3', 'cft')).toBeCloseTo(100, 2)
  })

  it('calculates Hoppus quarter-girth log volume correctly', () => {
    // girth = 4 ft -> quarter-girth = 1 ft -> (1)^2 * 10 = 10 cft
    const vol = calculateLogVolume({
      length: 10,
      diameter: 1.27,
      girth: 4,
      dimensionUnit: 'ft',
      formula: 'hoppus',
      outputUnit: 'cft',
    })
    expect(vol).toBeCloseTo(10, 2)
  })

  it('calculates cylindrical log volume correctly', () => {
    // radius = 1 ft, length = 10 ft -> PI * 10 = 31.42 cft
    const vol = calculateLogVolume({
      length: 10,
      diameter: 2,
      dimensionUnit: 'ft',
      formula: 'cylindrical',
      outputUnit: 'cft',
    })
    expect(vol).toBeCloseTo(31.42, 2)
  })

  it('calculates board volume in cft accurately', () => {
    const vol = calculateBoardVolumeCft({
      length: 10,
      width: 1,
      thickness: 0.5,
      dimensionUnit: 'ft',
      pieceCount: 4,
    })
    expect(vol).toBeCloseTo(20, 3)
  })

  it('calculates line totals and lot margins', () => {
    expect(calculateLineTotal({ qty: 10, unitPrice: 500, pricingBasis: 'per_piece', volumeCft: 5 })).toBe(5000)
    expect(calculateLineTotal({ qty: 10, unitPrice: 3000, pricingBasis: 'per_cft', volumeCft: 4.5 })).toBe(13500)
    expect(calculateMargin(100000, 82000)).toEqual({ margin: 18000, marginPct: 18 })
  })
})

describe('Simulated role permissions', () => {
  it('grants Yard owner full control and restricts others appropriately', () => {
    expect(can('yard_owner', 'settings:manage')).toBe(true)
    expect(can('yard_owner', 'intake:approve')).toBe(true)
    expect(can('procurement_clerk', 'intake:write')).toBe(true)
    expect(can('procurement_clerk', 'intake:approve')).toBe(false)
    expect(can('sales_manager', 'order:dispatch')).toBe(true)
    expect(can('sales_manager', 'cost:write')).toBe(false)
    expect(can('workshop_recorder', 'cut_job:write')).toBe(true)
  })
})

describe('Seed data & backup integrity', () => {
  it('passes Zod schema and link integrity validation', () => {
    const seed = createSeedState()
    const check = validateBackupIntegrity(seed)
    expect(check.ok).toBe(true)
    expect(check.warnings).toHaveLength(0)
    expect(check.summary?.intakes).toBe(12)
    expect(check.summary?.boards).toBe(12)
  })

  it('rejects malformed backup JSON without crashing', () => {
    const bad = validateBackupIntegrity({ hello: 'world' })
    expect(bad.ok).toBe(false)
    expect(bad.error).toBeDefined()
  })
})
