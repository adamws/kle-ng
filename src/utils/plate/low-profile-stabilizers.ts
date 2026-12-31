/**
 * Outlines of the plate cutouts for low-profile stabilizers. All of them are
 * plate mounted. SVG/DXF, the 3D model and the JSCAD script use the same outline.
 *
 * Millimetres from the switch centre, y up. The wire of Choc V2 and Gateron
 * stabilizers is at the bottom of the key, as with Cherry MX; that of Choc V1 is
 * at the top, where the source puts the necks. The stabilizer orientation of a key
 * turns them.
 *
 * Sources (dimensions only):
 * - Choc V1: Keebio-Parts Kailh-PG1350-Stab-Cutout, the same outline in marbastlib.
 *   Its spacebar stabilizer exists with 76 mm (marbastlib) and 100 mm (MBK keycaps,
 *   Mt. Choc) between the stems.
 * - Choc V2 type A: Salicylic_acid3 Stab_Hole_Choc_v2_PlateMount, turned by 180°.
 * - Choc V2 type B: Keebio kb-plategen, StabilizerCutout.ts.
 * - Gateron: datasheets KS-57B210T (2U) and KS-57B623T (6.25U). The height of the
 *   housing and the wire slot are measured from the drawing, not labelled in it.
 */

import { maxCornerRadiusRounded, shortestEdge } from './corner-radius'

export const LOW_PROFILE_STAB_TYPES = [
  'choc-v1-100',
  'choc-v1-76',
  'choc-v2-a',
  'choc-v2-b',
  'gateron-lp',
] as const
export type LowProfileStabType = (typeof LOW_PROFILE_STAB_TYPES)[number]

export function isLowProfileStabType(type: string): type is LowProfileStabType {
  return (LOW_PROFILE_STAB_TYPES as readonly string[]).includes(type)
}

export type Point = [number, number]

interface LowProfileStab {
  /** Distance of each stem from the switch centre for 2U to 2.75U keys. */
  spacing: number
  /** The same for 6.25U keys. */
  spacebarSpacing: number
  /** Closed outlines for a distance `s`; every corner is a right angle. */
  outlines: (s: number) => Point[][]
}

const mirrored = (points: Point[]): Point[] => points.map(([x, y]): Point => [-x, y]).reverse()

/** One outline from its right half, which starts and ends where it meets the left one. */
const symmetric = (right: Point[]): Point[][] => [[...right, ...mirrored(right)]]

const chocV1 = (s: number): Point[][] => {
  const right: Point[] = [
    [s - 1.8, 8.45],
    [s + 1.8, 8.45],
    [s + 1.8, 3.8],
    [s + 3.15, 3.8],
    [s + 3.15, -3.05],
    [s - 3.15, -3.05],
    [s - 3.15, 3.8],
    [s - 1.8, 3.8],
  ]
  return [mirrored(right), right]
}

const LOW_PROFILE_STABS: Record<LowProfileStabType, LowProfileStab> = {
  'choc-v1-100': { spacing: 12, spacebarSpacing: 50, outlines: chocV1 },
  'choc-v1-76': { spacing: 12, spacebarSpacing: 38, outlines: chocV1 },
  'choc-v2-a': {
    spacing: 11.9025,
    spacebarSpacing: 50,
    // The wire slot opens into the switch cutout: only 0.14 mm of plate would be
    // left between them. The outline reaches just far enough into the cutout for that,
    // so that it hardly widens a switch cutout of less than 14 mm.
    outlines: (s) =>
      symmetric([
        [7, -6],
        [7, -7.1437],
        [s - 3.03125, -7.1437],
        [s - 3.03125, 4.15],
        [s + 3.03125, 4.15],
        [s + 3.03125, -9.9],
        [s - 3.03125, -9.9],
        [s - 3.03125, -8.9],
      ]),
  },
  'choc-v2-b': {
    spacing: 12,
    spacebarSpacing: 50,
    outlines: (s) =>
      symmetric([
        [s - 2.275, -7.5809],
        [s - 2.275, -4.3191],
        [s - 2.975, -4.3191],
        [s - 2.975, 3.6309],
        [s + 2.975, 3.6309],
        [s + 2.975, -4.3191],
        [s + 2.275, -4.3191],
        [s + 2.275, -9.8809],
        [s - 2.275, -9.8809],
        [s - 2.275, -8.9809],
      ]),
  },
  'gateron-lp': {
    spacing: 12,
    spacebarSpacing: 50,
    outlines: (s) =>
      symmetric([
        [s - 3, -0.15],
        [s - 3, 5.65],
        [s + 3, 5.65],
        [s + 3, -6.85],
        [s + 0.85, -6.85],
        [s + 0.85, -8.025],
        [s - 0.85, -8.025],
        [s - 0.85, -6.85],
        [s - 3, -6.85],
        [s - 3, -2.65],
      ]),
  },
}

/** Largest corner radius: half of the shortest edge on any key size. */
export function getLowProfileMaxFilletRadius(type: LowProfileStabType, sizeAdjust = 0): number {
  const outlines = [2, 6.25].flatMap((size) => getLowProfileStabOutlines(type, size, sizeAdjust)!)
  return maxCornerRadiusRounded(Math.min(...outlines.map((points) => shortestEdge(points))))
}

/**
 * Distance of each stem from the switch centre, or null when no stabilizer of this
 * kind is known for the key size: they are only made for 2U to 2.75U and 6.25U.
 */
export function getLowProfileStabSpacing(type: LowProfileStabType, keySize: number): number | null {
  const { spacing, spacebarSpacing } = LOW_PROFILE_STABS[type]
  if (keySize >= 2 && keySize < 3) return spacing
  if (Math.abs(keySize - 6.25) < 0.01) return spacebarSpacing
  return null
}

/**
 * The outlines (one, or a left and a right one) for a key, counterclockwise and
 * shrunk by `sizeAdjust / 2` on every edge. Null for a key without a stabilizer.
 */
export function getLowProfileStabOutlines(
  type: LowProfileStabType,
  keySize: number,
  sizeAdjust = 0,
): Point[][] | null {
  const s = getLowProfileStabSpacing(type, keySize)
  if (s === null) return null
  return LOW_PROFILE_STABS[type]
    .outlines(s)
    .map((points) => shrink(counterclockwise(points), sizeAdjust / 2))
}

function counterclockwise(points: Point[]): Point[] {
  const area = points.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = points[(i + 1) % points.length]!
    return sum + x * nextY - nextX * y
  }, 0)
  return area < 0 ? [...points].reverse() : points
}

/** Direction of the edge from `a` to `b`, which runs along an axis. */
const direction = (a: Point, b: Point): Point => [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])]

/** Move every edge of a counterclockwise outline inwards by `distance`. */
function shrink(points: Point[], distance: number): Point[] {
  return points.map((point, i): Point => {
    const before = direction(points[(i || points.length) - 1]!, point)
    const after = direction(point, points[(i + 1) % points.length]!)
    // the inside is to the left of an edge: (dx, dy) turned by 90° is (-dy, dx)
    return [
      point[0] - (before[1] + after[1]) * distance,
      point[1] + (before[0] + after[0]) * distance,
    ]
  })
}

/** Replace every corner of an outline by an arc, as points `90° / segments` apart. */
export function roundCorners(points: Point[], radius: number, segments = 8): Point[] {
  if (radius <= 0) return points
  return points.flatMap((point, i) => {
    const back = direction(point, points[(i || points.length) - 1]!)
    const ahead = direction(point, points[(i + 1) % points.length]!)
    const centre = [0, 1].map((axis) => point[axis]! + radius * (back[axis]! + ahead[axis]!))
    return Array.from({ length: segments + 1 }, (_, step): Point => {
      const angle = ((Math.PI / 2) * step) / segments
      const at = (axis: number) =>
        centre[axis]! - radius * (Math.cos(angle) * ahead[axis]! + Math.sin(angle) * back[axis]!)
      return [at(0), at(1)]
    })
  })
}
