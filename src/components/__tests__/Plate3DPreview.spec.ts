import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import Plate3DPreview from '../Plate3DPreview.vue'
import type { PlateComponents } from '@/types/plate'

const { getThreeMock } = vi.hoisted(() => ({ getThreeMock: vi.fn() }))

vi.mock('@/utils/three-loader', () => ({ getThree: getThreeMock }))

describe('Plate3DPreview', () => {
  beforeEach(() => {
    // jsdom reports zero size, so give the container a real one
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(400)
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(300)
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
    getThreeMock.mockReset()
  })

  it('shows a warning instead of an empty preview when WebGL renderer creation throws', async () => {
    getThreeMock.mockResolvedValue({
      THREE: {
        WebGLRenderer: vi.fn(() => {
          throw new Error('Error creating WebGL context.')
        }),
      },
      STLLoader: vi.fn(),
      OrbitControls: vi.fn(),
    })

    const wrapper = mount(Plate3DPreview, {
      props: { stlData: 'solid x\nendsolid x', visible: true, expanded: false },
    })
    await flushPromises()

    const warning = wrapper.find('[data-testid="plate-3d-webgl-warning"]')
    expect(warning.exists()).toBe(true)
    expect(warning.text()).toContain('WebGL 2')
  })

  it('shows a warning when the renderer has no context', async () => {
    getThreeMock.mockResolvedValue({
      THREE: {
        WebGLRenderer: vi.fn(() => ({ getContext: () => null, dispose: vi.fn() })),
      },
      STLLoader: vi.fn(),
      OrbitControls: vi.fn(),
    })

    const wrapper = mount(Plate3DPreview, {
      props: { stlData: 'solid x\nendsolid x', visible: true, expanded: false },
    })
    await flushPromises()

    expect(wrapper.find('[data-testid="plate-3d-webgl-warning"]').exists()).toBe(true)
  })

  describe('switch and stabilizer models', () => {
    const plate = (cutoutType: PlateComponents['cutoutType']): PlateComponents => ({
      cutoutType,
      stabilizerType: 'none',
      thickness: 1.5,
      switches: [{ x: 0, y: 0, rotation: 0 }],
      stabilizers: [],
    })

    async function mountPreview(components: PlateComponents) {
      getThreeMock.mockResolvedValue({ THREE: {}, STLLoader: vi.fn(), OrbitControls: vi.fn() })
      // hidden, so no scene is set up: only the controls are of interest
      const wrapper = mount(Plate3DPreview, {
        props: { stlData: 'solid x', components, visible: false, expanded: false },
      })
      await flushPromises()
      return {
        wrapper,
        toggle: () =>
          wrapper.find<HTMLButtonElement>('[data-testid="plate-3d-models-toggle"]').element,
        explanation: () => wrapper.find('#plate-3d-models-explanation').text(),
      }
    }

    it('starts off and enabled when there is a model', async () => {
      const { toggle, explanation } = await mountPreview(plate('cherry-mx-basic'))
      expect(toggle().getAttribute('aria-pressed')).toBe('false')
      expect(toggle().disabled).toBe(false)
      expect(explanation()).toBe('Show 3D models of the switches in the plate')
    })

    it('is disabled with a reason without a model, and remembers the choice', async () => {
      const { wrapper, toggle, explanation } = await mountPreview(plate('cherry-mx-basic'))
      await wrapper.find('[data-testid="plate-3d-models-toggle"]').trigger('click')

      await wrapper.setProps({ components: plate('omron-b3g') })
      expect(toggle().disabled).toBe(true)
      expect(toggle().getAttribute('aria-pressed')).toBe('false')
      expect(explanation()).toBe('No 3D model available for Omron B3G/B3G-S switches')

      await wrapper.setProps({ components: plate('kailh-choc-cpg1350') })
      expect(toggle().disabled).toBe(false)
      expect(toggle().getAttribute('aria-pressed')).toBe('true')
    })
  })
})
