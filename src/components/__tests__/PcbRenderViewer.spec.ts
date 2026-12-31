import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PcbRenderViewer from '../PcbRenderViewer.vue'
import PcbBuildLog from '../PcbBuildLog.vue'
import { usePcbGeneratorStore } from '@/stores/pcbGenerator'

const baseProps = {
  frontSvg: 'blob:front',
  backSvg: 'blob:back',
  schematics: [{ name: 'schematic', sheet: '', label: 'Schematic', url: 'blob:schematic' }],
}

describe('PcbRenderViewer', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('does not show a Logs tab when hasLogs is false', () => {
    const wrapper = mount(PcbRenderViewer, { props: { ...baseProps, hasLogs: false } })
    const labels = wrapper.findAll('.tab-bar-item').map((t) => t.text())
    expect(labels).not.toContain('Logs')
  })

  it('orders multi-sheet schematic tabs as child sheets then Main, before the PCB tabs', () => {
    const wrapper = mount(PcbRenderViewer, {
      props: {
        ...baseProps,
        // Store hands schematics in child-first, root-last order.
        schematics: [
          {
            name: 'schematic-key-matrix',
            sheet: 'key-matrix',
            label: 'Key Matrix',
            url: 'blob:km',
          },
          { name: 'schematic-led-chain', sheet: 'led-chain', label: 'LED Chain', url: 'blob:led' },
          { name: 'schematic', sheet: '', label: 'Schematic', url: 'blob:schematic' },
        ],
        hasLogs: false,
      },
    })
    const labels = wrapper.findAll('.tab-bar-item').map((t) => t.text())
    // Root sheet is labelled "Main" and comes last among the schematic tabs.
    expect(labels).toEqual(['Key Matrix', 'LED Chain', 'Main', 'PCB Front', 'PCB Back'])
  })

  it('appends a Logs tab as the last tab when hasLogs is true', () => {
    const wrapper = mount(PcbRenderViewer, { props: { ...baseProps, hasLogs: true } })
    const labels = wrapper.findAll('.tab-bar-item').map((t) => t.text())
    expect(labels[labels.length - 1]).toBe('Logs')
  })

  it('renders the build-log terminal (not the SVG viewer) when the Logs tab is active', async () => {
    const store = usePcbGeneratorStore()
    store.buildLogs = [{ source: 'worker', line: 'Task completed successfully' }]

    const wrapper = mount(PcbRenderViewer, { props: { ...baseProps, hasLogs: true } })

    // SVG viewer shown by default
    expect(wrapper.find('[data-testid="pcb-render-canvas"]').exists()).toBe(true)
    expect(wrapper.findComponent(PcbBuildLog).exists()).toBe(false)

    // Click the Logs tab
    const logsTab = wrapper.findAll('.tab-bar-item').find((t) => t.text() === 'Logs')!
    await logsTab.trigger('click')

    expect(wrapper.find('[data-testid="pcb-render-canvas"]').exists()).toBe(false)
    const buildLog = wrapper.findComponent(PcbBuildLog)
    expect(buildLog.exists()).toBe(true)
    expect(buildLog.props('fill')).toBe(true)
    expect(buildLog.text()).toContain('Task completed successfully')
  })

  describe('zoom and pan', () => {
    function mountViewer() {
      const wrapper = mount(PcbRenderViewer, { props: { ...baseProps, hasLogs: false } })
      const canvas = wrapper.find('[data-testid="pcb-render-canvas"]')
      return {
        wrapper,
        canvas,
        transform: () => wrapper.find<HTMLElement>('.svg-wrapper').element.style.transform,
        click: (id: string) => wrapper.find(`[data-testid="pcb-render-${id}"]`).trigger('click'),
        zoom: () => wrapper.find('[data-testid="pcb-render-zoom"]').text(),
        tab: (label: string) =>
          wrapper
            .findAll('.tab-bar-item')
            .find((t) => t.text() === label)!
            .trigger('click'),
        async drag(x: number, y: number) {
          const at = { button: 1, pointerId: 1 }
          await canvas.trigger('pointerdown', { ...at, clientX: 0, clientY: 0 })
          await canvas.trigger('pointermove', { ...at, clientX: x, clientY: y })
          await canvas.trigger('pointerup', at)
        },
      }
    }

    it('pans with the middle button, and zooms around the centre', async () => {
      const { canvas, transform, click, zoom, drag } = mountViewer()
      await drag(30, 10)
      expect(transform()).toBe('translate(30px, 10px) scale(1)')
      await canvas.trigger('pointermove', { pointerId: 1, clientX: 90, clientY: 90 })
      expect(transform()).toBe('translate(30px, 10px) scale(1)')

      await click('zoom-in')
      expect(transform()).toBe('translate(45px, 15px) scale(1.5)')
      expect(zoom()).toContain('150%')

      await click('zoom-fit')
      expect(transform()).toBe('translate(0px, 0px) scale(1)')
    })

    it('leaves the left button and a single finger alone, and follows two fingers', async () => {
      const { canvas, transform } = mountViewer()
      const leftDrag = async (init = {}) => {
        const at = { button: 0, pointerId: 1, ...init }
        await canvas.trigger('pointerdown', { ...at, clientX: 0, clientY: 0 })
        await canvas.trigger('pointermove', { ...at, clientX: 10, clientY: 0 })
        await canvas.trigger('pointerup', at)
      }
      await leftDrag()
      expect(transform()).toBe('translate(0px, 0px) scale(1)')
      await leftDrag({ pointerType: 'touch', isPrimary: true })
      expect(transform()).toBe('translate(0px, 0px) scale(1)')

      const finger = (type: string, pointerId: number, clientX: number) =>
        canvas.trigger(type, { pointerType: 'touch', pointerId, clientX, clientY: 0 })
      await finger('pointerdown', 1, -10)
      await finger('pointerdown', 2, 10)
      // twice as far apart, about the middle that went 10 px to the right
      await finger('pointermove', 2, 30)
      expect(transform()).toBe('translate(10px, 0px) scale(2)')
    })

    it('leaves the wheel to the page, except with Ctrl', async () => {
      const { canvas, transform, drag, zoom } = mountViewer()
      await drag(5, 5)
      const before = transform()
      const wheel = new WheelEvent('wheel', { deltaY: -100, cancelable: true, bubbles: true })
      canvas.element.dispatchEvent(wheel)
      expect(wheel.defaultPrevented).toBe(false)
      expect(transform()).toBe(before)

      await canvas.trigger('wheel', { deltaY: -500, ctrlKey: true })
      expect(zoom()).toContain('272%')
    })

    it('shares the view between the sides of the PCB, but not with the schematic', async () => {
      const { click, zoom, tab } = mountViewer()
      await tab('PCB Front')
      await click('zoom-in')
      await tab('PCB Back')
      expect(zoom()).toContain('150%')
      await tab('Schematic')
      expect(zoom()).toContain('100%')
    })

    it('zooms with the wheel in fullscreen, and closes it with Esc', async () => {
      const { wrapper, click } = mountViewer()
      await click('fullscreen')
      const dialog = document.body.querySelector('[role="dialog"]')!
      expect(dialog.getAttribute('aria-label')).toBe('PCB Preview')
      const canvas = dialog.querySelector('[data-testid="pcb-render-canvas"]')!
      const wheel = new WheelEvent('wheel', { deltaY: -500, cancelable: true, bubbles: true })
      canvas.dispatchEvent(wheel)
      await wrapper.vm.$nextTick()
      expect(wheel.defaultPrevented).toBe(true)
      expect(dialog.querySelector('[data-testid="pcb-render-zoom"]')!.textContent).toContain('272%')

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
      await wrapper.vm.$nextTick()
      expect(document.body.querySelector('[role="dialog"]')).toBeNull()
      expect(document.body.classList.contains('modal-open')).toBe(false)
      wrapper.unmount()
    })
  })
})
