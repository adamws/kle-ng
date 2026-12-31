import { describe, it, expect } from 'vitest'
import makerjs from 'makerjs'
import DxfParser from 'dxf-json'
import type { PolylineEntity } from 'dxf-json'
import { Key } from '@adamws/kle-serial'
import * as jscadModeling from '@jscad/modeling'
import {
  getLowProfileMaxFilletRadius,
  getLowProfileStabOutlines,
  LOW_PROFILE_STAB_TYPES,
  type LowProfileStabType,
} from '../low-profile-stabilizers'
import { buildPlate } from '../plate-builder'
import { createLowProfileStabilizerModel } from '../cutout-generator'
import { buildStabScript, createStabGeoms, placeGeom2, type Geom2 } from '../jscad-cutouts'
import { ScriptShapeRegistry } from '../jscad-cutouts/geom-utils'

const { union, subtract } = jscadModeling.booleans
const { measureArea, measureBoundingBox } = jscadModeling.measurements
const { rectangle } = jscadModeling.primitives

/** The cutout as overlapping rectangles, [x from, x to, y from, y to] of the right half. */
type Rect = [number, number, number, number]
const RECTANGLES: Record<LowProfileStabType, (s: number) => Rect[]> = {
  'choc-v1-100': (s) => [
    [s - 3.15, s + 3.15, -3.05, 3.8],
    [s - 1.8, s + 1.8, 0, 8.45],
  ],
  'choc-v1-76': (s) => [
    [s - 3.15, s + 3.15, -3.05, 3.8],
    [s - 1.8, s + 1.8, 0, 8.45],
  ],
  'choc-v2-a': (s) => [
    [s - 3.03125, s + 3.03125, -9.9, 4.15],
    [-0.01, s, -8.9, -7.1437],
    [-0.01, 7, -8.9, -6],
  ],
  'choc-v2-b': (s) => [
    [s - 2.975, s + 2.975, -4.3191, 3.6309],
    [s - 2.275, s + 2.275, -9.8809, 0],
    [-0.01, s, -8.9809, -7.5809],
  ],
  'gateron-lp': (s) => [
    [s - 3, s + 3, -6.85, 5.65],
    [s - 0.85, s + 0.85, -8.025, 0],
    [-0.01, s, -2.65, -0.15],
  ],
}
const SPACING: Record<LowProfileStabType, [number, number]> = {
  'choc-v1-100': [12, 50],
  'choc-v1-76': [12, 38],
  'choc-v2-a': [11.9025, 50],
  'choc-v2-b': [12, 50],
  'gateron-lp': [12, 50],
}

/** The expected cutout: the rectangles and their mirror images. */
function expected(type: LowProfileStabType, s: number): Geom2 {
  const rects = RECTANGLES[type](s).flatMap(([x0, x1, y0, y1]) => [
    [x0, x1, y0, y1],
    [-x1, -x0, y0, y1],
  ])
  return union(
    ...rects.map(([x0, x1, y0, y1]) =>
      rectangle({ size: [x1! - x0!, y1! - y0!], center: [(x0! + x1!) / 2, (y0! + y1!) / 2] }),
    ),
  ) as Geom2
}

const geom = (type: LowProfileStabType, opts: Parameters<typeof createStabGeoms>[1]) =>
  union(...createStabGeoms(type, opts)!) as Geom2
const difference = (a: Geom2, b: Geom2) => measureArea(subtract(a, b)) + measureArea(subtract(b, a))

function makerArea(model: makerjs.IModel): number {
  const chains = makerjs.model.findChains(model) as makerjs.IChain[]
  expect(chains.every((chain) => chain.endless)).toBe(true)
  return chains.reduce((sum, chain) => {
    const points = makerjs.chain.toKeyPoints(chain, 0.02) as [number, number][]
    const area = points.reduce((acc, [x, y], i) => {
      const [nextX, nextY] = points[(i + 1) % points.length]!
      return acc + (x * nextY - nextX * y) / 2
    }, 0)
    return sum + Math.abs(area)
  }, 0)
}

describe.each([...LOW_PROFILE_STAB_TYPES])('low-profile stabilizer %s', (type) => {
  it('cuts the documented shape at the documented spacing', () => {
    const [small, spacebar] = SPACING[type]
    for (const [keyWidth, s] of [
      [2, small],
      [2.25, small],
      [2.75, small],
      [6.25, spacebar],
    ] as const) {
      expect(difference(geom(type, { keyWidth, keyHeight: 1 }), expected(type, s))).toBeLessThan(
        0.01,
      )
    }
  })

  it.each([1, 1.75, 3, 5.5, 6, 6.5, 7])('cuts nothing for a %su key', (keyWidth) => {
    expect(getLowProfileStabOutlines(type, keyWidth)).toBeNull()
    expect(createLowProfileStabilizerModel(makerjs, type, keyWidth, 1, 0, 0)).toBeNull()
    expect(createStabGeoms(type, { keyWidth, keyHeight: 1 })).toBeNull()
    expect(buildStabScript(type, 'stab', { keyWidth, keyHeight: 1 }, 0, 0, 0)).toBeNull()
  })

  it.each([0.2, -0.2])('moves every edge by half of a %s mm size adjustment', (sizeAdjust) => {
    const plain = getLowProfileStabOutlines(type, 2)!
    const adjusted = getLowProfileStabOutlines(type, 2, sizeAdjust)!
    plain.forEach((points, index) =>
      points.forEach((point, i) => {
        const moved = adjusted[index]![i]!
        expect(Math.abs(moved[0] - point[0])).toBeCloseTo(0.1, 9)
        expect(Math.abs(moved[1] - point[1])).toBeCloseTo(0.1, 9)
      }),
    )
    // to the inside for a positive adjustment: nothing sticks out of the larger shape
    const [a, b] = [0, sizeAdjust].map((value) =>
      geom(type, { keyWidth: 2, keyHeight: 1, sizeAdjust: value }),
    ) as [Geom2, Geom2]
    const [smaller, larger] = sizeAdjust > 0 ? [b, a] : [a, b]
    expect(measureArea(subtract(smaller, larger))).toBeLessThan(1e-6)
  })

  it.each([
    [2, 1, 0, 0, 0],
    [6.25, 1, 0.1, 0, 30],
    [1, 2, -0.5, 1, 0],
    [2, 1, 0.5, 1, 90],
  ])(
    'gives the same shape in 2D, 3D and script (%su × %su, adjust %s, fillet × %s, turned %s°)',
    (keyWidth, keyHeight, sizeAdjust, filletShare, rotation) => {
      const filletRadius = filletShare * getLowProfileMaxFilletRadius(type)
      const opts = { keyWidth, keyHeight, sizeAdjust, filletRadius }
      const shape = placeGeom2(geom(type, opts), 40, -20, rotation)

      const model = createLowProfileStabilizerModel(
        makerjs,
        type,
        keyWidth,
        keyHeight,
        filletRadius,
        sizeAdjust,
      )!
      const placed = makerjs.model.move(makerjs.model.rotate(model, rotation, [0, 0]), [40, -20])
      const extents = makerjs.measure.modelExtents(placed)!
      const [low, high] = measureBoundingBox(shape) as [number[], number[]]
      for (const axis of [0, 1]) {
        expect(low[axis]).toBeCloseTo(extents.low[axis]!, 2)
        expect(high[axis]).toBeCloseTo(extents.high[axis]!, 2)
      }
      expect(Math.abs(makerArea(placed) - measureArea(shape))).toBeLessThan(0.1)

      const registry = new ScriptShapeRegistry()
      const lines = buildStabScript(type, 'stab', opts, 40, -20, rotation, 'comment', registry)!
      const script = [...registry.getDefinitionLines(), ...lines, 'return stab'].join('\n')
      const scripted = new Function('polygon', 'union', 'rotateZ', 'translate', script)(
        jscadModeling.primitives.polygon,
        union,
        jscadModeling.transforms.rotateZ,
        jscadModeling.transforms.translate,
      ) as Geom2
      expect(difference(shape, scripted)).toBeLessThan(0.1)
    },
  )

  it('merges with the switch cutout, also where their edges coincide', async () => {
    const { dxfContent } = await buildPlate([Object.assign(new Key(), { width: 2 })], {
      cutoutType: 'cherry-mx-basic',
      stabilizerType: type,
      mergeCutouts: true,
    })
    const loops = new DxfParser()
      .parseSync(dxfContent)
      .entities.filter((e): e is PolylineEntity => e.type === 'POLYLINE')
    const merged = loops.reduce((sum, { vertices }) => {
      const area = vertices.reduce((acc, { x, y }, i) => {
        const next = vertices[(i + 1) % vertices.length]!
        return acc + (x * next.y - next.x * y) / 2
      }, 0)
      return sum + Math.abs(area)
    }, 0)
    const cutouts = union(
      rectangle({ size: [14, 14] }),
      geom(type, { keyWidth: 2, keyHeight: 1 }),
    ) as Geom2
    expect(merged).toBeCloseTo(measureArea(cutouts), 1)
    const joined = type === 'choc-v2-a' || type === 'gateron-lp'
    expect(loops).toHaveLength(joined ? 1 : type === 'choc-v2-b' ? 2 : 3)
  })

  it('rounds every corner up to the largest radius', () => {
    const radius = getLowProfileMaxFilletRadius(type)
    const model = createLowProfileStabilizerModel(makerjs, type, 2, 1, radius, 0)!
    const corners = getLowProfileStabOutlines(type, 2)!.flat().length
    const arcs = Object.values(model.models!)
      .flatMap((outline) => Object.values(outline.paths!))
      .filter((path) => path.type === 'arc')
    expect(arcs).toHaveLength(corners)
  })
})

it('reports the long keys that get no stabilizer cutout', async () => {
  const sizes = [1, 7, 2, 3, 6.25, 7]
  const keys = sizes.map((width, y) => Object.assign(new Key(), { width, y }))
  keys.push(Object.assign(new Key(), { height: 4, x: 10 }))
  const missing = async (stabilizerType: 'choc-v1-100' | 'mx-basic' | 'none') =>
    (await buildPlate(keys, { cutoutType: 'kailh-choc-cpg1350', stabilizerType })).components
      ?.unstabilizedKeySizes
  expect(await missing('choc-v1-100')).toEqual([3, 4, 7])
  expect(await missing('mx-basic')).toEqual([])
  expect(await missing('none')).toEqual([])
})
