import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest'
import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { readFileSync } from 'node:fs'
import { Key } from '@adamws/kle-serial'
import type { PlateComponents } from '@/types/plate'
import { buildPlate, type PlateBuilderOptions } from '../plate-builder'
import {
  createPlateModels,
  disposePlateModels,
  getModelAvailability,
  spreadStabilizer,
} from '../plate-models'

/** Stands in for every model file: a 20 mm cube with its outline. */
async function loadCube() {
  const scene = new THREE.Group()
  const cube = new THREE.BoxGeometry(20, 20, 20)
  const mesh = new THREE.Mesh(cube, new THREE.MeshStandardMaterial())
  mesh.name = 'part-0'
  const outline = new THREE.LineSegments(new THREE.EdgesGeometry(cube))
  outline.name = 'part-0-outline'
  scene.add(mesh, outline)
  return { scene } as unknown as GLTF
}

const placement = { x: 0, y: 0, rotation: 0 }

function plate(overrides: Partial<PlateComponents> = {}): PlateComponents {
  return {
    cutoutType: 'cherry-mx-basic',
    stabilizerType: 'mx-basic',
    thickness: 1.5,
    switches: [placement],
    stabilizers: [{ ...placement, keySize: 2 }],
    ...overrides,
  }
}

describe('getModelAvailability', () => {
  it('offers the models of switches and stabilizers', () => {
    expect(getModelAvailability(plate())).toEqual({
      available: true,
      explanation: 'Show 3D models of the switches and stabilizers in the plate',
    })
  })

  it('says which part has no model when only the other one can be shown', () => {
    expect(getModelAvailability(plate({ stabilizerType: 'costar' }))).toEqual({
      available: true,
      explanation:
        'Show 3D models of the switches in the plate. No 3D model available for Costar stabilizers',
    })
    expect(getModelAvailability(plate({ cutoutType: 'gateron-low-profile' }))).toEqual({
      available: true,
      explanation:
        'Show 3D models of the stabilizers in the plate. No 3D model available for Gateron Low Profile 2.0/3.0 switches',
    })
  })

  it('is unavailable, with the reason, when nothing on the plate has a model', () => {
    expect(
      getModelAvailability(plate({ cutoutType: 'alps-skcm', stabilizerType: 'alps-aek' })),
    ).toEqual({
      available: false,
      explanation: 'No 3D model available for Alps SKCM/L switches and Alps AEK stabilizers',
    })
    // the stabilizer type has a model, but no key on the plate needs one
    expect(getModelAvailability(plate({ cutoutType: 'omron-b3g', stabilizers: [] }))).toEqual({
      available: false,
      explanation: 'No 3D model available for Omron B3G/B3G-S switches',
    })
    expect(getModelAvailability(plate({ switches: [], stabilizers: [] })).available).toBe(false)
    expect(getModelAvailability(undefined).available).toBe(false)
  })

  it('has the model files it refers to, with an outline for every part', () => {
    for (const name of [
      'switch-cherry-mx',
      'switch-kailh-choc-v1',
      'stabilizer-cherry-mx',
      'stabilizer-kailh-choc-v1',
      'stabilizer-gateron-low-profile',
    ]) {
      const glb = readFileSync(`public/data/models/${name}.glb`)
      const json = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)))
      const names: string[] = json.meshes.map((mesh: { name: string }) => mesh.name)
      const parts = names.filter((n) => !n.endsWith('-outline'))
      expect(parts.length).toBeGreaterThan(0)
      expect(names).toEqual(expect.arrayContaining(parts.map((n) => `${n}-outline`)))
    }
  })
})

describe('spreadStabilizer', () => {
  it('moves the halves apart and leaves the original alone', () => {
    const model = [-11.938, 1, 2, 11.938, 3, 4]
    const spread = Array.from(spreadStabilizer(model, 38))
    ;[-49.938, 1, 2, 49.938, 3, 4].forEach((v, i) => expect(spread[i]).toBeCloseTo(v, 4))
    expect(model[0]).toBe(-11.938)
  })
})

describe('createPlateModels', () => {
  beforeAll(() => {
    vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockImplementation(loadCube)
  })
  afterAll(() => {
    vi.restoreAllMocks()
  })

  const components = plate({
    thickness: 3,
    switches: [placement, { x: 19.05, y: 0, rotation: 90 }],
    stabilizers: [{ ...placement, keySize: 6.25 }],
  })

  it.each([
    ['choc-v1-100', 50],
    ['choc-v1-76', 38],
    ['gateron-lp', 50],
  ] as const)('puts %s stems %s mm from the switch centre', async (stabilizerType, spacing) => {
    const group = await createPlateModels(THREE, { ...components, stabilizerType, switches: [] })
    const box = new THREE.Box3().setFromObject(group)
    expect(box.max.x).toBeCloseTo(10 + spacing - 12, 3)
    // the origin of these models is at the plate's top
    expect(box.max.z).toBeCloseTo(10 + 3, 3)
  })

  it.each([false, true])('puts the models at the same places, wireframe: %s', async (wireframe) => {
    const group = await createPlateModels(THREE, components, wireframe)
    const box = new THREE.Box3().setFromObject(group)
    // the spread stabilizer to the left, the plate's top 5 mm above the model's origin
    expect(box.min.x).toBeCloseTo(-10 - (50 - 11.938), 3)
    expect(box.min.z).toBeCloseTo(-10 + 3 - 5, 3)
    expect(box.max.z).toBeCloseTo(10 + 3 - 5, 3)
    expect(group.children.some((c) => c instanceof THREE.Mesh)).toBe(!wireframe)
    expect(group.children.some((c) => c instanceof THREE.LineSegments)).toBe(wireframe)
    expect(() => disposePlateModels(group)).not.toThrow()
  })
})

describe('buildPlate components', () => {
  const options: PlateBuilderOptions = {
    cutoutType: 'cherry-mx-basic',
    stabilizerType: 'mx-basic',
    spacingX: 19.05,
    spacingY: 19.05,
    thickness: 3,
  }
  function key(props: Partial<Key>): Key {
    return Object.assign(new Key(), props)
  }

  it('places switches and stabilizers where their cutouts are', async () => {
    const { components } = await buildPlate(
      [key({ x: 0 }), key({ x: 1, width: 6.25 }), key({ x: 0, y: 1, height: 2 })],
      options,
    )
    expect(components).toMatchObject({
      cutoutType: 'cherry-mx-basic',
      stabilizerType: 'mx-basic',
      thickness: 3,
    })
    const switches = components!.switches
    expect(switches).toHaveLength(3)
    expect(switches[1]!.x).toBeCloseTo(3.625 * 19.05, 3)
    expect(switches[2]!.y).toBeCloseTo(-1.5 * 19.05, 3)

    const [wide, tall] = components!.stabilizers
    expect(components!.stabilizers).toHaveLength(2)
    expect(wide).toMatchObject({ rotation: 0, keySize: 6.25 })
    expect(wide!.x).toBeCloseTo(switches[1]!.x, 6)
    expect(tall).toMatchObject({ rotation: -90, keySize: 2 })
    expect(tall!.y).toBeCloseTo(switches[2]!.y, 6)
  })

  it('turns them with the key and its own switch and stabilizer orientation', async () => {
    const { components } = await buildPlate(
      [key({ width: 2, rotation_angle: 30, switchRotation: 90, stabRotation: 180 })],
      options,
    )
    expect(components!.switches[0]!.rotation).toBe(-30 - 90)
    expect(components!.stabilizers[0]!.rotation).toBe(-30 - 180)
  })

  it('leaves out rotary encoders and doubled keys', async () => {
    const { components } = await buildPlate(
      [key({ x: 0 }), key({ x: 0 }), key({ x: 1, sm: 'rot_ec11' })],
      options,
    )
    expect(components!.switches).toHaveLength(1)
  })
})
