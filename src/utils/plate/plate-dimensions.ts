/**
 * Shared dimension constants for plate stabilizer generation.
 * Used by both the maker.js (cutout-generator.ts) and JSCAD (jscad-cutouts/) implementations
 * to ensure a single source of truth for all spacing and dimension values.
 */

import { D } from '@/utils/decimal-math'

/**
 * Get the Cherry MX stabilizer spacing (in mm) for a given key size in units.
 * Returns null if key size < 2 (no stabilizer needed).
 */
export function getCherryMxStabilizerSpacing(keySize: number): number | null {
  if (keySize >= 8) return 66.675
  if (keySize >= 7) return 57.15
  if (keySize >= 6.25) return 50
  if (keySize >= 6) return 47.625
  if (keySize >= 3) return 19.05
  if (keySize >= 2) return 11.938
  return null
}

/**
 * Alps stabilizer spacing table.
 * AT101 has an additional threshold at 2.75U.
 */
export const alpsSpacingTable: { minKeySize: number; spacing: number; at101Only?: boolean }[] = [
  { minKeySize: 6.5, spacing: 45.3 },
  { minKeySize: 6.25, spacing: 41.86 },
  { minKeySize: 2.75, spacing: 20.5, at101Only: true },
  { minKeySize: 2, spacing: 14 },
  { minKeySize: 1.75, spacing: 12 },
]

/**
 * Get the Alps stabilizer spacing (in mm) for a given key size in units.
 * Returns null if key size < 1.75 (no stabilizer needed).
 */
export function getAlpsStabilizerSpacing(keySize: number, isAt101: boolean): number | null {
  for (const { minKeySize, spacing, at101Only } of alpsSpacingTable) {
    if (at101Only && !isAt101) continue
    if (keySize >= minKeySize) return spacing
  }
  return null
}

/** How far the notches of the Cherry MX Openable cutout stick out, mm. */
const OPENABLE_NOTCH_WIDTH = 0.8

/** The same after kerf compensation, which moves only their outer edge. */
export function getOpenableNotchWidth(sizeAdjust: number): number {
  return D.sub(OPENABLE_NOTCH_WIDTH, D.div(sizeAdjust, 2))
}

/** Dimensions for mx-basic stabilizer pads */
export const MX_BASIC_STAB = { width: 7, height: 15, moveYBase: -9 } as const
/** Dimensions for mx-bidirectional stabilizer pads */
export const MX_BIDIRECTIONAL_STAB = { width: 7, height: 18, moveYBase: -9 } as const
/** Dimensions for mx-tight stabilizer pads */
export const MX_TIGHT_STAB = { width: 6.75, height: 14, moveYBase: -8 } as const
/** Dimensions for Costar stabilizer pads (y from -7.75 to +6.45) */
export const COSTAR_STAB = { width: 3.3, height: 14.2, moveYBase: -7.75 } as const
/** Dimensions for Alps stabilizer pads */
export const ALPS_STAB = { width: 2.67, height: 5.21, moveYBase: -9.085 } as const

/** Stabilizers cut as a plain rectangle pair at the Cherry MX spacing. */
export type MxRectStabType = 'mx-basic' | 'mx-tight' | 'mx-bidirectional' | 'costar'

export function isMxRectStabType(type: string): type is MxRectStabType {
  return (
    type === 'mx-basic' || type === 'mx-tight' || type === 'mx-bidirectional' || type === 'costar'
  )
}

/**
 * Get the pad dimensions of a rectangle-pair stabilizer (Cherry MX basic/tight/bidirectional, Costar).
 */
export function getMxBasicStabDimensions(type: MxRectStabType): {
  width: number
  height: number
  moveYBase: number
} {
  if (type === 'mx-tight') return MX_TIGHT_STAB
  if (type === 'mx-bidirectional') return MX_BIDIRECTIONAL_STAB
  if (type === 'costar') return COSTAR_STAB
  return MX_BASIC_STAB
}

/** Stabilizers cut to the Cherry MX spec outline, or a variant of it. */
export type MxSpecStabType = 'mx-spec' | 'mx-spec-narrow' | 'mx-spec-costar'

export function isMxSpecStabType(type: string): type is MxSpecStabType {
  return type === 'mx-spec' || type === 'mx-spec-narrow' || type === 'mx-spec-costar'
}

/**
 * Get the MX spec stabilizer left pad vertices as a closed polygon
 * (16 points, 20 for mx-spec-costar).
 * The polygon includes the main housing body, wire channel extension, bottom wire clip
 * notch, and cross-mount notch. The wire channel extends to x=+spacing so that
 * when both pads are unioned (left at -spacing, right at +spacing), the channels
 * meet at x=0 forming a continuous wire slot.
 *
 * mx-spec-costar is the outline joined with the Costar slot (COSTAR_STAB): a notch at the
 * top of the housing, and a bottom notch of the slot's width and depth.
 *
 * Winding: clockwise (negate X + reverse for CCW right pad).
 *
 * @param k - Per-side kerf compensation (sizeAdjust / 2). Positive = shrink.
 * @param spacing - Half center-to-center distance (mm)
 * @param keySize - Key size in units (controls wire channel height)
 * @param type - Outline variant; mx-spec-narrow uses the narrow wire channel for every key size
 */
export function getMxSpecLeftPadVertices(
  k: number,
  spacing: number,
  keySize: number,
  type: MxSpecStabType,
): [number, number][] {
  const withCostar = type === 'mx-spec-costar'
  const costarHalfWidth = COSTAR_STAB.width / 2
  const costarTop = COSTAR_STAB.moveYBase + COSTAR_STAB.height
  const notchHalfWidth = withCostar ? costarHalfWidth : 1.524
  const notchBottom = withCostar ? COSTAR_STAB.moveYBase : -7.7724

  // Main housing top edge
  const pA: [number, number] = [-3.3274 + k, 5.6896 - k]
  const pB: [number, number] = [3.3274 - k, 5.6896 - k]

  // Wire channel junction and far-edge points
  let pW: [number, number], pX: [number, number], pY: [number, number], pZ: [number, number]
  if (type === 'mx-spec-narrow' || keySize >= 3) {
    pW = [3.3274 - k, 2.3 - k]
    pX = [spacing, 2.3 - k]
    pY = [spacing, -2.3 + k]
    pZ = [3.3274 - k, -2.3 + k]
  } else {
    pW = [3.3274 - k, 4.8768 - k]
    pX = [spacing, 4.8768 - k]
    pY = [spacing, -5.8166 + k]
    pZ = [3.3274 - k, -5.8166 + k]
  }

  // Bottom of housing body
  const pC: [number, number] = [3.3274 - k, -6.604 + k]
  // Bottom wire clip notch (U-wire slot)
  const pD: [number, number] = [notchHalfWidth - k, -6.604 + k]
  const pE: [number, number] = [notchHalfWidth - k, notchBottom + k]
  const pF: [number, number] = [-notchHalfWidth + k, notchBottom + k]
  const pG: [number, number] = [-notchHalfWidth + k, -6.604 + k]
  const pH: [number, number] = [-3.3274 + k, -6.604 + k]
  // Cross-mount notch on left side
  const pI: [number, number] = [-3.3274 + k, -0.508 + k]
  const pJ: [number, number] = [-4.191 + k, -0.508 + k]
  const pK: [number, number] = [-4.191 + k, 2.286 - k]
  const pL: [number, number] = [-3.3274 + k, 2.286 - k]

  // Costar notch in the top edge, between pA and pB
  const topNotch: [number, number][] = withCostar
    ? [
        [-costarHalfWidth + k, 5.6896 - k],
        [-costarHalfWidth + k, costarTop - k],
        [costarHalfWidth - k, costarTop - k],
        [costarHalfWidth - k, 5.6896 - k],
      ]
    : []

  // Clockwise polygon. Right pad = negate all X + reverse for CCW.
  return [pA, ...topNotch, pB, pW, pX, pY, pZ, pC, pD, pE, pF, pG, pH, pI, pJ, pK, pL]
}

/** The channel's far end, where the left and right cutouts meet: the only edge at x = spacing. */
export function isMxSpecOpenEdge(
  spacing: number,
  from: [number, number],
  to: [number, number],
): boolean {
  return from[0] === spacing && to[0] === spacing
}

/** Space around the drawing in the SVG preview's viewBox, so that edges are not clipped, mm. */
export const SVG_PREVIEW_PADDING = 1
