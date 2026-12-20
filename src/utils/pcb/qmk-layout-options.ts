/**
 * QMK layout membership → VIA layout options, for PCB generation.
 *
 * A keyboard imported from a multi-layout QMK info.json keeps every layout's
 * keys at their real QMK coordinates and tags the layout-specific ones with
 * their layout indices in `labels[9]` ("0", "1;2", ...); see `convertQmkToKle`.
 * kle-ng accepts keys that share a matrix position when their tags are
 * disjoint (`validateMatrixDuplicates`), but kbplacer only knows the VIA
 * `option,choice` label in `labels[8]`. It sees two default-layout keys at one
 * matrix position and fails with "Duplicate matrix position for default layout
 * keys not allowed".
 *
 * `applyQmkLayoutOptions` rewrites the layout sent to the backend so kbplacer
 * reads it the way its own QMK parser would: every variant at the position it
 * was drawn. For each matrix position shared by several QMK-tagged keys:
 *
 * - the key in the lowest QMK layout (normally layout 0) stays in the default
 *   layout, with an empty `labels[8]`;
 * - every other key becomes choice 1 of a new option group, one group per
 *   distinct membership tag. A group with no choice 0 anchors on itself in
 *   kbplacer's `collapse()`, so its keys are not moved onto the default key.
 */

/** Matrix position label (`"row,col"`). */
const MATRIX_LABEL_INDEX = 0
/** VIA layout option label (`"option,choice"`), read by kbplacer. */
const LAYOUT_OPTION_LABEL_INDEX = 8
/** QMK layout membership label written by the QMK import. */
const QMK_MEMBERSHIP_LABEL_INDEX = 9

const MATRIX_PATTERN = /^(\d+)\s*,\s*(\d+)$/
const OPTION_CHOICE_PATTERN = /^(\d+),(\d+)$/
const MEMBERSHIP_PATTERN = /^\d+(;\d+)*$/

/** Minimal shape of a key in the kle-internal export format. */
interface KleInternalKey {
  labels?: (string | null)[]
  ghost?: boolean
  decal?: boolean
  [key: string]: unknown
}

/** Minimal shape of the kle-internal export ({ meta, keys: [...] }). */
interface KleInternalLayout {
  keys?: KleInternalKey[]
  [key: string]: unknown
}

function label(key: KleInternalKey, index: number): string {
  const value = key.labels?.[index]
  return typeof value === 'string' ? value.trim() : ''
}

function matrixPosition(key: KleInternalKey): string | null {
  const match = label(key, MATRIX_LABEL_INDEX).match(MATRIX_PATTERN)
  return match ? `${Number(match[1])},${Number(match[2])}` : null
}

function membership(key: KleInternalKey): number[] | null {
  const tag = label(key, QMK_MEMBERSHIP_LABEL_INDEX)
  if (!MEMBERSHIP_PATTERN.test(tag)) return null
  return tag.split(';').map(Number)
}

function optionNumber(key: KleInternalKey): number | null {
  const match = label(key, LAYOUT_OPTION_LABEL_INDEX).match(OPTION_CHOICE_PATTERN)
  return match ? Number(match[1]) : null
}

/** True when every key is tagged and no QMK layout index appears twice. */
function haveDisjointMemberships(memberships: (number[] | null)[]): memberships is number[][] {
  const seen = new Set<number>()
  for (const indices of memberships) {
    if (!indices) return false
    for (const index of indices) {
      if (seen.has(index)) return false
      seen.add(index)
    }
  }
  return true
}

function withLayoutOption(key: KleInternalKey, value: string): KleInternalKey {
  const labels = [...(key.labels ?? [])]
  while (labels.length <= LAYOUT_OPTION_LABEL_INDEX) labels.push('')
  labels[LAYOUT_OPTION_LABEL_INDEX] = value
  return { ...key, labels }
}

/**
 * Return a copy of a kle-internal layout whose QMK-tagged keys sharing a
 * matrix position carry VIA `option,choice` labels kbplacer understands,
 * leaving the input untouched.
 *
 * Positions are left as they are when their keys all have a valid
 * `option,choice` label already, or when any key lacks a QMK tag or two keys
 * share a QMK layout (the editor reports those as invalid duplicates). When
 * nothing needs converting the input is returned unchanged.
 */
export function applyQmkLayoutOptions<T>(layout: T): T {
  const typed = layout as KleInternalLayout | null
  if (!typed || !Array.isArray(typed.keys)) return layout
  const keys = typed.keys
  if (!keys.some((key) => membership(key) !== null)) return layout

  // Matrix position -> indices into `keys`. Ghost keys are dropped by kbplacer
  // and decals are not switches, neither takes part in the duplicate check.
  const positions = new Map<string, number[]>()
  keys.forEach((key, index) => {
    if (key.ghost || key.decal) return
    const position = matrixPosition(key)
    if (position === null) return
    const group = positions.get(position)
    if (group) group.push(index)
    else positions.set(position, [index])
  })

  // Key index -> new labels[8] value.
  const replacements = new Map<number, string>()
  // Membership tag -> option number, so all keys of one QMK variant share a group.
  const optionByTag = new Map<string, number>()
  let nextOption = Math.max(-1, ...keys.map((key) => optionNumber(key) ?? -1)) + 1

  for (const group of positions.values()) {
    if (group.length < 2) continue
    if (group.every((index) => optionNumber(keys[index]!) !== null)) continue
    const memberships = group.map((index) => membership(keys[index]!))
    if (!haveDisjointMemberships(memberships)) continue

    // The default key is the one in the lowest QMK layout; disjoint
    // memberships make it unique.
    const lowest = memberships.map((indices) => Math.min(...indices))
    const defaultPosition = lowest.indexOf(Math.min(...lowest))

    group.forEach((keyIndex, position) => {
      if (position === defaultPosition) {
        replacements.set(keyIndex, '')
        return
      }
      const tag = memberships[position]!.join(';')
      let option = optionByTag.get(tag)
      if (option === undefined) {
        option = nextOption++
        optionByTag.set(tag, option)
      }
      replacements.set(keyIndex, `${option},1`)
    })
  }

  if (replacements.size === 0) return layout

  return {
    ...typed,
    keys: keys.map((key, index) => {
      const value = replacements.get(index)
      return value === undefined ? key : withLayoutOption(key, value)
    }),
  } as T
}
