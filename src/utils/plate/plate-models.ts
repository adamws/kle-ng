/**
 * 3D models of switches and stabilizers for the plate's 3D preview: which model
 * belongs to a cutout, and how to load it and put it into the plate.
 *
 * Millimetres, z up. The KiSwitch models keep their KiCad frame, with the PCB's top at
 * z = 0; in our own ones that is the plate's top.
 */

import type * as THREE from 'three'
import type { CutoutType, PlateComponents, StabilizerType } from '@/types/plate'
import { getOptionName, getCutoutOptions, getStabilizerOptions } from './cutout-generator'
import { getLowProfileStabSpacing, isLowProfileStabType } from './low-profile-stabilizers'
import { getCherryMxStabilizerSpacing } from './plate-dimensions'

interface ComponentModel {
  file: string
  /** Height of the plate's top in the model, mm. */
  plateTop: number
}

interface StabilizerModel extends ComponentModel {
  /** Distance of each housing from the switch centre in the model, a pair for 2U, mm. */
  spacing: number
}

const CHERRY_MX: ComponentModel = { file: 'switch-cherry-mx.glb', plateTop: 5 }
const CHOC_V1: ComponentModel = { file: 'switch-kailh-choc-v1.glb', plateTop: 2.2 }
/** The PCB mount ones. */
const MX_STABILIZER: StabilizerModel = {
  file: 'stabilizer-cherry-mx.glb',
  plateTop: 5,
  spacing: 11.938,
}
const CHOC_V1_STABILIZER: StabilizerModel = {
  file: 'stabilizer-kailh-choc-v1.glb',
  plateTop: 0,
  spacing: 12,
}
const GATERON_LP_STABILIZER: StabilizerModel = {
  file: 'stabilizer-gateron-low-profile.glb',
  plateTop: 0,
  spacing: 12,
}

const SWITCH_MODELS: Partial<Record<CutoutType, ComponentModel>> = {
  'cherry-mx-basic': CHERRY_MX,
  'cherry-mx-openable': CHERRY_MX,
  'cherry-mx-alps-hybrid': CHERRY_MX,
  'kailh-choc-cpg1350': CHOC_V1,
  'kailh-choc-cpg1350-tight': CHOC_V1,
}

const STABILIZER_MODELS: Partial<Record<StabilizerType, StabilizerModel>> = {
  'mx-basic': MX_STABILIZER,
  'mx-bidirectional': MX_STABILIZER,
  'mx-tight': MX_STABILIZER,
  'mx-spec': MX_STABILIZER,
  'mx-spec-narrow': MX_STABILIZER,
  'mx-spec-costar': MX_STABILIZER,
  'choc-v1-100': CHOC_V1_STABILIZER,
  'choc-v1-76': CHOC_V1_STABILIZER,
  'gateron-lp': GATERON_LP_STABILIZER,
}

function getStabilizerSpacing(type: StabilizerType, keySize: number): number | null {
  return isLowProfileStabType(type)
    ? getLowProfileStabSpacing(type, keySize)
    : getCherryMxStabilizerSpacing(keySize)
}

export interface ModelAvailability {
  available: boolean
  /** What the models show, or why there are none. */
  explanation: string
}

/** Whether there is a model for anything on the plate. */
export function getModelAvailability(components: PlateComponents | undefined): ModelAvailability {
  if (!components) return { available: false, explanation: 'Generate the plate first' }

  const shown: string[] = []
  const missing: string[] = []
  if (components.switches.length > 0) {
    if (SWITCH_MODELS[components.cutoutType]) shown.push('switches')
    else missing.push(`${getOptionName(getCutoutOptions(), components.cutoutType)} switches`)
  }
  if (components.stabilizers.length > 0) {
    if (STABILIZER_MODELS[components.stabilizerType]) shown.push('stabilizers')
    else
      missing.push(
        `${getOptionName(getStabilizerOptions(), components.stabilizerType)} stabilizers`,
      )
  }

  const missingText = `No 3D model available for ${missing.join(' and ')}`
  if (shown.length === 0) {
    return {
      available: false,
      explanation: missing.length > 0 ? missingText : 'No switches or stabilizers on this plate',
    }
  }
  const shownText = `Show 3D models of the ${shown.join(' and ')} in the plate`
  return {
    available: true,
    explanation: missing.length > 0 ? `${shownText}. ${missingText}` : shownText,
  }
}

interface ModelPart {
  geometry: THREE.BufferGeometry
  color: THREE.Color
  /** Line segments for the wireframe view. */
  outline: THREE.BufferGeometry
}

const modelCache = new Map<string, Promise<ModelPart[]>>()

function loadModel(file: string): Promise<ModelPart[]> {
  let model = modelCache.get(file)
  if (!model) {
    model = fetchModel(file)
    modelCache.set(file, model)
    // a failed load can be tried again
    model.catch(() => modelCache.delete(file))
  }
  return model
}

async function fetchModel(file: string): Promise<ModelPart[]> {
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
  const gltf = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}data/models/${file}`)
  const parts: ModelPart[] = []
  gltf.scene.traverse((object) => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh) return
    const outline = gltf.scene.getObjectByName(`${mesh.name}-outline`) as THREE.LineSegments
    parts.push({
      geometry: mesh.geometry,
      outline: outline.geometry,
      color: (mesh.material as THREE.MeshStandardMaterial).color,
    })
  })
  return parts
}

/**
 * Move the two halves of a stabilizer model outwards by `shift`. Between them there
 * is only the straight wire, which gets longer.
 */
export function spreadStabilizer(positions: ArrayLike<number>, shift: number): Float32Array {
  const result = Float32Array.from(positions)
  for (let i = 0; i < result.length; i += 3) {
    result[i]! += Math.sign(result[i]!) * shift
  }
  return result
}

interface Placement {
  x: number
  y: number
  rotation: number
}

/**
 * Build the models of everything on the plate that has one. The plate lies with
 * its back on z = 0. With `wireframe` they are outlines. The caller disposes of the group with disposePlateModels.
 */
export async function createPlateModels(
  T: typeof THREE,
  components: PlateComponents,
  wireframe = false,
): Promise<THREE.Group> {
  const group = new T.Group()

  const add = (
    parts: ModelPart[],
    { plateTop }: ComponentModel,
    placements: Placement[],
    reshape?: (positions: ArrayLike<number>) => Float32Array,
  ) => {
    for (const part of parts) {
      // The scene owns its geometry, the cached one stays as it was loaded
      const geometry = (wireframe ? part.outline : part.geometry).clone()
      if (reshape) {
        const positions = reshape(geometry.getAttribute('position').array)
        geometry.setAttribute('position', new T.BufferAttribute(positions, 3))
        geometry.computeBoundingBox()
        geometry.computeBoundingSphere()
      }
      const matrices = placements.map(({ x, y, rotation }) =>
        new T.Matrix4()
          .makeRotationZ((rotation * Math.PI) / 180)
          .setPosition(x, y, components.thickness - plateTop),
      )
      if (wireframe) {
        // three.js has no instanced lines; the copies share geometry and material
        const material = new T.LineBasicMaterial({ color: part.color })
        for (const matrix of matrices) {
          const lines = new T.LineSegments(geometry, material)
          lines.applyMatrix4(matrix)
          group.add(lines)
        }
      } else {
        const material = new T.MeshPhongMaterial({ color: part.color, flatShading: true })
        const mesh = new T.InstancedMesh(geometry, material, matrices.length)
        matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix))
        group.add(mesh)
      }
    }
  }

  const switchModel = SWITCH_MODELS[components.cutoutType]
  const stabilizerModel = STABILIZER_MODELS[components.stabilizerType]
  const [switchParts, stabilizerParts] = await Promise.all([
    switchModel && components.switches.length > 0 ? loadModel(switchModel.file) : [],
    stabilizerModel && components.stabilizers.length > 0 ? loadModel(stabilizerModel.file) : [],
  ])

  if (switchModel) add(switchParts, switchModel, components.switches)
  if (stabilizerModel) {
    const bySpacing = new Map<number, Placement[]>()
    for (const stabilizer of components.stabilizers) {
      const spacing = getStabilizerSpacing(components.stabilizerType, stabilizer.keySize)
      if (spacing === null) continue
      bySpacing.set(spacing, [...(bySpacing.get(spacing) ?? []), stabilizer])
    }
    for (const [spacing, placements] of bySpacing) {
      const shift = spacing - stabilizerModel.spacing
      add(stabilizerParts, stabilizerModel, placements, (p) => spreadStabilizer(p, shift))
    }
  }
  return group
}

export function disposePlateModels(group: THREE.Group): void {
  for (const child of group.children) {
    const part = child as THREE.InstancedMesh | THREE.LineSegments
    part.geometry.dispose()
    ;(part.material as THREE.Material).dispose()
    if ('isInstancedMesh' in part) part.dispose()
  }
  group.removeFromParent()
}
