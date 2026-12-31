import { describe, it, expect } from 'vitest'
import { getSuggestedSpacing } from '../switch-spacing'

const MX = { x: 19.05, y: 19.05 }
const CHOC = { x: 18, y: 17 }

describe('getSuggestedSpacing', () => {
  it.each([
    'cherry-mx-basic',
    'cherry-mx-openable',
    'cherry-mx-alps-hybrid',
    'alps-skcm',
    'alps-skcp',
    'gateron-low-profile',
    'omron-b3g',
  ] as const)('suggests 19.05 mm for %s on Choc spacing only', (type) => {
    expect(getSuggestedSpacing(type, MX)).toBeNull()
    expect(getSuggestedSpacing(type, CHOC)).toEqual(MX)
  })

  it.each(['kailh-choc-cpg1350', 'kailh-choc-cpg1350-tight', 'kailh-choc-cpg1232'] as const)(
    'suggests 18 × 17 mm for %s on MX spacing only',
    (type) => {
      expect(getSuggestedSpacing(type, CHOC)).toBeNull()
      expect(getSuggestedSpacing(type, MX)).toEqual(CHOC)
    },
  )

  it('accepts every spacing in real use', () => {
    expect(getSuggestedSpacing('kailh-choc-cpg1353', MX)).toBeNull()
    expect(getSuggestedSpacing('kailh-choc-cpg1353', CHOC)).toBeNull()
    expect(getSuggestedSpacing('kailh-choc-cpg1353', { x: 16, y: 16 })).toEqual(MX)
    expect(getSuggestedSpacing('alps-skcm', { x: 18, y: 18 })).toBeNull()
  })

  it('checks both axes', () => {
    expect(getSuggestedSpacing('cherry-mx-basic', { x: 19.05, y: 17 })).toEqual(MX)
    expect(getSuggestedSpacing('kailh-choc-cpg1350', { x: 17, y: 18 })).toEqual(CHOC)
  })

  it('lets the metric 19 mm grid pass', () => {
    expect(getSuggestedSpacing('cherry-mx-basic', { x: 19, y: 19 })).toBeNull()
  })

  it('never suggests a spacing for a custom rectangle', () => {
    expect(getSuggestedSpacing('custom-rectangle', { x: 5, y: 40 })).toBeNull()
  })
})
