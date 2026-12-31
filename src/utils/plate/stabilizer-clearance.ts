import type { StabilizerType } from '@/types/plate'

/** Plate left above a clearance pocket, mm: what plate mount stabilizers clip to. */
export const STABILIZER_LEDGE = 1.5

/** The same for stabilizers made for thinner plates: the clip gap in the makers' drawings. */
const THIN_LEDGE: Partial<Record<StabilizerType, number>> = {
  'choc-v1-100': 1.2,
  'choc-v1-76': 1.2,
  'gateron-lp': 1.2,
}

/**
 * The thickest plate, or ledge above a pocket, that the stabilizers have room
 * under, mm. Measured by sectioning plates against models of Cherry PCB mount
 * and screw-in stabilizers. Costar, Alps and Kailh Choc V2 ones have not been checked.
 */
const MAX_LEDGE: Partial<Record<StabilizerType, number>> = {
  'mx-basic': 2.2,
  'mx-bidirectional': 2.3,
  'mx-tight': 1.8,
  'mx-spec': 1.8,
  'mx-spec-narrow': 1.8,
  'mx-spec-costar': 1.8,
  'choc-v1-100': 1.2,
  'choc-v1-76': 1.2,
  'gateron-lp': 1.2,
}

/**
 * The cut depth that gives the stabilizers room behind a thick plate, or null
 * when they already have it or nothing is known about their type.
 */
export function getSuggestedCutDepth(
  type: StabilizerType,
  thickness: number,
  cutDepth: number,
): number | null {
  const maxLedge = MAX_LEDGE[type]
  // the tolerance keeps rounding errors, as in 3.3 - 1.5, out of the comparison
  if (maxLedge === undefined || thickness - cutDepth <= maxLedge + 1e-6) return null
  return Number((thickness - (THIN_LEDGE[type] ?? STABILIZER_LEDGE)).toFixed(2))
}
