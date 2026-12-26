import type { LengthUnit, VolumeFormula, VolumeUnit } from '../types/domain'

const TO_FEET: Record<LengthUnit, number> = {
  ft: 1,
  in: 1 / 12,
  m: 3.28084,
  cm: 0.0328084,
  mm: 0.00328084,
}

export const CFT_TO_M3 = 0.0283168466

export function roundTo(value: number, decimals = 2): number {
  const factor = Math.pow(10, decimals)
  return Math.round((value + Number.EPSILON) * factor) / factor
}

export function convertLength(value: number, from: LengthUnit, to: LengthUnit): number {
  if (!Number.isFinite(value) || value < 0) return 0
  if (from === to) return value
  const inFeet = value * TO_FEET[from]
  return inFeet / TO_FEET[to]
}

export function convertVolume(value: number, from: VolumeUnit, to: VolumeUnit): number {
  if (!Number.isFinite(value) || value < 0) return 0
  if (from === to) return value
  return from === 'cft' ? value * CFT_TO_M3 : value / CFT_TO_M3
}

/**
 * Commercial volume estimate for log intake (arithmetic label only).
 * - Hoppus Quarter-Girth: ((Girth_ft / 4)^2) * Length_ft  -> cubic feet (cft)
 *   If girth is not supplied, approximates girth = PI * diameter.
 * - Cylindrical: PI * (diameter_ft / 2)^2 * Length_ft  -> cft
 * - Manual: returns manualValue
 */
export function calculateLogVolume(params: {
  length: number
  diameter: number
  girth?: number
  dimensionUnit: LengthUnit
  formula: VolumeFormula
  outputUnit: VolumeUnit
  manualValue?: number
  decimals?: number
}): number {
  const { length, diameter, girth, dimensionUnit, formula, outputUnit, manualValue = 0, decimals = 2 } = params
  if (formula === 'manual') {
    return roundTo(Math.max(0, manualValue), decimals)
  }

  const lengthFt = convertLength(Math.max(0, length), dimensionUnit, 'ft')
  const diameterFt = convertLength(Math.max(0, diameter), dimensionUnit, 'ft')
  const girthFt = girth && girth > 0
    ? convertLength(girth, dimensionUnit, 'ft')
    : Math.PI * diameterFt

  let volumeCft = 0
  if (formula === 'hoppus') {
    const qg = girthFt / 4
    volumeCft = qg * qg * lengthFt
  } else {
    const radiusFt = diameterFt / 2
    volumeCft = Math.PI * radiusFt * radiusFt * lengthFt
  }

  const finalVal = outputUnit === 'cft' ? volumeCft : volumeCft * CFT_TO_M3
  return roundTo(finalVal, decimals)
}

/**
 * Calculate total board volume in cubic feet (cft).
 */
export function calculateBoardVolumeCft(params: {
  length: number
  width: number
  thickness: number
  dimensionUnit: LengthUnit
  pieceCount: number
  decimals?: number
}): number {
  const { length, width, thickness, dimensionUnit, pieceCount, decimals = 3 } = params
  const lFt = convertLength(Math.max(0, length), dimensionUnit, 'ft')
  const wFt = convertLength(Math.max(0, width), dimensionUnit, 'ft')
  const tFt = convertLength(Math.max(0, thickness), dimensionUnit, 'ft')
  return roundTo(lFt * wFt * tFt * Math.max(0, pieceCount), decimals)
}

export function calculateLineTotal(params: {
  qty: number
  unitPrice: number
  pricingBasis: 'per_piece' | 'per_cft'
  volumeCft: number
}): number {
  const { qty, unitPrice, pricingBasis, volumeCft } = params
  if (pricingBasis === 'per_cft') {
    return roundTo(Math.max(0, volumeCft) * Math.max(0, unitPrice), 2)
  }
  return roundTo(Math.max(0, qty) * Math.max(0, unitPrice), 2)
}

export function calculateMargin(invoiceAmount: number, totalCost: number): {
  margin: number
  marginPct: number
} {
  const margin = roundTo(invoiceAmount - totalCost, 2)
  const marginPct = invoiceAmount > 0 ? roundTo((margin / invoiceAmount) * 100, 1) : 0
  return { margin, marginPct }
}
