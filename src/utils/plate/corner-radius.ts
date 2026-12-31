/**
 * How large the corners of a cutout can be rounded. A rounded corner takes its radius off
 * both edges it joins, so an edge between two of them has to be twice as long. The limits
 * come from the outline as it is drawn, after kerf compensation.
 */
import { D } from '@/utils/decimal-math'

/**
 * Left of an edge between two corners of the largest radius, on each side, mm: neither
 * maker.js nor JSCAD rounds corners that use up all of it. Not less, because the JSCAD
 * script has three decimals.
 */
const CLEARANCE = 1e-3

/** The largest radius for corners that share an edge of this length, mm. */
export function maxCornerRadius(edge: number): number {
  return Math.max(0, D.div(edge, 2))
}

/** The same, rounded down to 0.01 mm: for the odd lengths of the manufacturers' outlines. */
export function maxCornerRadiusRounded(edge: number): number {
  // the tolerance keeps float noise, as in 5.6896 - 6.45, from costing a step
  return Math.floor(maxCornerRadius(edge) * 100 + 1e-6) / 100
}

/** The radius to draw: as asked for, or what fits on the shortest edge. */
export function fitCornerRadius(radius: number, shortestEdge: number): number {
  return Math.max(0, Math.min(radius, shortestEdge / 2 - CLEARANCE))
}

/** The shortest edge of a closed outline; `counts` leaves out edges without two corners. */
export function shortestEdge(
  points: [number, number][],
  counts: (from: [number, number], to: [number, number]) => boolean = () => true,
): number {
  const lengths = points.flatMap((from, i) => {
    const to = points[(i + 1) % points.length]!
    return counts(from, to) ? [Math.hypot(to[0] - from[0], to[1] - from[1])] : []
  })
  return Math.min(...lengths)
}
