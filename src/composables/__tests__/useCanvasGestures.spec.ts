import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref } from 'vue'
import { moveBetween, useCanvasGestures, type ViewMove } from '../useCanvasGestures'
import { navigationHint, takesText } from '../useCanvasInput'

let wrapper: VueWrapper
let gestures: ReturnType<typeof useCanvasGestures>
let moves: ViewMove[]
let hovered: boolean
const expanded = ref(false)

const canvas = () => wrapper.find('div')

function pointer(type: string, init: PointerEventInit & { clientX?: number; clientY?: number }) {
  const event = new PointerEvent(type, { bubbles: true, cancelable: true, ...init })
  canvas().element.dispatchEvent(event)
}
const finger = (type: string, pointerId: number, clientX: number, clientY = 0) =>
  pointer(type, { pointerType: 'touch', pointerId, isPrimary: pointerId === 1, clientX, clientY })

function key(type: 'keydown' | 'keyup', target: EventTarget = document.body) {
  const event = new KeyboardEvent(type, { code: 'Space', bubbles: true, cancelable: true })
  target.dispatchEvent(event)
  return event
}

beforeEach(() => {
  moves = []
  hovered = true
  expanded.value = false
  wrapper = mount(
    defineComponent(() => {
      const el = ref<HTMLElement>()
      gestures = useCanvasGestures(
        el,
        () => expanded.value,
        (move) => moves.push(move),
      )
      return () =>
        h('div', {
          ref: el,
          onPointerdown: (e: PointerEvent) => gestures.onPointerDown(e),
          onPointermove: gestures.onPointerMove,
          onPointerup: gestures.onPointerUp,
          onPointercancel: gestures.onPointerUp,
        })
    }),
    { attachTo: document.body },
  )
  vi.spyOn(canvas().element, 'matches').mockImplementation(() => hovered)
})

afterEach(() => {
  wrapper.unmount()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('moveBetween', () => {
  it('follows one pointer without zooming', () => {
    expect(moveBetween([{ x: 1, y: 2 }], [{ x: 4, y: 6 }])).toEqual({
      from: { x: 1, y: 2 },
      to: { x: 4, y: 6 },
      scale: 1,
    })
  })

  it('zooms by the distance of two pointers, around their middle', () => {
    const before = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
    ]
    const after = [
      { x: 0, y: 5 },
      { x: 20, y: 5 },
    ]
    expect(moveBetween(before, after)).toEqual({
      from: { x: 5, y: 0 },
      to: { x: 10, y: 5 },
      scale: 2,
    })
  })
})

describe('mouse', () => {
  const drag = (button: number) => {
    pointer('pointerdown', { button, pointerId: 1, clientX: 0 })
    pointer('pointermove', { pointerId: 1, clientX: 8 })
    pointer('pointerup', { pointerId: 1 })
  }

  it('pans with the middle button, and with the left one only while Space is held', () => {
    drag(0)
    expect(moves).toHaveLength(0)
    drag(1)
    expect(moves).toHaveLength(1)

    expect(key('keydown').defaultPrevented).toBe(true)
    drag(0)
    expect(moves).toHaveLength(2)
    expect(key('keyup').defaultPrevented).toBe(true)
    drag(0)
    expect(moves).toHaveLength(2)
  })

  it('goes on panning when Space is released first', () => {
    key('keydown')
    pointer('pointerdown', { button: 0, pointerId: 1 })
    key('keyup')
    pointer('pointermove', { pointerId: 1, clientX: 8 })
    expect(moves).toHaveLength(1)
  })

  it('leaves Space alone off the canvas and in text fields', () => {
    hovered = false
    expect(key('keydown').defaultPrevented).toBe(false)
    hovered = true
    const input = document.body.appendChild(document.createElement('input'))
    expect(key('keydown', input).defaultPrevented).toBe(false)
    expect(gestures.spaceHeld.value).toBe(false)
    // Space over the canvas doesn't change the checkbox clicked last
    input.type = 'checkbox'
    expect(takesText(input)).toBe(false)
    expect(key('keydown', input).defaultPrevented).toBe(true)
    input.remove()
  })

  it('forgets Space when the window loses the focus', () => {
    key('keydown')
    window.dispatchEvent(new Event('blur'))
    expect(gestures.spaceHeld.value).toBe(false)
  })
})

describe('touch', () => {
  it('leaves one finger to the page, and pans and zooms with two', () => {
    expect(gestures.touchAction.value).toBe('pan-x pan-y')
    finger('pointerdown', 1, 0)
    finger('pointermove', 1, 5)
    expect(moves).toHaveLength(0)
    finger('pointerdown', 2, 15)
    finger('pointermove', 2, 25)
    // from where the first finger is now
    expect(moves).toEqual([{ from: { x: 10, y: 0 }, to: { x: 15, y: 0 }, scale: 2 }])
    expect(gestures.isPanning.value).toBe(true)
  })

  it('goes on with the finger that stays, without a jump', () => {
    finger('pointerdown', 1, 0)
    finger('pointerdown', 2, 10)
    finger('pointerup', 1, 0)
    finger('pointermove', 2, 12)
    expect(moves).toEqual([{ from: { x: 10, y: 0 }, to: { x: 12, y: 0 }, scale: 1 }])
    finger('pointerup', 2, 12)
    expect(gestures.isPanning.value).toBe(false)
    // the next finger alone is the page's again
    finger('pointerdown', 1, 0)
    finger('pointermove', 1, 5)
    expect(moves).toHaveLength(1)
  })

  it('pans with one finger in fullscreen', () => {
    expanded.value = true
    expect(gestures.touchAction.value).toBe('none')
    finger('pointerdown', 1, 0)
    finger('pointermove', 1, 5)
    expect(moves).toHaveLength(1)
  })

  it('ignores a third finger', () => {
    finger('pointerdown', 1, 0)
    finger('pointerdown', 2, 10)
    finger('pointerdown', 3, 50)
    finger('pointermove', 3, 60)
    expect(moves).toHaveLength(0)
  })

  it('keeps the page from scrolling with two fingers, also after one is lifted', () => {
    const touch = (type: string, count: number) => {
      const event = new Event(type, { cancelable: true })
      Object.assign(event, { touches: Array(count) })
      canvas().element.dispatchEvent(event)
      return event.defaultPrevented
    }
    touch('touchstart', 1)
    expect(touch('touchmove', 1)).toBe(false)
    touch('touchstart', 2)
    expect(touch('touchmove', 2)).toBe(true)
    expect(touch('touchmove', 1)).toBe(true)
    touch('touchstart', 1)
    expect(touch('touchmove', 1)).toBe(false)
  })

  it('says for a moment that it takes two fingers when one scrolled the page', async () => {
    vi.useFakeTimers()
    finger('pointerdown', 1, 0)
    finger('pointercancel', 1, 0)
    expect(gestures.touchNote.value).toBe(true)
    vi.advanceTimersByTime(2000)
    expect(gestures.touchNote.value).toBe(false)
    expanded.value = true
    await nextTick()
    finger('pointercancel', 1, 0)
    expect(gestures.touchNote.value).toBe(false)
  })
})

describe('navigationHint', () => {
  it('names what the device has', () => {
    expect(navigationHint(false, false)).toBe('middle-drag or Space+drag: pan · Ctrl+wheel: zoom')
    expect(navigationHint(false, true)).toBe('middle-drag or Space+drag: pan · wheel: zoom')
    expect(navigationHint(true, false)).toBe('two fingers: pan and zoom')
    expect(navigationHint(true, true)).toBe('drag: pan · pinch: zoom')
  })
})
