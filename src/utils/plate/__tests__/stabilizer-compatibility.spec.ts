import { describe, it, expect } from 'vitest'
import { getStabilizerMismatch } from '../stabilizer-compatibility'
import {
  CUTOUT_TYPE_VALUES,
  STABILIZER_TYPE_VALUES,
  type CutoutType,
  type StabilizerType,
} from '@/types/plate'

// The table of docs/plate-generator.md: . fits, k keycaps differ, h heights differ
const COLUMNS: StabilizerType[] = [
  'mx-basic',
  'costar',
  'alps-aek',
  'choc-v1-100',
  'choc-v2-b',
  'gateron-lp',
]
const ROWS: Record<CutoutType, string> = {
  'cherry-mx-basic': '..kkhh',
  'cherry-mx-openable': '..kkhh',
  'cherry-mx-alps-hybrid': '...khh',
  'alps-skcm': '...kkk',
  'alps-skcp': '...kkk',
  'omron-b3g': '...kkk',
  'kailh-choc-cpg1350': 'kkk.kk',
  'kailh-choc-cpg1350-tight': 'kkk.kk',
  'kailh-choc-cpg1232': 'kkk.kk',
  'kailh-choc-cpg1353': 'hhkk..',
  'gateron-low-profile': 'hhkk..',
  'custom-rectangle': '......',
}
const REASONS = { '.': undefined, k: 'keycaps', h: 'height' }

describe('getStabilizerMismatch', () => {
  it.each(Object.entries(ROWS) as [CutoutType, string][])('knows what fits %s', (cutout, row) => {
    const found = COLUMNS.map((type) => getStabilizerMismatch(cutout, type)?.reason)
    expect(found).toEqual([...row].map((mark) => REASONS[mark as keyof typeof REASONS]))
  })

  it.each(CUTOUT_TYPE_VALUES)('only suggests stabilizers that fit %s', (cutout) => {
    const suggested = STABILIZER_TYPE_VALUES.flatMap(
      (type) => getStabilizerMismatch(cutout, type)?.suggested ?? [],
    )
    expect(suggested.filter((type) => getStabilizerMismatch(cutout, type))).toEqual([])
    expect(getStabilizerMismatch(cutout, 'none')).toBeNull()
  })
})
