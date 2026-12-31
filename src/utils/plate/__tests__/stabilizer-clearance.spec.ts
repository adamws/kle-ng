import { describe, it, expect } from 'vitest'
import { getSuggestedCutDepth } from '../stabilizer-clearance'

describe('getSuggestedCutDepth', () => {
  it('leaves a 1.5 mm ledge when there is no room for the stabilizers', () => {
    expect(getSuggestedCutDepth('mx-basic', 5, 0)).toBe(3.5)
    expect(getSuggestedCutDepth('mx-spec', 3.3, 1)).toBe(1.8)
  })

  it('accepts any depth that clears them', () => {
    expect(getSuggestedCutDepth('mx-spec', 3.3, 1.5)).toBeNull()
    expect(getSuggestedCutDepth('mx-basic', 5, 4)).toBeNull()
  })

  it('knows that some cutouts leave more room than others', () => {
    expect(getSuggestedCutDepth('mx-basic', 2, 0)).toBeNull()
    expect(getSuggestedCutDepth('mx-tight', 2, 0)).toBe(0.5)
  })

  it.each(['gateron-lp', 'choc-v1-76'] as const)('leaves the 1.2 mm that %s clips to', (type) => {
    expect(getSuggestedCutDepth(type, 1.5, 0)).toBe(0.3)
    expect(getSuggestedCutDepth(type, 1.5, 0.3)).toBeNull()
    expect(getSuggestedCutDepth(type, 1.2, 0)).toBeNull()
  })

  it.each(['none', 'costar', 'alps-aek', 'choc-v2-a', 'choc-v2-b'] as const)(
    'says nothing on %s',
    (type) => {
      expect(getSuggestedCutDepth(type, 10, 0)).toBeNull()
    },
  )
})
