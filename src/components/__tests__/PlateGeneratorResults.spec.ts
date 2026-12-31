import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PlateGeneratorResults from '../PlateGeneratorResults.vue'
import { usePlateGeneratorStore } from '@/stores/plateGenerator'

vi.mock('@/utils/three-loader', () => ({ getThree: vi.fn().mockResolvedValue({}) }))
vi.mock('@/utils/codemirror-loader', () => ({
  getCodeMirror: vi.fn().mockRejectedValue(new Error('not needed here')),
}))

describe('PlateGeneratorResults', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  function mountResults(jscadScript?: string) {
    const store = usePlateGeneratorStore()
    store.generationState = {
      status: 'success',
      result: {
        svgPreview: '<svg viewBox="0 0 12 12"></svg>',
        svgDownload: '',
        dxfContent: '',
        jscadScript,
        stlData: 'solid x',
      },
    } as typeof store.generationState
    return { store, wrapper: mount(PlateGeneratorResults, { attachTo: document.body }) }
  }

  const byId = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!

  it('moves the same canvas to a full page modal and back', async () => {
    const { wrapper } = mountResults()
    byId('plate-results-tab-3d').click()
    await flushPromises()
    const preview = () => byId('plate-preview')
    const canvas = document.querySelector('canvas')

    byId('plate-3d-fullscreen').click()
    await flushPromises()
    expect(preview().parentElement).toBe(document.body)
    expect(preview().getAttribute('role')).toBe('dialog')
    expect(preview().querySelector('canvas')).toBe(canvas)
    expect(byId('plate-3d-fullscreen').getAttribute('aria-label')).toBe('Exit fullscreen (Esc)')
    // the tabs and the warnings come along
    expect(preview().contains(byId('plate-results-tab-2d'))).toBe(true)
    expect(preview().querySelector('.canvas-notices')).not.toBeNull()

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()
    expect(preview().parentElement).not.toBe(document.body)
    expect(preview().getAttribute('role')).toBeNull()
    expect(document.body.classList.contains('modal-open')).toBe(false)

    byId('plate-3d-fullscreen').click()
    await flushPromises()
    wrapper.unmount()
    expect(document.querySelector('canvas')).toBeNull()
    expect(document.body.classList.contains('modal-open')).toBe(false)
  })

  it('says why the plate could not be generated in fullscreen, where nothing else does', async () => {
    const { store, wrapper } = mountResults()
    const fail = () => {
      store.generationState = { status: 'error', error: 'Out of memory', result: null }
      return flushPromises()
    }
    byId('plate-2d-fullscreen').click()
    await flushPromises()
    await fail()
    expect(byId('plate-fullscreen-error').textContent).toContain('Out of memory')

    // in the page the message is under the Generate button
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()
    expect(byId('plate-fullscreen-error')).toBeNull()
    wrapper.unmount()
  })

  it('goes back to 2D when the script it shows is gone', async () => {
    const { store, wrapper } = mountResults('const a = 1\n')
    byId('plate-results-tab-jscad').click()
    await flushPromises()
    expect(byId('plate-results-tab-jscad').getAttribute('aria-selected')).toBe('true')

    store.generationState.result!.jscadScript = undefined
    await flushPromises()
    expect(byId('plate-results-tab-jscad')).toBeNull()
    expect(byId('plate-results-tab-2d').getAttribute('aria-selected')).toBe('true')
    wrapper.unmount()
  })
})
