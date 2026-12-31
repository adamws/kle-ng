/**
 * Turns the pointers on a canvas into moves of its view, for the 2D previews (the 3D one
 * has OrbitControls for that). See useCanvasInput for what pans and zooms.
 */
import { computed, ref, type Ref } from 'vue'
import { useCanvasInput } from './useCanvasInput'

export interface ClientPoint {
  x: number
  y: number
}

/** A step of a gesture: what was drawn at `from` goes to `to`, `scale` times as large. */
export interface ViewMove {
  from: ClientPoint
  to: ClientPoint
  scale: number
}

function midpoint(points: ClientPoint[]): ClientPoint {
  const [a, b = a] = points as [ClientPoint, ClientPoint?]
  return { x: (a.x + b!.x) / 2, y: (a.y + b!.y) / 2 }
}

function distance(points: ClientPoint[]): number {
  const [a, b] = points
  return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
}

/** The move of a view that follows one or two pointers. */
export function moveBetween(before: ClientPoint[], after: ClientPoint[]): ViewMove {
  const from = distance(before)
  const to = distance(after)
  return { from: midpoint(before), to: midpoint(after), scale: from && to ? to / from : 1 }
}

export function useCanvasGestures(
  target: Ref<Element | null | undefined>,
  expanded: () => boolean,
  onMove: (move: ViewMove) => void,
) {
  const input = useCanvasInput(target, expanded)
  /** Fingers on the canvas, or the mouse while it pans, by pointer id. */
  const pointers = new Map<number, ClientPoint>()
  const pointerCount = ref(0)
  /** Whether the pointers on the canvas move the view. */
  const moving = ref(false)
  const isPanning = computed(() => moving.value && pointerCount.value > 0)

  const at = (event: PointerEvent) => ({ x: event.clientX, y: event.clientY })

  /**
   * Returns true when the pointer moves the view. A finger that does something else on the
   * canvas (`used`) doesn't, until a second one joins it.
   */
  function onPointerDown(event: PointerEvent, used = false): boolean {
    const touch = event.pointerType === 'touch'
    if (!touch && (!input.isMiddleButton(event) || pointers.size)) return false
    // a new touch: an earlier finger may have been lifted where the canvas didn't see it
    if (touch && event.isPrimary) pointers.clear()
    if (pointers.size < 2) pointers.set(event.pointerId, at(event))
    pointerCount.value = pointers.size
    moving.value = !touch || (expanded() && !used) || pointers.size > 1
    if (moving.value) {
      event.preventDefault()
      ;(event.currentTarget as Element | null)?.setPointerCapture?.(event.pointerId)
    }
    return moving.value
  }

  /** Returns true when the event belongs to a move of the view. */
  function onPointerMove(event: PointerEvent): boolean {
    if (!pointers.has(event.pointerId)) return false
    const before = [...pointers.values()]
    pointers.set(event.pointerId, at(event))
    if (!moving.value) return false
    onMove(moveBetween(before, [...pointers.values()]))
    return true
  }

  /** Returns true when the pointer moved the view. */
  function onPointerUp(event: PointerEvent): boolean {
    if (!pointers.delete(event.pointerId)) return false
    pointerCount.value = pointers.size
    const moved = moving.value
    // the finger that stays doesn't scroll the page any more, so it goes on panning
    if (!pointers.size) moving.value = false
    return moved
  }

  return { ...input, isPanning, onPointerDown, onPointerMove, onPointerUp }
}
