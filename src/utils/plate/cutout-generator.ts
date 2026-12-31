/**
 * Cutout shape generators for plate generation
 *
 * This module provides generators for different switch cutout shapes.
 * Each generator creates a maker.js model representing the cutout shape.
 */

import type MakerJs from 'makerjs'
import type {
  CutoutType,
  CutoutOption,
  KeyCutoutPosition,
  StabilizerType,
  StabilizerOption,
} from '@/types/plate'
import { getMakerJs } from '@/utils/makerjs-loader'
import { D } from '@/utils/decimal-math'
import {
  fitCornerRadius,
  maxCornerRadius,
  maxCornerRadiusRounded,
  shortestEdge,
} from './corner-radius'
import {
  getLowProfileMaxFilletRadius,
  getLowProfileStabOutlines,
  isLowProfileStabType,
  type LowProfileStabType,
} from './low-profile-stabilizers'
import {
  getCherryMxStabilizerSpacing,
  getAlpsStabilizerSpacing,
  getMxBasicStabDimensions,
  getMxSpecLeftPadVertices,
  getOpenableNotchWidth,
  isMxRectStabType,
  isMxSpecOpenEdge,
  isMxSpecStabType,
  ALPS_STAB,
  type MxRectStabType,
  type MxSpecStabType,
} from './plate-dimensions'

/**
 * Interface for cutout generators
 */
export interface CutoutGenerator {
  /** Width of the cutout in mm */
  width: number
  /** Height of the cutout in mm */
  height: number
  /** Maximum allowed fillet radius: half of the shortest edge, after kerf compensation */
  getMaxFilletRadius(sizeAdjust?: number): number
  /** Create the cutout model centered at origin */
  createModel(makerjs: typeof MakerJs, filletRadius: number, sizeAdjust?: number): MakerJs.IModel
}

abstract class RectangleCutout implements CutoutGenerator {
  abstract readonly width: number
  abstract readonly height: number

  getMaxFilletRadius(sizeAdjust: number = 0): number {
    return maxCornerRadius(D.sub(Math.min(this.width, this.height), sizeAdjust))
  }

  createModel(
    makerjs: typeof MakerJs,
    filletRadius: number,
    sizeAdjust: number = 0,
  ): MakerJs.IModel {
    const w = this.width - sizeAdjust
    const h = this.height - sizeAdjust
    if (filletRadius > 0) {
      const radius = fitCornerRadius(filletRadius, Math.min(w, h))
      return new makerjs.models.RoundRectangle(w, h, radius)
    }
    return new makerjs.models.Rectangle(w, h)
  }
}

export class CherryMxBasicCutout extends RectangleCutout {
  readonly width = 14
  readonly height = 14
}

/**
 * Cherry MX Openable cutout: 14x14mm base with 4 symmetrical notches on side edges.
 *
 * Notch dimensions:
 * - Width: 0.8mm (extending outward from each side)
 * - Height: 3.1mm
 * - Position: 4.45mm from center (notch centers are 8.9mm apart)
 *
 * The notches allow the switch top to be opened without desoldering.
 * The notch width limits the fillet radius: 0.4mm, less with kerf compensation.
 */
export class CherryMxOpenableCutout implements CutoutGenerator {
  readonly width = 14
  readonly height = 14
  readonly notchHeight = 3.1
  readonly notchOffset = 4.45 // Distance from center to notch center

  getMaxFilletRadius(sizeAdjust: number = 0): number {
    return maxCornerRadius(getOpenableNotchWidth(sizeAdjust))
  }

  createModel(
    makerjs: typeof MakerJs,
    filletRadius: number,
    sizeAdjust: number = 0,
  ): MakerJs.IModel {
    // Size adjustment (kerf compensation) applied to all edges
    // sizeAdjust is the total kerf width; halve it for per-side adjustment
    const k = sizeAdjust / 2

    // Adjusted base rectangle dimensions (bottom-left at origin, like Rectangle)
    const w = D.sub(this.width, D.mul(k, 2))
    const h = D.sub(this.height, D.mul(k, 2))

    // Center of the rectangle (for positioning notches)
    const centerY = D.div(h, 2)

    // Notch dimensions with size adjustment
    const notchW = getOpenableNotchWidth(sizeAdjust)
    const notchHalfH = D.sub(D.div(this.notchHeight, 2), k)

    // Notch Y positions (relative to rectangle with bottom-left at origin)
    const topNotchTop = D.add(centerY, D.add(this.notchOffset, notchHalfH))
    const topNotchBottom = D.add(centerY, D.sub(this.notchOffset, notchHalfH))
    const bottomNotchTop = D.add(centerY, D.sub(-this.notchOffset, -notchHalfH))
    const bottomNotchBottom = D.add(centerY, D.sub(-this.notchOffset, notchHalfH))

    // Right edge X positions
    const rightEdge = w
    const rightNotchOuter = D.add(w, notchW)

    // Left edge X positions
    const leftEdge = 0
    const leftNotchOuter = D.mul(notchW, -1)

    // Build the path clockwise from top-left corner
    // Rectangle spans (0,0) to (w,h), with notches extending beyond
    const model: MakerJs.IModel = {
      paths: {
        // Top edge
        top: new makerjs.paths.Line([0, h], [w, h]),

        // Right side with notches (going down)
        r1: new makerjs.paths.Line([rightEdge, h], [rightEdge, topNotchTop]),
        r2: new makerjs.paths.Line([rightEdge, topNotchTop], [rightNotchOuter, topNotchTop]),
        r3: new makerjs.paths.Line(
          [rightNotchOuter, topNotchTop],
          [rightNotchOuter, topNotchBottom],
        ),
        r4: new makerjs.paths.Line([rightNotchOuter, topNotchBottom], [rightEdge, topNotchBottom]),
        r5: new makerjs.paths.Line([rightEdge, topNotchBottom], [rightEdge, bottomNotchTop]),
        r6: new makerjs.paths.Line([rightEdge, bottomNotchTop], [rightNotchOuter, bottomNotchTop]),
        r7: new makerjs.paths.Line(
          [rightNotchOuter, bottomNotchTop],
          [rightNotchOuter, bottomNotchBottom],
        ),
        r8: new makerjs.paths.Line(
          [rightNotchOuter, bottomNotchBottom],
          [rightEdge, bottomNotchBottom],
        ),
        r9: new makerjs.paths.Line([rightEdge, bottomNotchBottom], [rightEdge, 0]),

        // Bottom edge
        bottom: new makerjs.paths.Line([w, 0], [0, 0]),

        // Left side with notches (going up)
        l1: new makerjs.paths.Line([leftEdge, 0], [leftEdge, bottomNotchBottom]),
        l2: new makerjs.paths.Line(
          [leftEdge, bottomNotchBottom],
          [leftNotchOuter, bottomNotchBottom],
        ),
        l3: new makerjs.paths.Line(
          [leftNotchOuter, bottomNotchBottom],
          [leftNotchOuter, bottomNotchTop],
        ),
        l4: new makerjs.paths.Line([leftNotchOuter, bottomNotchTop], [leftEdge, bottomNotchTop]),
        l5: new makerjs.paths.Line([leftEdge, bottomNotchTop], [leftEdge, topNotchBottom]),
        l6: new makerjs.paths.Line([leftEdge, topNotchBottom], [leftNotchOuter, topNotchBottom]),
        l7: new makerjs.paths.Line([leftNotchOuter, topNotchBottom], [leftNotchOuter, topNotchTop]),
        l8: new makerjs.paths.Line([leftNotchOuter, topNotchTop], [leftEdge, topNotchTop]),
        l9: new makerjs.paths.Line([leftEdge, topNotchTop], [leftEdge, h]),
      },
    }

    // Apply fillets to corners if requested
    if (filletRadius > 0) {
      const f = fitCornerRadius(filletRadius, notchW)
      const paths = model.paths!

      // Corner fillets for main rectangle corners
      const cornerPairs: [string, string, string][] = [
        ['top', 'r1', 'fillet_tr'],
        ['r9', 'bottom', 'fillet_br'],
        ['bottom', 'l1', 'fillet_bl'],
        ['l9', 'top', 'fillet_tl'],
      ]

      // Notch corner fillets - right side
      const rightNotchPairs: [string, string, string][] = [
        ['r1', 'r2', 'fillet_r1'],
        ['r2', 'r3', 'fillet_r2'],
        ['r3', 'r4', 'fillet_r3'],
        ['r4', 'r5', 'fillet_r4'],
        ['r5', 'r6', 'fillet_r5'],
        ['r6', 'r7', 'fillet_r6'],
        ['r7', 'r8', 'fillet_r7'],
        ['r8', 'r9', 'fillet_r8'],
      ]

      // Notch corner fillets - left side
      const leftNotchPairs: [string, string, string][] = [
        ['l1', 'l2', 'fillet_l1'],
        ['l2', 'l3', 'fillet_l2'],
        ['l3', 'l4', 'fillet_l3'],
        ['l4', 'l5', 'fillet_l4'],
        ['l5', 'l6', 'fillet_l5'],
        ['l6', 'l7', 'fillet_l6'],
        ['l7', 'l8', 'fillet_l7'],
        ['l8', 'l9', 'fillet_l8'],
      ]

      const allPairs = [...cornerPairs, ...rightNotchPairs, ...leftNotchPairs]

      for (const [a, b, name] of allPairs) {
        const arc = makerjs.path.fillet(paths[a]!, paths[b]!, f)
        if (arc) {
          paths[name] = arc
        }
      }
    }

    return model
  }
}

export class AlpsSKCMCutout extends RectangleCutout {
  readonly width = 15.5
  readonly height = 12.8
}

/**
 * Cherry MX / Alps Hybrid cutout: a Cherry MX (14x14mm) rectangle and an
 * Alps SKCM/L (15.5x12.8mm) rectangle overlapping about a shared center.
 *
 * The union is a symmetric 12-sided "plus" shape whose overall bounding box is
 * the Alps width (15.5mm) by the Cherry height (14mm). The Alps rectangle
 * protrudes 0.75mm past each vertical Cherry edge; the Cherry rectangle
 * protrudes 0.6mm past each horizontal Alps edge. Those protrusions are the
 * smallest features, so the max fillet radius is 0.3mm (two corners share each
 * 0.6mm protrusion edge).
 */
export class CherryMxAlpsHybridCutout implements CutoutGenerator {
  // Cherry MX footprint
  readonly cherryWidth = 14
  readonly cherryHeight = 14
  // Alps SKCM/L footprint
  readonly alpsWidth = 15.5
  readonly alpsHeight = 12.8

  // Overall bounding box: Alps is wider, Cherry is taller.
  readonly width = this.alpsWidth // 15.5
  readonly height = this.cherryHeight // 14

  getMaxFilletRadius(): number {
    // Smallest protrusion is the Cherry overhang (0.6mm) shared by two corners; kerf
    // compensation doesn't change it (see createModel).
    // Use decimal math so the result is exactly 0.3 rather than a float artifact
    // (0.2999999999999998), which would both display poorly and wrongly reject 0.3.
    return maxCornerRadius(D.div(D.sub(this.cherryHeight, this.alpsHeight), 2)) // 0.3
  }

  createModel(
    makerjs: typeof MakerJs,
    filletRadius: number,
    sizeAdjust: number = 0,
  ): MakerJs.IModel {
    // Adjusted bounding box (bottom-left at origin, matching RectangleCutout).
    const W = this.width - sizeAdjust
    const H = this.height - sizeAdjust

    // Horizontal/vertical protrusions are independent of kerf: both rectangles
    // shrink by the same per-side amount, so the edge offsets stay constant.
    const xInset = (this.alpsWidth - this.cherryWidth) / 2 // 0.75 (Alps past Cherry, per side)
    const yInset = (this.cherryHeight - this.alpsHeight) / 2 // 0.6 (Cherry past Alps, per side)

    const xL = xInset
    const xR = W - xInset
    const yB = yInset
    const yT = H - yInset

    // 12 vertices, clockwise starting at the Cherry top-left corner.
    const p1: [number, number] = [xL, H]
    const p2: [number, number] = [xR, H]
    const p3: [number, number] = [xR, yT]
    const p4: [number, number] = [W, yT]
    const p5: [number, number] = [W, yB]
    const p6: [number, number] = [xR, yB]
    const p7: [number, number] = [xR, 0]
    const p8: [number, number] = [xL, 0]
    const p9: [number, number] = [xL, yB]
    const p10: [number, number] = [0, yB]
    const p11: [number, number] = [0, yT]
    const p12: [number, number] = [xL, yT]

    const model: MakerJs.IModel = {
      paths: {
        e1: new makerjs.paths.Line(p1, p2),
        e2: new makerjs.paths.Line(p2, p3),
        e3: new makerjs.paths.Line(p3, p4),
        e4: new makerjs.paths.Line(p4, p5),
        e5: new makerjs.paths.Line(p5, p6),
        e6: new makerjs.paths.Line(p6, p7),
        e7: new makerjs.paths.Line(p7, p8),
        e8: new makerjs.paths.Line(p8, p9),
        e9: new makerjs.paths.Line(p9, p10),
        e10: new makerjs.paths.Line(p10, p11),
        e11: new makerjs.paths.Line(p11, p12),
        e12: new makerjs.paths.Line(p12, p1),
      },
    }

    if (filletRadius > 0) {
      const f = fitCornerRadius(filletRadius, yInset)
      const paths = model.paths!
      const cornerPairs: [string, string, string][] = [
        ['e1', 'e2', 'fillet_2'],
        ['e2', 'e3', 'fillet_3'],
        ['e3', 'e4', 'fillet_4'],
        ['e4', 'e5', 'fillet_5'],
        ['e5', 'e6', 'fillet_6'],
        ['e6', 'e7', 'fillet_7'],
        ['e7', 'e8', 'fillet_8'],
        ['e8', 'e9', 'fillet_9'],
        ['e9', 'e10', 'fillet_10'],
        ['e10', 'e11', 'fillet_11'],
        ['e11', 'e12', 'fillet_12'],
        ['e12', 'e1', 'fillet_1'],
      ]
      for (const [a, b, name] of cornerPairs) {
        const arc = makerjs.path.fillet(paths[a]!, paths[b]!, f)
        if (arc) {
          paths[name] = arc
        }
      }
    }

    return model
  }
}

export class AlpsSKCPCutout extends RectangleCutout {
  readonly width = 16
  readonly height = 16
}

export class KailhChocCPG1350 extends RectangleCutout {
  /**
   * Commentary from ai03 plate generator:
   *
   * 'Kailh MX datasheet specifies 13.95+-0.05mm for the part that clips into the plate
   * On the Choc datasheet, the equivalent dimen is marked 13.8mm with a tolerance of 0.2mm
   * Therefore, upper bound is 14mm and cutout size should be 14 x 14'
   */
  readonly width = 14
  readonly height = 14
}

/** Choc V1 nominal housing size, for a snug fit (see the tolerance notes on KailhChocCPG1350). */
export class KailhChocCPG1350Tight extends RectangleCutout {
  readonly width = 13.8
  readonly height = 13.8
}

export class KailhChocCPG1353 extends RectangleCutout {
  readonly width = 14
  readonly height = 14
}

export class GateronLowProfileCutout extends RectangleCutout {
  readonly width = 14
  readonly height = 14
}

export class OmronB3GCutout extends RectangleCutout {
  readonly width = 13.5
  readonly height = 13.5
}

export class KailhChocCPG1232 extends RectangleCutout {
  /**
   * Commentary from ai03 plate generator:
   *
   * 'Switch size according to datasheet = 13.5 +- 0.2 x 12.5 +- 0.2
   * Derived cutout size: 13.7 x 12.7'
   */
  readonly width = 13.7
  readonly height = 12.7
}

export class CustomRectangleCutout extends RectangleCutout {
  readonly width: number
  readonly height: number

  constructor(width: number, height: number) {
    super()
    this.width = width
    this.height = height
  }
}

/**
 * Registry of cutout generators by type (excludes custom-rectangle which has dynamic dimensions)
 */
const cutoutGenerators: Record<string, CutoutGenerator> = {
  'cherry-mx-basic': new CherryMxBasicCutout(),
  'cherry-mx-openable': new CherryMxOpenableCutout(),
  'cherry-mx-alps-hybrid': new CherryMxAlpsHybridCutout(),
  'alps-skcm': new AlpsSKCMCutout(),
  'alps-skcp': new AlpsSKCPCutout(),
  'kailh-choc-cpg1350': new KailhChocCPG1350(),
  'kailh-choc-cpg1350-tight': new KailhChocCPG1350Tight(),
  'kailh-choc-cpg1353': new KailhChocCPG1353(),
  'kailh-choc-cpg1232': new KailhChocCPG1232(),
  'gateron-low-profile': new GateronLowProfileCutout(),
  'omron-b3g': new OmronB3GCutout(),
}

/** An option's label without the size in brackets. */
export function getOptionName(options: { value: string; label: string }[], value: string): string {
  const label = options.find((option) => option.value === value)?.label ?? value
  return label.replace(/ \([^)]*\)$/, '')
}

/**
 * Get cutout options for dropdown menus
 */
export function getCutoutOptions(): CutoutOption[] {
  return [
    {
      value: 'cherry-mx-basic',
      label: 'Cherry MX Basic (14mm x 14mm)',
      description: 'Standard square cutout for Cherry MX switches',
    },
    {
      value: 'cherry-mx-openable',
      label: 'Cherry MX Openable (14mm x 14mm)',
      description: 'Cherry MX cutout with side notches for opening switches without desoldering',
    },
    {
      value: 'cherry-mx-alps-hybrid',
      label: 'Cherry MX/Alps Hybrid (15.5mm x 14mm)',
      description:
        'Overlapping Cherry MX (14x14mm) and Alps SKCM/L (15.5x12.8mm) rectangles for boards mixing both switch types',
    },
    {
      value: 'alps-skcm',
      label: 'Alps SKCM/L (15.5mm x 12.8mm)',
      description: 'Cutout for Alps SKCM and SKCL switches',
    },
    {
      value: 'alps-skcp',
      label: 'Alps SKCP (16mm x 16mm)',
      description: 'Cutout for Alps SKCP switches',
    },
    {
      value: 'kailh-choc-cpg1350',
      label: 'Kailh Choc CPG1350 (14mm x 14mm)',
      description: 'Cutout for Choc V1 CPG1350, Chery MX compatible',
    },
    {
      value: 'kailh-choc-cpg1350-tight',
      label: 'Kailh Choc CPG1350 Tight (13.8mm x 13.8mm)',
      description: 'Snug cutout for Choc V1 CPG1350, too small for Cherry MX switches',
    },
    {
      value: 'kailh-choc-cpg1353',
      label: 'Kailh Choc V2 CPG1353 (14mm x 14mm)',
      description: 'Cutout for Choc V2 CPG1353 switches',
    },
    {
      value: 'kailh-choc-cpg1232',
      label: 'Kailh Choc CPG1232 (13.7mm x 12.7mm)',
      description: 'Cutout for Choc CPG1232 switches (Mini Choc)',
    },
    {
      value: 'gateron-low-profile',
      label: 'Gateron Low Profile 2.0/3.0 (14mm x 14mm)',
      description: 'Cutout for Gateron Low Profile 2.0 and 3.0 switches',
    },
    {
      value: 'omron-b3g',
      label: 'Omron B3G/B3G-S (13.5mm x 13.5mm)',
      description: 'Cutout for Omron B3G and B3G-S switches',
    },
    {
      value: 'custom-rectangle',
      label: 'Custom Rectangle',
      description: 'Custom rectangular cutout with user-defined dimensions',
    },
  ]
}

/**
 * Validate a fillet radius value for a given cutout type.
 * For custom-rectangle, pass the custom dimensions.
 * Returns an error message if invalid, or null if valid.
 */
export function validateFilletRadius(
  cutoutType: CutoutType,
  radius: number,
  customWidth?: number,
  customHeight?: number,
  sizeAdjust: number = 0,
): string | null {
  if (radius < 0) {
    return 'Fillet radius cannot be negative.'
  }
  const generator = getCutoutGenerator(cutoutType, customWidth, customHeight)
  const maxRadius = generator.getMaxFilletRadius(sizeAdjust)
  if (radius > maxRadius) {
    return `Fillet radius cannot exceed ${D.format(maxRadius)}mm (half of the smallest cutout dimension).`
  }
  return null
}

/**
 * Get the maximum allowed stabilizer fillet radius for a given stabilizer type: half of the
 * shortest edge of its cutout on any key size, after kerf compensation. 0 without stabilizers.
 */
export function getMaxStabilizerFilletRadius(
  stabilizerType: StabilizerType,
  sizeAdjust: number = 0,
): number {
  if (stabilizerType === 'none') return 0
  if (isLowProfileStabType(stabilizerType))
    return getLowProfileMaxFilletRadius(stabilizerType, sizeAdjust)
  if (isMxSpecStabType(stabilizerType)) {
    // the wire channel is narrower from 3U, see getMxSpecLeftPadVertices
    const edges = [2, 3].map((keySize) => {
      const spacing = getCherryMxStabilizerSpacing(keySize)!
      return shortestEdge(
        getMxSpecLeftPadVertices(sizeAdjust / 2, spacing, keySize, stabilizerType),
        (from, to) => !isMxSpecOpenEdge(spacing, from, to),
      )
    })
    return maxCornerRadiusRounded(Math.min(...edges))
  }
  const { width, height } = isMxRectStabType(stabilizerType)
    ? getMxBasicStabDimensions(stabilizerType)
    : ALPS_STAB
  return maxCornerRadius(D.sub(Math.min(width, height), sizeAdjust))
}

/**
 * Validate a stabilizer fillet radius value for a given stabilizer type.
 * Returns an error message if invalid, or null if valid.
 */
export function validateStabilizerFilletRadius(
  stabilizerType: StabilizerType,
  radius: number,
  sizeAdjust: number = 0,
): string | null {
  if (stabilizerType === 'none') return null
  if (radius < 0) {
    return 'Stabilizer fillet radius cannot be negative.'
  }
  const maxRadius = getMaxStabilizerFilletRadius(stabilizerType, sizeAdjust)
  if (radius > maxRadius) {
    return `Stabilizer fillet radius cannot exceed ${maxRadius}mm for this stabilizer type.`
  }
  return null
}

/**
 * Get a cutout generator by type.
 * For 'custom-rectangle', pass the custom dimensions.
 */
export function getCutoutGenerator(
  type: CutoutType,
  customWidth?: number,
  customHeight?: number,
): CutoutGenerator {
  if (type === 'custom-rectangle') {
    return new CustomRectangleCutout(customWidth ?? 14, customHeight ?? 14)
  }
  const generator = cutoutGenerators[type]
  if (!generator) {
    throw new Error(`Unknown cutout type: ${type}`)
  }
  return generator
}

/**
 * Validate a custom cutout dimension (width or height).
 * Returns an error message if invalid, or null if valid.
 */
export function validateCustomCutoutDimension(value: number, label: string): string | null {
  if (value <= 0) {
    return `Custom cutout ${label} must be greater than 0.`
  }
  if (value > 50) {
    return `Custom cutout ${label} cannot exceed 50mm.`
  }
  return null
}

// getCherryMxStabilizerSpacing, getAlpsStabilizerSpacing, alpsSpacingTable
// are imported from plate-dimensions.ts above.

/**
 * Get stabilizer type options for dropdown menus
 */
export function getStabilizerOptions(): StabilizerOption[] {
  return [
    {
      value: 'mx-basic',
      mount: 'pcb',
      label: 'Cherry MX Basic (7mm x 15mm)',
      description: 'Typical Cherry MX stabilizer cutout suited for most occasions',
    },
    {
      value: 'mx-bidirectional',
      mount: 'pcb',
      label: 'Cherry MX Bidirectional (7mm x 18mm)',
      description:
        'Bigger variant of Cherry MX basic cutout, supports both stabilizer orientations',
    },
    {
      value: 'mx-tight',
      mount: 'pcb',
      label: 'Cherry MX Tight (6.75mm x 14mm)',
      description:
        'Smaller variant of Cherry MX basic cutout, may not fit with third party stabilizers',
    },
    {
      value: 'mx-spec',
      mount: 'pcb-or-plate',
      label: 'Cherry MX Spec (6.65mm x 12.29mm)',
      description:
        'Spec-accurate Cherry MX stabilizer cutout with wire channel and plate mount clip cuts',
    },
    {
      value: 'mx-spec-narrow',
      mount: 'pcb-or-plate',
      label: 'Cherry MX Spec Narrow (6.65mm x 12.29mm)',
      description:
        'Almost spec-accurate Cherry MX stabilizer cutout but with narrow wire channel for all key sizes',
    },
    {
      value: 'mx-spec-costar',
      mount: 'pcb-or-plate',
      label: 'Cherry MX Spec + Costar (6.65mm x 14.2mm)',
      description:
        'Fits both Cherry MX and Costar stabilizers, but Cherry plate mount stabilizers hold less firmly than in Cherry MX Spec',
    },
    {
      value: 'costar',
      mount: 'plate',
      label: 'Costar (3.3mm x 14.2mm)',
      description: 'Cutout for Costar and compatible plate-mounted stabilizers',
    },
    {
      value: 'alps-aek',
      mount: 'plate',
      label: 'Alps AEK (2.67mm x 5.21mm)',
      description: 'Alps specific for AEK stabilizer sizes',
    },
    {
      value: 'alps-at101',
      mount: 'plate',
      label: 'Alps AT101 (2.67mm x 5.21mm)',
      description: 'Alps specific for AT101 stabilizer sizes',
    },
    {
      value: 'choc-v1-100',
      mount: 'plate',
      label: 'Kailh Choc V1 (100mm spacebar)',
      description:
        'Clips in from below the plate. For 2u to 2.75u, and 6.25u with 100mm between the stems, as for MBK keycaps',
    },
    {
      value: 'choc-v1-76',
      mount: 'plate',
      label: 'Kailh Choc V1 (76mm spacebar)',
      description:
        'Clips in from below the plate. For 2u to 2.75u, and 6.25u with 76mm between the stems',
    },
    {
      value: 'choc-v2-a',
      mount: 'plate',
      label: 'Kailh Choc V2 type A (6.06mm housing)',
      description:
        'Straight housings, wire slot open to the switch cutout. For 2u to 2.75u and 6.25u',
    },
    {
      value: 'choc-v2-b',
      mount: 'plate',
      label: 'Kailh Choc V2 type B (5.95mm housing)',
      description: 'Housings narrower at the wire, as sold by Keebio. For 2u to 2.75u and 6.25u',
    },
    {
      value: 'gateron-lp',
      mount: 'plate',
      label: 'Gateron Low Profile (6mm x 12.5mm)',
      description: 'For KS-57B stabilizers, 2u to 2.75u and 6.25u',
    },
    {
      value: 'none',
      label: 'None',
      description: 'No stabilizer cutouts',
    },
  ]
}

/**
 * Create a stabilizer cutout model for a key.
 *
 * Each stabilizer consists of two rectangular cutouts positioned symmetrically
 * at ±spacing from the key center. Their size and vertical offset depend on the
 * type, see getMxBasicStabDimensions.
 *
 * For vertical keys (height > width), the assembly is rotated -90 degrees.
 *
 * @param makerjs - The maker.js library
 * @param stabilizerType - Variant
 * @param keyWidth - Key width in keyboard units
 * @param keyHeight - Key height in keyboard units
 * @param filletRadius - Fillet radius in mm
 * @param sizeAdjust - Size adjustment in mm (positive = shrink)
 * @returns A maker.js model with two stabilizer cutouts, or null if key < 2U
 */
export function createStabilizerMxBasicModel(
  makerjs: typeof MakerJs,
  stabilizerType: MxRectStabType,
  keyWidth: number,
  keyHeight: number,
  filletRadius: number,
  sizeAdjust: number,
): MakerJs.IModel | null {
  // Determine effective key size (use larger dimension for vertical keys)
  let keySize = keyWidth
  const isVertical = keyHeight > keyWidth
  if (isVertical) {
    keySize = keyHeight
  }

  const spacing = getCherryMxStabilizerSpacing(keySize)
  if (spacing === null) return null

  const {
    width: stabWidth,
    height: stabHeight,
    moveYBase,
  } = getMxBasicStabDimensions(stabilizerType)

  // Adjusted dimensions after size adjustment (kerf: total width, halve for per-side)
  const w = D.sub(stabWidth, sizeAdjust)
  const h = D.sub(stabHeight, sizeAdjust)
  const clampedFillet = fitCornerRadius(filletRadius, Math.min(w, h))

  // Create a single stabilizer cutout rectangle positioned at the given x offset.
  // Uses a single move() call because makerjs.model.move SETS the origin (not additive).
  function createSingleCutout(xOffset: number): MakerJs.IModel {
    let cutout: MakerJs.IModel
    if (clampedFillet > 0) {
      cutout = new makerjs.models.RoundRectangle(w, h, clampedFillet)
    } else {
      cutout = new makerjs.models.Rectangle(w, h)
    }
    // Rectangle bottom-left at (0,0). Single move to:
    // x: center horizontally on xOffset → -w/2 + xOffset
    const moveX = D.add(D.div(w, -2), xOffset)
    // y: bottom edge at the type's moveYBase (+ sizeAdjust/2 per-side kerf)
    const moveY = D.add(moveYBase, D.div(sizeAdjust, 2))
    cutout = makerjs.model.move(cutout, [moveX, moveY])
    return cutout
  }

  const leftCutout = createSingleCutout(-spacing)
  const rightCutout = createSingleCutout(spacing)

  let stabModel: MakerJs.IModel = {
    models: {
      left: leftCutout,
      right: rightCutout,
    },
  }

  // Rotate -90 degrees for vertical keys
  if (isVertical) {
    stabModel = makerjs.model.rotate(stabModel, -90)
  }

  return stabModel
}

/**
 * Create a spec-accurate Cherry MX stabilizer cutout model for a key.
 *
 * Each stabilizer consists of two complex-profile cutouts with:
 * - Main housing body (~6.65mm x 12.29mm)
 * - Bottom clip notch (~3.05mm x 1.17mm)
 * - Side notch (~0.86mm x 2.79mm)
 * - Horizontal wire channel connecting the two cutouts
 *
 * Based on Cherry MX stabilizer spec sheet dimensions.
 * Reference: yet-another-keyboard-builder StabilizerMXSpec.js
 *
 * @param makerjs - The maker.js library
 * @param stabilizerType - Outline variant
 * @param keyWidth - Key width in keyboard units
 * @param keyHeight - Key height in keyboard units
 * @param filletRadius - Fillet radius in mm
 * @param sizeAdjust - Size adjustment in mm (positive = shrink)
 * @returns A maker.js model with two stabilizer cutouts, or null if key < 2U
 */
export function createStabilizerMxSpecModel(
  makerjs: typeof MakerJs,
  stabilizerType: MxSpecStabType,
  keyWidth: number,
  keyHeight: number,
  filletRadius: number,
  sizeAdjust: number,
): MakerJs.IModel | null {
  let keySize = keyWidth
  const isVertical = keyHeight > keyWidth
  if (isVertical) {
    keySize = keyHeight
  }

  const spacing = getCherryMxStabilizerSpacing(keySize)
  if (spacing === null) return null

  // sizeAdjust is the total kerf width; halve for per-side adjustment
  const points = getMxSpecLeftPadVertices(sizeAdjust / 2, spacing, keySize, stabilizerType)

  // The channel's far end stays open: there the left and right cutouts meet.
  const openEdge = points.findIndex((point, i) =>
    isMxSpecOpenEdge(spacing, point, points[(i + 1) % points.length]!),
  )
  // Start past the open edge, so that consecutive lines always share a corner
  const outline = [...points.slice(openEdge + 1), ...points.slice(0, openEdge + 1)]
  const paths: Record<string, MakerJs.IPath> = {}
  for (let i = 0; i < outline.length - 1; i++) {
    paths[`line${i}`] = new makerjs.paths.Line(outline[i]!, outline[i + 1]!)
  }
  const leftCutout: MakerJs.IModel = { paths }

  // Build right cutout — clone left, then mirror on X axis
  const rightCutout = makerjs.model.mirror(makerjs.model.clone(leftCutout), true, false)

  // Apply fillets to all corners
  if (filletRadius > 0) {
    const edge = shortestEdge(points, (from, to) => !isMxSpecOpenEdge(spacing, from, to))
    const f = fitCornerRadius(filletRadius, edge)
    for (const cutout of [leftCutout, rightCutout]) {
      const cutoutPaths = cutout.paths!
      for (let i = 0; i < outline.length - 2; i++) {
        const arc = makerjs.path.fillet(cutoutPaths[`line${i}`]!, cutoutPaths[`line${i + 1}`]!, f)
        if (arc) {
          cutoutPaths[`fillet${i}`] = arc
        }
      }
    }
  }

  // Position cutouts at stabilizer spacing
  const positionedLeft = makerjs.model.move(leftCutout, [-spacing, 0])
  const positionedRight = makerjs.model.move(rightCutout, [spacing, 0])

  let stabModel: MakerJs.IModel = {
    models: {
      left: positionedLeft,
      right: positionedRight,
    },
  }

  // Rotate -90 degrees for vertical keys
  if (isVertical) {
    stabModel = makerjs.model.rotate(stabModel, -90)
  }

  return stabModel
}

export function createStabilizerAlpsModel(
  makerjs: typeof MakerJs,
  stabilizerType: 'alps-aek' | 'alps-at101',
  keyWidth: number,
  keyHeight: number,
  filletRadius: number,
  sizeAdjust: number,
): MakerJs.IModel | null {
  // Determine effective key size (use larger dimension for vertical keys)
  let keySize = keyWidth
  const isVertical = keyHeight > keyWidth
  if (isVertical) {
    keySize = keyHeight
  }

  const spacing = getAlpsStabilizerSpacing(keySize, stabilizerType === 'alps-at101')
  if (spacing === null) return null

  const { width: stabWidth, height: stabHeight } = ALPS_STAB

  // Adjusted dimensions after size adjustment (kerf: total width, halve for per-side)
  const w = D.sub(stabWidth, sizeAdjust)
  const h = D.sub(stabHeight, sizeAdjust)
  const clampedFillet = fitCornerRadius(filletRadius, Math.min(w, h))

  // Create a single stabilizer cutout rectangle positioned at the given x offset.
  // Uses a single move() call because makerjs.model.move SETS the origin (not additive).
  function createSingleCutout(xOffset: number): MakerJs.IModel {
    let cutout: MakerJs.IModel
    if (clampedFillet > 0) {
      cutout = new makerjs.models.RoundRectangle(w, h, clampedFillet)
    } else {
      cutout = new makerjs.models.Rectangle(w, h)
    }
    // Rectangle bottom-left at (0,0). Single move to:
    // x: center horizontally on xOffset → -w/2 + xOffset
    // y: bottom at -9.085 + sizeAdjust/2 (per-side kerf)
    const moveX = D.add(D.div(w, -2), xOffset)
    const moveY = D.add(-9.085, D.div(sizeAdjust, 2))
    cutout = makerjs.model.move(cutout, [moveX, moveY])
    return cutout
  }

  const leftCutout = createSingleCutout(-spacing)
  const rightCutout = createSingleCutout(spacing)

  let stabModel: MakerJs.IModel = {
    models: {
      left: leftCutout,
      right: rightCutout,
    },
  }

  // Rotate -90 degrees for vertical keys
  if (isVertical) {
    stabModel = makerjs.model.rotate(stabModel, -90)
  }

  return stabModel
}

/**
 * Position and rotate a cutout model at the specified location.
 *
 * Important coordinate transformations:
 * - KLE uses +Y down, maker.js uses +Y up
 * - The Y-axis is already inverted in KeyCutoutPosition.centerY
 * - Rotation is already negated in KeyCutoutPosition.rotationAngle
 *
 * Rotation pivot point: The cutout rotates around its own center.
 *
 * @param cutout - The cutout position data
 * @param cutoutType - The type of cutout to create
 * @returns A positioned and rotated maker.js model
 */
export async function positionCutout(
  cutout: KeyCutoutPosition,
  cutoutType: CutoutType,
  filletRadius: number = 0,
  sizeAdjust: number = 0,
  customWidth?: number,
  customHeight?: number,
  switchRotation: number = 0,
): Promise<MakerJs.IModel> {
  const makerjs = await getMakerJs()
  const generator = getCutoutGenerator(cutoutType, customWidth, customHeight)

  // Create the base cutout model with size adjustment applied
  let model = generator.createModel(makerjs, filletRadius, sizeAdjust)

  // Center the model at the origin (rectangle is created from 0,0 corner)
  // Use adjusted dimensions for centering
  const adjustedWidth = generator.width - sizeAdjust
  const adjustedHeight = generator.height - sizeAdjust
  model = makerjs.model.move(model, [-adjustedWidth / 2, -adjustedHeight / 2])

  // Apply rotation around the origin (which is now the center of the cutout).
  // Combines layout rotation (from key position) with per-switch rotation.
  // switchRotation uses KLE convention (clockwise positive), negate for maker.js (CCW positive).
  const totalRotation = cutout.rotationAngle - (switchRotation || 0)
  if (totalRotation !== 0) {
    model = makerjs.model.rotate(model, totalRotation, [0, 0])
  }

  // Move to final position: center adjusted cutout at the key center.
  // cutout.centerX/Y is the bottom-left position for the original-size cutout;
  // derive the key center and offset by half the adjusted dimensions.
  // Note: makerjs.model.move SETS origin (not additive), so the first move
  // for centering is overwritten — we must compute the correct final origin.
  const keyCenterX = cutout.centerX + cutout.width / 2
  const keyCenterY = cutout.centerY + cutout.height / 2
  model = makerjs.model.move(model, [
    keyCenterX - adjustedWidth / 2,
    keyCenterY - adjustedHeight / 2,
  ])

  return model
}

/**
 * Create a low-profile stabilizer cutout model for a key: one or two closed outlines.
 *
 * @returns A maker.js model, or null when there is no such stabilizer for the key size
 */
export function createLowProfileStabilizerModel(
  makerjs: typeof MakerJs,
  stabilizerType: LowProfileStabType,
  keyWidth: number,
  keyHeight: number,
  filletRadius: number,
  sizeAdjust: number,
): MakerJs.IModel | null {
  const outlines = getLowProfileStabOutlines(
    stabilizerType,
    Math.max(keyWidth, keyHeight),
    sizeAdjust,
  )
  if (!outlines) return null
  const radius = fitCornerRadius(filletRadius, Math.min(...outlines.map((o) => shortestEdge(o))))

  const models: Record<string, MakerJs.IModel> = {}
  outlines.forEach((points, index) => {
    const paths: Record<string, MakerJs.IPath> = {}
    points.forEach((point, i) => {
      paths[`line${i}`] = new makerjs.paths.Line(point, points[(i + 1) % points.length]!)
    })
    if (radius > 0) {
      points.forEach((_, i) => {
        const next = (i + 1) % points.length
        const arc = makerjs.path.fillet(paths[`line${i}`]!, paths[`line${next}`]!, radius)
        if (arc) paths[`fillet${i}`] = arc
      })
    }
    models[`outline${index}`] = { paths }
  })

  const model: MakerJs.IModel = { models }
  return keyHeight > keyWidth ? makerjs.model.rotate(model, -90) : model
}
