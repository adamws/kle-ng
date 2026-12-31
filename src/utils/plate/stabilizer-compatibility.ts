/**
 * Which stabilizers go with which switches. One keycap sits on both, so they need the
 * same keycap mount, and they have to be made for the same height above the plate.
 * The sources are listed in docs/development/plate-generator.md.
 */
import type { CutoutType, StabilizerType } from '@/types/plate'

type KeycapMount = 'mx' | 'alps' | 'choc'
type StabilizerFamily = 'cherry-costar' | 'alps' | 'choc-v1' | 'mx-low-profile'

const STABILIZER_FAMILY: Record<Exclude<StabilizerType, 'none'>, StabilizerFamily> = {
  'mx-basic': 'cherry-costar',
  'mx-bidirectional': 'cherry-costar',
  'mx-tight': 'cherry-costar',
  'mx-spec': 'cherry-costar',
  'mx-spec-narrow': 'cherry-costar',
  'mx-spec-costar': 'cherry-costar',
  costar: 'cherry-costar',
  'alps-aek': 'alps',
  'alps-at101': 'alps',
  'choc-v1-100': 'choc-v1',
  'choc-v1-76': 'choc-v1',
  // Choc V2 and Gateron stabilizers are used with each other's switches
  'choc-v2-a': 'mx-low-profile',
  'choc-v2-b': 'mx-low-profile',
  'gateron-lp': 'mx-low-profile',
}

const FAMILY_MOUNT: Record<StabilizerFamily, KeycapMount> = {
  'cherry-costar': 'mx',
  alps: 'alps',
  'choc-v1': 'choc',
  'mx-low-profile': 'mx',
}

interface SwitchStabilizers {
  keycapMounts: KeycapMount[]
  families: StabilizerFamily[]
  suggested: StabilizerType
}

const MX: SwitchStabilizers = {
  keycapMounts: ['mx'],
  families: ['cherry-costar'],
  suggested: 'mx-basic',
}
// Some keycap sets for Alps switches have Cherry or Costar mounts for the stabilizers
const ALPS: SwitchStabilizers = {
  keycapMounts: ['alps'],
  families: ['alps', 'cherry-costar'],
  suggested: 'alps-aek',
}
const CHOC_V1: SwitchStabilizers = {
  keycapMounts: ['choc'],
  families: ['choc-v1'],
  suggested: 'choc-v1-100',
}

/** null: the cutout belongs to no particular switch. */
const SWITCH_STABILIZERS: Record<CutoutType, SwitchStabilizers | null> = {
  'cherry-mx-basic': MX,
  'cherry-mx-openable': MX,
  'cherry-mx-alps-hybrid': {
    keycapMounts: ['mx', 'alps'],
    families: ['cherry-costar', 'alps'],
    suggested: 'mx-basic',
  },
  'alps-skcm': ALPS,
  'alps-skcp': ALPS,
  'kailh-choc-cpg1350': CHOC_V1,
  'kailh-choc-cpg1350-tight': CHOC_V1,
  'kailh-choc-cpg1353': {
    keycapMounts: ['mx'],
    families: ['mx-low-profile'],
    suggested: 'choc-v2-b',
  },
  'kailh-choc-cpg1232': CHOC_V1,
  'gateron-low-profile': {
    keycapMounts: ['mx'],
    families: ['mx-low-profile'],
    suggested: 'gateron-lp',
  },
  // the Omron B3G-S of the 1980s, with an Alps keycap mount
  'omron-b3g': ALPS,
  'custom-rectangle': null,
}

export interface StabilizerMismatch {
  /** `keycaps`: no keycap fits both. `height`: one does, but they are made for different heights. */
  reason: 'keycaps' | 'height'
  suggested: StabilizerType
}

/** Set when the stabilizers are not used with the switches, null when they are. */
export function getStabilizerMismatch(
  cutoutType: CutoutType,
  stabilizerType: StabilizerType,
): StabilizerMismatch | null {
  const switches = SWITCH_STABILIZERS[cutoutType]
  if (!switches || stabilizerType === 'none') return null
  const family = STABILIZER_FAMILY[stabilizerType]
  if (switches.families.includes(family)) return null
  const sameMount = switches.keycapMounts.includes(FAMILY_MOUNT[family])
  return { reason: sameMount ? 'height' : 'keycaps', suggested: switches.suggested }
}
