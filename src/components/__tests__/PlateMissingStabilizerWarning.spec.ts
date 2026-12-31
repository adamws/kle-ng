import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PlateMissingStabilizerWarning from '../PlateMissingStabilizerWarning.vue'
import { usePlateGeneratorStore } from '@/stores/plateGenerator'

function mountWarning(unstabilizedKeySizes?: number[]) {
  const store = usePlateGeneratorStore()
  store.generationState = {
    status: 'success',
    error: null,
    result: {
      svgPreview: '',
      svgDownload: '',
      dxfContent: '',
      components: {
        cutoutType: 'kailh-choc-cpg1350',
        stabilizerType: 'choc-v1-100',
        thickness: 1.5,
        switches: [],
        stabilizers: [],
        unstabilizedKeySizes,
      },
    },
  }
  return mount(PlateMissingStabilizerWarning)
}

describe('PlateMissingStabilizerWarning', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('lists the sizes left out, without a button to fix it', () => {
    const wrapper = mountWarning([3, 7])
    expect(wrapper.text()).toContain('Keys of 3U, 7U get no stabilizer cutout')
    expect(wrapper.text()).toContain('Kailh Choc V1')
    expect(wrapper.find('.notice-action').exists()).toBe(false)
  })

  it('says nothing when every long key has a cutout', () => {
    expect(mountWarning([]).find('[role="alert"]').exists()).toBe(false)
    expect(mountWarning().find('[role="alert"]').exists()).toBe(false)
  })
})
