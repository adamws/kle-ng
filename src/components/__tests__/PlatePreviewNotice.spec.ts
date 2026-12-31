import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import PlatePreviewNotice from '../PlatePreviewNotice.vue'

describe('PlatePreviewNotice', () => {
  it('minimizes to its icon and expands on a click, keeping the focus', async () => {
    const wrapper = mount(PlatePreviewNotice, {
      props: { message: 'Too thick', action: 'Fix', actionTooltip: '', actionTestId: 'fix' },
      attrs: { 'data-testid': 'notice' },
      attachTo: document.body,
    })
    expect(wrapper.text()).toContain('Too thick')

    await wrapper.find('[data-notice-minimize]').trigger('click')
    await wrapper.vm.$nextTick()
    const icon = wrapper.find('button[data-testid="notice"]')
    expect(icon.find('svg').exists()).toBe(true)
    expect(icon.text()).toBe('')
    expect(icon.attributes('aria-label')).toContain('Too thick')
    expect(wrapper.find('[data-testid="fix"]').exists()).toBe(false)
    expect(document.activeElement).toBe(icon.element)

    // a change of the message doesn't open it
    await wrapper.setProps({ message: 'Much too thick' })
    expect(wrapper.find('[data-notice-expand]').exists()).toBe(true)

    await icon.trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('Much too thick')
    expect(wrapper.find('[data-testid="fix"]').exists()).toBe(true)
    expect(document.activeElement).toBe(wrapper.find('[data-notice-minimize]').element)
    wrapper.unmount()
  })
})
