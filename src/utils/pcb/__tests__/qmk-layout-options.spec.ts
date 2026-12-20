/**
 * Tests for converting QMK layout membership (labels[9]) into the VIA
 * option,choice labels (labels[8]) kbplacer reads during PCB generation.
 */

import { describe, it, expect } from 'vitest'
import { applyQmkLayoutOptions } from '../qmk-layout-options'

interface TestKey {
  labels: (string | null)[]
  x: number
  y: number
  width: number
  ghost?: boolean
  decal?: boolean
}

// kle-internal keys drop trailing empty labels, so a key without a QMK tag
// has a one-element labels array.
function key(
  matrix: string,
  x: number,
  options: { tag?: string; option?: string; width?: number } = {},
): TestKey {
  const labels: (string | null)[] = [matrix]
  if (options.option !== undefined || options.tag !== undefined) {
    while (labels.length < 10) labels.push('')
    labels[8] = options.option ?? ''
    labels[9] = options.tag ?? ''
  }
  return { labels, x, y: 0, width: options.width ?? 1 }
}

function optionLabels(layout: { keys: TestKey[] }): string[] {
  return layout.keys.map((k) => k.labels[8] ?? '')
}

describe('applyQmkLayoutOptions', () => {
  it('keeps the lowest QMK layout as default and makes the other variant an option without choice 0', () => {
    // Ortho48: the 1U key at 3,5 is in layout 0, the 2U key at 3,5 in layout 1.
    const layout = {
      meta: {},
      keys: [key('3,4', 4), key('3,5', 5, { tag: '0' }), key('3,5', 5, { tag: '1', width: 2 })],
    }

    const result = applyQmkLayoutOptions(layout)

    expect(optionLabels(result)).toEqual(['', '', '0,1'])
    // Membership tags and everything else stay as they were.
    expect(result.keys[2]!.labels[9]).toBe('1')
    expect(result.keys[2]!.x).toBe(5)
    expect(result.keys[2]!.width).toBe(2)
    expect(result.keys[0]).toBe(layout.keys[0])
  })

  it('picks the default key by lowest layout index, not by key order', () => {
    const layout = {
      meta: {},
      keys: [key('5,7', 6.5, { tag: '1', width: 2 }), key('5,7', 7.5, { tag: '0;2' })],
    }

    expect(optionLabels(applyQmkLayoutOptions(layout))).toEqual(['0,1', ''])
  })

  it('puts all keys of one QMK variant in the same option group', () => {
    const layout = {
      meta: {},
      keys: [
        key('6,0', 8.25, { tag: '0' }),
        key('6,0', 9, { tag: '1' }),
        key('6,1', 9.25, { tag: '0' }),
        key('6,1', 10, { tag: '1' }),
        key('7,0', 3, { tag: '0' }),
        key('7,0', 3, { tag: '2', width: 2 }),
      ],
    }

    expect(optionLabels(applyQmkLayoutOptions(layout))).toEqual(['', '0,1', '', '0,1', '', '1,1'])
  })

  it('gives every alternative only choice 1, so kbplacer does not move it onto the default key', () => {
    const layout = {
      meta: {},
      keys: [key('0,0', 0, { tag: '0' }), key('0,0', 0, { tag: '1' }), key('0,0', 0, { tag: '2' })],
    }

    const result = applyQmkLayoutOptions(layout)

    expect(optionLabels(result)).toEqual(['', '0,1', '1,1'])
  })

  it('numbers new option groups after the existing VIA options', () => {
    const layout = {
      meta: {},
      keys: [
        key('1,0', 0, { option: '0,0' }),
        key('1,0', 5, { option: '0,1' }),
        key('2,0', 0, { option: '3,0' }),
        key('3,5', 5, { tag: '0' }),
        key('3,5', 5, { tag: '1', width: 2 }),
      ],
    }

    expect(optionLabels(applyQmkLayoutOptions(layout))).toEqual(['0,0', '0,1', '3,0', '', '4,1'])
  })

  it('leaves positions whose keys all have VIA options already', () => {
    const layout = {
      meta: {},
      keys: [
        key('0,0', 0, { option: '0,0', tag: '0' }),
        key('0,0', 5, { option: '0,1', tag: '1' }),
      ],
    }

    expect(applyQmkLayoutOptions(layout)).toBe(layout)
  })

  it('replaces a VIA option on a key of a group it converts', () => {
    const layout = {
      meta: {},
      keys: [key('0,0', 0, { option: '0,0', tag: '0' }), key('0,0', 0, { tag: '1', width: 2 })],
    }

    expect(optionLabels(applyQmkLayoutOptions(layout))).toEqual(['', '1,1'])
  })

  it('leaves positions with overlapping memberships or untagged keys alone', () => {
    const overlapping = {
      meta: {},
      keys: [key('0,0', 0, { tag: '0;1' }), key('0,0', 0, { tag: '1', width: 2 })],
    }
    const untagged = {
      meta: {},
      keys: [key('0,0', 0), key('0,0', 0, { tag: '1', width: 2 })],
    }

    expect(applyQmkLayoutOptions(overlapping)).toBe(overlapping)
    expect(applyQmkLayoutOptions(untagged)).toBe(untagged)
  })

  it('ignores ghost and decal keys when looking for shared positions', () => {
    const ghost = { ...key('0,0', 0, { tag: '1' }), ghost: true }
    const decal = { ...key('0,0', 0, { tag: '2' }), decal: true }
    const layout = { meta: {}, keys: [key('0,0', 0, { tag: '0' }), ghost, decal] }

    expect(applyQmkLayoutOptions(layout)).toBe(layout)
  })

  it('does not touch tagged keys whose matrix position is unique', () => {
    const layout = {
      meta: {},
      keys: [key('0,0', 0, { tag: '0' }), key('0,1', 1, { tag: '1' })],
    }

    expect(applyQmkLayoutOptions(layout)).toBe(layout)
  })

  it('treats matrix labels with spaces as the same position', () => {
    const layout = {
      meta: {},
      keys: [key('3,5', 5, { tag: '0' }), key(' 3, 5 ', 5, { tag: '1', width: 2 })],
    }

    expect(optionLabels(applyQmkLayoutOptions(layout))).toEqual(['', '0,1'])
  })

  it('returns the input unchanged without QMK tags or keys', () => {
    const plain = { meta: {}, keys: [key('0,0', 0), key('0,1', 1)] }

    expect(applyQmkLayoutOptions(plain)).toBe(plain)
    expect(applyQmkLayoutOptions(null)).toBe(null)
    expect(applyQmkLayoutOptions(undefined)).toBe(undefined)
    const noKeys = { meta: {} }
    expect(applyQmkLayoutOptions(noKeys)).toBe(noKeys)
  })

  it('does not mutate the input layout', () => {
    const layout = {
      meta: {},
      keys: [key('3,5', 5, { tag: '0' }), key('3,5', 5, { tag: '1', width: 2 })],
    }
    const snapshot = JSON.parse(JSON.stringify(layout))

    applyQmkLayoutOptions(layout)

    expect(layout).toEqual(snapshot)
  })
})
