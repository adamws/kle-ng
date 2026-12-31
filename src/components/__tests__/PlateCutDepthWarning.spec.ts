import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PlateCutDepthWarning from '../PlateCutDepthWarning.vue'
import { usePlateGeneratorStore } from '@/stores/plateGenerator'
import type { PlateComponents } from '@/types/plate'

vi.mock('@/utils/plate/plate-worker?worker', () => ({
  default: class {
    postMessage = vi.fn()
  },
}))

const WARNING = '[data-testid="plate-cut-depth-warning"]'
const APPLY = '[data-testid="plate-cut-depth-apply-btn"]'

function setup(thickness: number, stabilizers = [{ x: 0, y: 0, rotation: 0, keySize: 2 }]) {
  const plate = usePlateGeneratorStore()
  plate.settings.thickness = thickness
  const components: PlateComponents = {
    cutoutType: 'cherry-mx-basic',
    stabilizerType: 'mx-basic',
    thickness,
    switches: [],
    stabilizers,
  }
  plate.generationState = {
    status: 'success',
    error: null,
    result: { svgPreview: '', svgDownload: '', dxfContent: '', components },
  }
  return { plate, wrapper: mount(PlateCutDepthWarning) }
}

describe('PlateCutDepthWarning', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('offers the cut depth a thick plate needs', async () => {
    const { plate, wrapper } = setup(5)
    expect(wrapper.find(WARNING).text()).toContain('do not fit a 5 mm plate')
    expect(wrapper.find(APPLY).text()).toBe('Set Cut Depth to 3.5 mm')

    plate.settings.backsideDepth = 1
    await wrapper.vm.$nextTick()
    expect(wrapper.find(WARNING).text()).toContain('too shallow for a 5 mm plate')

    await wrapper.find(APPLY).trigger('click')
    expect(plate.settings.backsideDepth).toBe(3.5)
    expect(wrapper.find(WARNING).exists()).toBe(false)
  })

  it('stays away from a thin plate, and one without stabilizers or outline', async () => {
    expect(setup(1.5).wrapper.find(WARNING).exists()).toBe(false)
    expect(setup(5, []).wrapper.find(WARNING).exists()).toBe(false)

    const { plate, wrapper } = setup(5)
    plate.settings.outline.outlineType = 'none'
    await wrapper.vm.$nextTick()
    expect(wrapper.find(WARNING).exists()).toBe(false)
  })
})
