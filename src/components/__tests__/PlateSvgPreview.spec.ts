import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import PlateSvgPreview from '../PlateSvgPreview.vue'

// a 100 × 50 mm plate with the padding of the preview
const plate = (width = 100) =>
  `<svg width="100%" height="100%" viewBox="-1 -1 ${width + 2} 52" xmlns="http://www.w3.org/2000/svg"><g id="svgGroup"><path d="M 0 0 L 9 9"/></g></svg>`

describe('PlateSvgPreview', () => {
  function mountPreview(expanded = false) {
    const wrapper = mount(PlateSvgPreview, { props: { svg: plate(), expanded } })
    const svg = wrapper.find('svg.plate-svg')
    return {
      wrapper,
      svg,
      viewBox: () => svg.attributes('viewBox')!.split(' ').map(Number),
      click: (id: string) => wrapper.find(`[data-testid="plate-2d-${id}"]`).trigger('click'),
    }
  }

  it('draws the plate and shows its size without the padding', () => {
    const { wrapper, svg } = mountPreview()
    expect(svg.find('#svgGroup path').exists()).toBe(true)
    expect(svg.findAll('svg')).toHaveLength(0)
    expect(wrapper.find('[data-testid="plate-2d-size"]').text()).toContain('100 × 50 mm')
  })

  it('follows a new plate until it is zoomed, and again after zoom to fit', async () => {
    const { wrapper, viewBox, click } = mountPreview()
    const fitted = viewBox()[2]!
    await wrapper.setProps({ svg: plate(200) })
    expect(viewBox()[2]).toBeGreaterThan(200)

    await wrapper.setProps({ svg: plate() })
    await click('zoom-in')
    expect(viewBox()[2]).toBeCloseTo(fitted / 1.5)
    await wrapper.setProps({ svg: plate(200) })
    expect(viewBox()[2]).toBeCloseTo(fitted / 1.5)

    await click('zoom-fit')
    expect(viewBox()[2]).toBeGreaterThan(200)
  })

  it('zooms out from a plate wider than the zoom limit of the PCB preview', async () => {
    const { wrapper, viewBox, click } = mountPreview()
    await wrapper.setProps({ svg: plate(600) })
    const before = viewBox()[2]!
    await click('zoom-out')
    expect(viewBox()[2]).toBeCloseTo(before * 1.5)
  })

  it('leaves the wheel to the page, except in fullscreen', async () => {
    const { wrapper, svg, viewBox } = mountPreview()
    const before = viewBox()
    const wheel = () => {
      const event = new WheelEvent('wheel', { deltaY: -100, cancelable: true })
      svg.element.dispatchEvent(event)
      return event.defaultPrevented
    }
    // jsdom has no layout, so it zooms around the centre
    ;(svg.element as SVGSVGElement).getScreenCTM = () => null
    expect(wheel()).toBe(false)
    expect(viewBox()).toEqual(before)

    await wrapper.setProps({ expanded: true })
    expect(wheel()).toBe(true)
    await wrapper.vm.$nextTick()
    expect(viewBox()[2]).toBeLessThan(before[2]!)
  })
})
