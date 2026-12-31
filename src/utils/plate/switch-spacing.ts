/**
 * Key spacing (mm per U) each switch cutout is typically used with.
 * The sources behind every value are listed in docs/development/plate-generator.md.
 */
import type { CutoutType } from '@/types/plate'

export interface KeySpacing {
  x: number
  y: number
}

interface SwitchSpacing {
  /** Suggested when the layout uses none of the spacings common for the switch. */
  recommended: KeySpacing
  /** Other spacings in real use, which are no reason for a warning. */
  alternatives?: KeySpacing[]
}

export const DEFAULT_KEY_SPACING = 19.05

const MX_SPACING: KeySpacing = { x: DEFAULT_KEY_SPACING, y: DEFAULT_KEY_SPACING }
const CHOC_SPACING: KeySpacing = { x: 18, y: 17 }
const ALPS_CATALOG_SPACING: KeySpacing = { x: 18, y: 18 }

/** null: the cutout belongs to no particular switch. */
const SWITCH_SPACINGS: Record<CutoutType, SwitchSpacing | null> = {
  'cherry-mx-basic': { recommended: MX_SPACING },
  'cherry-mx-openable': { recommended: MX_SPACING },
  'cherry-mx-alps-hybrid': { recommended: MX_SPACING },
  'alps-skcm': { recommended: MX_SPACING, alternatives: [ALPS_CATALOG_SPACING] },
  'alps-skcp': { recommended: MX_SPACING },
  'kailh-choc-cpg1350': { recommended: CHOC_SPACING },
  'kailh-choc-cpg1350-tight': { recommended: CHOC_SPACING },
  // takes MX keycaps, but boards with the Choc V1 spacing exist too
  'kailh-choc-cpg1353': { recommended: MX_SPACING, alternatives: [CHOC_SPACING] },
  'kailh-choc-cpg1232': { recommended: CHOC_SPACING },
  'gateron-low-profile': { recommended: MX_SPACING },
  'omron-b3g': { recommended: MX_SPACING },
  'custom-rectangle': null,
}

/** Lets the metric 19 mm grid, and slightly tightened ones, pass for 19.05 mm. */
const TOLERANCE = 0.2

function isSameSpacing(a: KeySpacing, b: KeySpacing): boolean {
  return Math.abs(a.x - b.x) <= TOLERANCE && Math.abs(a.y - b.y) <= TOLERANCE
}

/**
 * The spacing to suggest for a cutout, or null when the current one is common for the
 * switch or the cutout has no typical spacing.
 */
export function getSuggestedSpacing(
  cutoutType: CutoutType,
  current: KeySpacing,
): KeySpacing | null {
  const spacing = SWITCH_SPACINGS[cutoutType]
  if (!spacing) return null
  const common = [spacing.recommended, ...(spacing.alternatives ?? [])]
  return common.some((s) => isSameSpacing(s, current)) ? null : spacing.recommended
}
