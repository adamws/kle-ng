import { describe, it, expect, beforeEach, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PlateSpacingWarning from '../PlateSpacingWarning.vue'
import { usePlateGeneratorStore } from '@/stores/plateGenerator'
import { useKeyboardStore } from '@/stores/keyboard'

const { postMessage } = vi.hoisted(() => ({ postMessage: vi.fn() }))
vi.mock('@/utils/plate/plate-worker?worker', () => ({
  default: class {
    postMessage = postMessage
  },
}))

describe('PlateSpacingWarning', () => {
  beforeEach(() => {
    localStorage.clear()
    postMessage.mockClear()
    setActivePinia(createPinia())
  })

  const WARNING = '[data-testid="plate-spacing-warning"]'
  const APPLY = '[data-testid="plate-spacing-apply-btn"]'

  it('shows only while the spacing does not suit the cutout', async () => {
    const plate = usePlateGeneratorStore()
    const wrapper = mount(PlateSpacingWarning)
    expect(wrapper.find(WARNING).exists()).toBe(false)

    plate.settings.cutoutType = 'kailh-choc-cpg1350'
    await wrapper.vm.$nextTick()
    expect(wrapper.find(WARNING).text()).toContain('19.05 × 19.05 mm')
    expect(wrapper.find(APPLY).text()).toBe('Use 18 × 17 mm')

    // editing the metadata has the same effect as the button
    Object.assign(useKeyboardStore().metadata, { spacing_x: 18, spacing_y: 17 })
    await wrapper.vm.$nextTick()
    expect(wrapper.find(WARNING).exists()).toBe(false)
  })

  it('applies the suggestion as one undo step', async () => {
    const plate = usePlateGeneratorStore()
    const keyboard = useKeyboardStore()
    await flushPromises() // the store saves the first history entry on startup
    plate.settings.cutoutType = 'kailh-choc-cpg1350'
    const wrapper = mount(PlateSpacingWarning)

    await wrapper.find(APPLY).trigger('click')
    expect(keyboard.metadata).toMatchObject({ spacing_x: 18, spacing_y: 17 })
    expect(wrapper.find(WARNING).exists()).toBe(false)
    expect(postMessage).not.toHaveBeenCalled() // no plate shown yet

    keyboard.undo()
    await wrapper.vm.$nextTick()
    expect(plate.keySpacing).toEqual({ x: 19.05, y: 19.05 })
    expect(wrapper.find(WARNING).exists()).toBe(true)
  })

  it('stores the default spacing as unset, and updates a plate already shown', async () => {
    const plate = usePlateGeneratorStore()
    const keyboard = useKeyboardStore()
    Object.assign(keyboard.metadata, { spacing_x: 18, spacing_y: 17 })
    plate.generationState = {
      status: 'success',
      error: null,
      result: { svgPreview: '', svgDownload: '', dxfContent: '' },
    }
    const wrapper = mount(PlateSpacingWarning)

    await wrapper.find(APPLY).trigger('click')
    expect(keyboard.metadata.spacing_x).toBeUndefined()
    expect(keyboard.metadata.spacing_y).toBeUndefined()
    expect(postMessage).toHaveBeenCalledOnce()
    expect(postMessage.mock.calls[0]![0].options).toMatchObject({
      spacingX: 19.05,
      spacingY: 19.05,
    })
  })
})
