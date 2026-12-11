import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import Plate3DPreview from '../Plate3DPreview.vue'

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
      props: { stlData: 'solid x\nendsolid x', generating: false, visible: true },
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
      props: { stlData: 'solid x\nendsolid x', generating: false, visible: true },
    })
    await flushPromises()

    expect(wrapper.find('[data-testid="plate-3d-webgl-warning"]').exists()).toBe(true)
  })
})
