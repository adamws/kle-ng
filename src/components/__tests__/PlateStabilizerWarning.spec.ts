import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PlateStabilizerWarning from '../PlateStabilizerWarning.vue'
import { usePlateGeneratorStore } from '@/stores/plateGenerator'
import type { CutoutType, StabilizerType } from '@/types/plate'

vi.mock('@/utils/plate/plate-worker?worker', () => ({
  default: class {
    postMessage = vi.fn()
  },
}))

const WARNING = '[data-testid="plate-stabilizer-warning"]'
const APPLY = '[data-testid="plate-stabilizer-apply-btn"]'

function setup(
  cutoutType: CutoutType,
  stabilizerType: StabilizerType,
  stabilizers = [{ x: 0, y: 0, rotation: 0, keySize: 2 }],
) {
  const plate = usePlateGeneratorStore()
  Object.assign(plate.settings, { cutoutType, stabilizerType })
  const components = { cutoutType, stabilizerType, thickness: 1.5, switches: [], stabilizers }
  plate.generationState = {
    status: 'success',
    error: null,
    result: { svgPreview: '', svgDownload: '', dxfContent: '', components },
  }
  return { plate, wrapper: mount(PlateStabilizerWarning) }
}

describe('PlateStabilizerWarning', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('names the parts and why they do not go together', () => {
    const text = setup('kailh-choc-cpg1350', 'mx-basic').wrapper.find(WARNING).text()
    expect(text).toContain('Cherry MX Basic stabilizers are unusual with Kailh Choc CPG1350')
    expect(text).toContain('no common keycap')
    // these share the keycap mount
    const other = setup('gateron-low-profile', 'mx-basic').wrapper
    expect(other.find(WARNING).text()).toContain('different height')
  })

  it('selects suitable stabilizers, with a corner radius they allow', async () => {
    const { plate, wrapper } = setup('gateron-low-profile', 'mx-basic')
    plate.settings.stabilizerFilletRadius = 3
    expect(wrapper.find(APPLY).text()).toBe('Use Gateron Low Profile')
    await wrapper.find(APPLY).trigger('click')
    expect(plate.settings.stabilizerType).toBe('gateron-lp')
    expect(plate.settings.stabilizerFilletRadius).toBe(0.58)
    expect(wrapper.find(WARNING).exists()).toBe(false)
  })

  it('says nothing on a plate without stabilizers', () => {
    const { wrapper } = setup('kailh-choc-cpg1350', 'mx-basic', [])
    expect(wrapper.find(WARNING).exists()).toBe(false)
  })
})
