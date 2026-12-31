import { describe, it, expect } from 'vitest'
import makerjs from 'makerjs'
import { Key } from '@adamws/kle-serial'
import * as jscadModeling from '@jscad/modeling'
import { CUTOUT_TYPE_VALUES, STABILIZER_TYPE_VALUES, type StabilizerType } from '@/types/plate'
import { buildPlate, type PlateBuilderOptions } from '../plate-builder'
import {
  getCutoutGenerator,
  getMaxStabilizerFilletRadius,
  validateFilletRadius,
  validateStabilizerFilletRadius,
} from '../cutout-generator'
import { fitCornerRadius, maxCornerRadiusRounded, shortestEdge } from '../corner-radius'

const KERFS = [0, 0.05, 0.1, 0.2, -0.1]
const OUTLINE: PlateBuilderOptions['outline'] = {
  outlineType: 'rectangular',
  marginTop: 5,
  marginBottom: 5,
  marginLeft: 5,
  marginRight: 5,
  tightMargin: 5,
  filletRadius: 0,
  mergeWithCutouts: true,
}

/** A polyline vertex with a bulge (group code 42) starts an arc. */
const arcs = (dxf: string) => [...dxf.matchAll(/^ *42\r?\n-?[\d.]+\r?$/gm)].length

async function build(options: PlateBuilderOptions, width = 2) {
  const plate = await buildPlate([Object.assign(new Key(), { width })], {
    outline: OUTLINE,
    ...options,
  })
  // the script has rounded numbers, and has to run too
  const script = plate.jscadScript!.replace(/^import .*$/gm, '')
  const main = new Function('jscadModeling', 'require', 'module', `${script}\nreturn main()`)
  main(jscadModeling, () => jscadModeling, { exports: {} })
  expect(plate.stlData).toBeTruthy()
  return arcs(plate.dxfContent)
}

describe('corner radius limits', () => {
  it('come from the shortest edge', () => {
    const edge = shortestEdge([
      [0, 0],
      [4, 0],
      [4, 0.7874],
      [0, 0.7874],
    ])
    expect(edge).toBe(0.7874)
    expect(maxCornerRadiusRounded(edge)).toBe(0.39)
    // float noise doesn't cost a step
    expect(maxCornerRadiusRounded(6.45 - 5.69)).toBe(0.38)
    // something is left of the edge
    expect(fitCornerRadius(0.4, 0.8)).toBeCloseTo(0.399)
    expect(fitCornerRadius(0.3, 0.8)).toBe(0.3)
  })

  it('are these for the stabilizers', () => {
    const limits = Object.fromEntries(
      STABILIZER_TYPE_VALUES.map((type) => [type, getMaxStabilizerFilletRadius(type)]),
    ) as Record<StabilizerType, number>
    expect(limits).toEqual({
      'mx-basic': 3.5,
      'mx-bidirectional': 3.5,
      'mx-tight': 3.375,
      'mx-spec': 0.39,
      'mx-spec-narrow': 0.43,
      'mx-spec-costar': 0.38,
      costar: 1.65,
      'alps-aek': 1.335,
      'alps-at101': 1.335,
      'choc-v1-100': 0.67,
      'choc-v1-76': 0.67,
      'choc-v2-a': 0.5,
      'choc-v2-b': 0.35,
      'gateron-lp': 0.58,
      none: 0,
    })
  })

  it('follow the kerf where it shortens the edge', () => {
    const openable = (kerf: number) =>
      getCutoutGenerator('cherry-mx-openable').getMaxFilletRadius(kerf)
    expect(openable(0)).toBe(0.4)
    expect(openable(0.2)).toBe(0.35)
    expect(validateFilletRadius('cherry-mx-openable', 0.4)).toBeNull()
    expect(validateFilletRadius('cherry-mx-openable', 0.4, 0, 0, 0.2)).toContain('0.35mm')
    expect(validateStabilizerFilletRadius('costar', 1.65)).toBeNull()
    expect(validateStabilizerFilletRadius('costar', 1.65, 0.2)).toContain('1.55mm')
    expect(getMaxStabilizerFilletRadius('mx-spec', 0.2)).toBe(0.39)
  })
})

describe('at its largest corner radius', () => {
  it.each(CUTOUT_TYPE_VALUES)('every corner of the %s switch cutout is rounded', async (type) => {
    const custom = { customCutoutWidth: 13.3, customCutoutHeight: 14 }
    const generator = getCutoutGenerator(type, 13.3, 14)
    for (const sizeAdjust of KERFS) {
      const options = { cutoutType: type, sizeAdjust, ...custom }
      const rounded = await build({
        ...options,
        filletRadius: generator.getMaxFilletRadius(sizeAdjust),
      })
      expect(rounded).toBeGreaterThan(0)
      expect(rounded, `kerf ${sizeAdjust}`).toBe(await build({ ...options, filletRadius: 0.1 }))
    }
  })

  it.each(STABILIZER_TYPE_VALUES.filter((type) => type !== 'none'))(
    'every corner of the %s stabilizer cutout is rounded',
    async (type) => {
      for (const width of [2, 6.25])
        for (const sizeAdjust of KERFS) {
          const options = {
            cutoutType: 'cherry-mx-basic',
            stabilizerType: type,
            sizeAdjust,
          } as const
          const radius = getMaxStabilizerFilletRadius(type, sizeAdjust)
          const rounded = await build({ ...options, stabilizerFilletRadius: radius }, width)
          expect(rounded).toBeGreaterThan(0)
          expect(rounded, `${width}U, kerf ${sizeAdjust}`).toBe(
            await build({ ...options, stabilizerFilletRadius: 0.1 }, width),
          )
        }
    },
  )
})

it('maker.js keeps something of an edge between two corners', () => {
  // why fitCornerRadius stays below half of it
  const line = (a: [number, number], b: [number, number]) => new makerjs.paths.Line(a, b)
  const corners = (radius: number) => {
    const edges = [line([0, 0], [5, 0]), line([5, 0], [5, 0.8]), line([5, 0.8], [0, 0.8])] as const
    return [
      makerjs.path.fillet(edges[0], edges[1], radius),
      makerjs.path.fillet(edges[1], edges[2], radius),
    ].map(Boolean)
  }
  expect(corners(0.4)).toEqual([true, false])
  expect(corners(fitCornerRadius(0.4, 0.8))).toEqual([true, true])
})
