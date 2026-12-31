/**
 * The input rules every preview canvas shares (plate 2D and 3D, PCB preview and renders):
 *
 * - mouse: the middle button drags, Ctrl+wheel zooms, in fullscreen the wheel alone too,
 * - Space + left button is the same as the middle button, for trackpads,
 * - touch: in the page one finger scrolls it, as the wheel does, and two fingers pan and
 *   zoom; in fullscreen one finger works on the canvas too.
 *
 * What a gesture does follows from the pointer that makes it (`pointerType`), so a laptop
 * with a touchscreen gets both. Only the help texts depend on the kind of device.
 */
import { computed, onMounted, onUnmounted, ref, watch, type Ref } from 'vue'
import { useTouchDevice } from './useTouchDevice'

/** How long the note about two fingers stays, ms. */
const TOUCH_NOTE_MS = 1500

const NOT_TYPED_IN = ['button', 'checkbox', 'color', 'file', 'radio', 'range', 'reset', 'submit']

/** Whether Space types a character into the element. */
export function takesText(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target instanceof HTMLInputElement) return !NOT_TYPED_IN.includes(target.type)
  return target instanceof HTMLTextAreaElement || target.isContentEditable
}

/** What pans and zooms the canvas now, for its status bar. */
export function navigationHint(touch: boolean, expanded: boolean): string {
  if (touch) return expanded ? 'drag: pan · pinch: zoom' : 'two fingers: pan and zoom'
  return `middle-drag or Space+drag: pan · ${expanded ? 'wheel' : 'Ctrl+wheel'}: zoom`
}

export function useCanvasInput(target: Ref<Element | null | undefined>, expanded: () => boolean) {
  const { isTouchPrimaryDevice } = useTouchDevice()
  /** Space is held over the canvas: the left button works as the middle one. */
  const spaceHeld = ref(false)
  /** A finger scrolled the page from the canvas: say that it takes two to move the view. */
  const touchNote = ref(false)
  let touchNoteTimeout: ReturnType<typeof setTimeout> | undefined

  /** For the canvas's style. A pinch is never the browser's. */
  const touchAction = computed(() => (expanded() ? 'none' : 'pan-x pan-y'))

  /** The middle button, or the left one with Space. */
  function isMiddleButton(event: PointerEvent): boolean {
    return (
      event.button === 1 || (event.button === 0 && event.pointerType !== 'touch' && spaceHeld.value)
    )
  }

  // Space would scroll the page, or press the button that was clicked last (Firefox does
  // that when the key is released)
  function onKeyDown(event: KeyboardEvent) {
    if (event.code !== 'Space' || event.ctrlKey || event.metaKey || event.altKey) return
    if (!spaceHeld.value && (takesText(event.target) || !target.value?.matches(':hover'))) return
    event.preventDefault()
    spaceHeld.value = true
  }

  function onKeyUp(event: KeyboardEvent) {
    if (event.code !== 'Space' || !spaceHeld.value) return
    event.preventDefault()
    spaceHeld.value = false
  }

  function onBlur() {
    spaceHeld.value = false
  }

  /** Two fingers were down since the first touch. */
  let twoFingers = false

  /**
   * Two fingers are for the canvas, the browser would scroll the page with them. The one
   * that is lifted last doesn't scroll it either.
   */
  function onTouch(event: Event) {
    const { touches } = event as TouchEvent
    if (event.type === 'touchstart' && touches.length === 1) twoFingers = false
    if (touches.length > 1) twoFingers = true
    if (event.type === 'touchmove' && twoFingers && event.cancelable) event.preventDefault()
  }

  /** The browser takes a finger away from the canvas when it starts to scroll. */
  function onPointerCancel(event: Event) {
    if ((event as PointerEvent).pointerType !== 'touch' || expanded()) return
    touchNote.value = true
    clearTimeout(touchNoteTimeout)
    touchNoteTimeout = setTimeout(() => (touchNote.value = false), TOUCH_NOTE_MS)
  }

  // the canvas may come and go with its view
  watch(
    target,
    (element, _, onCleanup) => {
      if (!element) return
      element.addEventListener('touchstart', onTouch, { passive: true })
      element.addEventListener('touchmove', onTouch, { passive: false })
      element.addEventListener('pointercancel', onPointerCancel)
      onCleanup(() => {
        element.removeEventListener('touchstart', onTouch)
        element.removeEventListener('touchmove', onTouch)
        element.removeEventListener('pointercancel', onPointerCancel)
      })
    },
    { immediate: true, flush: 'post' },
  )

  onMounted(() => {
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
  })
  onUnmounted(() => {
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('keyup', onKeyUp)
    window.removeEventListener('blur', onBlur)
    clearTimeout(touchNoteTimeout)
  })

  return { isTouchPrimaryDevice, spaceHeld, touchNote, touchAction, isMiddleButton }
}
