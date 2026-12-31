/**
 * Pan and zoom for an SVG canvas, by driving its viewBox.
 *
 * - `zoomBy(factor)` zooms around the centre of the view (the zoom buttons),
 * - middle-button drag pans; with `touchPans` a finger does too,
 *   for a canvas where it has nothing else to do,
 * - `fit(viewBox)` resets the view,
 * - Ctrl+wheel zooms at the cursor, in fullscreen also the wheel alone; in the
 *   page that scrolls.
 *
 * Once the canvas size is known (`setSize`), the viewBox has the canvas's
 * aspect ratio, so it is exactly what shows. A resize then keeps the scale and
 * the top-left corner, like KiCad: a canvas growing or shrinking at its edge
 * shows more or less of the board without moving what is drawn.
 *
 * Coordinates: `screenToSvg` maps client (screen) pixels to SVG user units via
 * `getScreenCTM().inverse()`, so it stays right for any preserveAspectRatio
 * letterboxing. The math is in plain exported functions for unit tests.
 */
import { computed, ref, type Ref } from 'vue'
import type { ViewBox } from '@/types/footprint'

export interface Point {
  x: number
  y: number
}

/** Zoom limits, as viewBox width in SVG units (mm). */
export const MIN_VIEW_WIDTH = 1
export const MAX_VIEW_WIDTH = 400

/**
 * Zooms a viewBox by `factor` (> 1 zooms in) keeping `at` fixed on screen.
 * The factor is clamped so the width stays within the zoom limits.
 */
export function zoomViewBoxAt(
  vb: ViewBox,
  at: Point,
  factor: number,
  maxWidth = MAX_VIEW_WIDTH,
): ViewBox {
  const width = Math.min(maxWidth, Math.max(MIN_VIEW_WIDTH, vb.width / factor))
  const f = vb.width / width
  return {
    x: at.x - (at.x - vb.x) / f,
    y: at.y - (at.y - vb.y) / f,
    width,
    height: vb.height / f,
  }
}

/** Moves a viewBox so the content moves by `delta` SVG units. */
export function panViewBox(vb: ViewBox, delta: Point): ViewBox {
  return { ...vb, x: vb.x - delta.x, y: vb.y - delta.y }
}

export interface Size {
  width: number
  height: number
}

/**
 * The part of the board a canvas of `size` shows for `vb` with
 * preserveAspectRatio "xMidYMid meet": `vb` widened or heightened about its
 * centre to the canvas's aspect ratio.
 */
export function visibleViewBox(vb: ViewBox, size: Size): ViewBox {
  const scale = Math.min(size.width / vb.width, size.height / vb.height)
  const width = size.width / scale
  const height = size.height / scale
  return {
    x: vb.x + (vb.width - width) / 2,
    y: vb.y + (vb.height - height) / 2,
    width,
    height,
  }
}

/**
 * The viewBox after the canvas went from `from` to `to` pixels: the scale and
 * the top-left corner stay, so nothing drawn moves on screen. `vb` has the
 * aspect ratio of `from` (see visibleViewBox).
 */
export function resizeViewBox(vb: ViewBox, from: Size, to: Size): ViewBox {
  const scale = from.width / vb.width
  return { x: vb.x, y: vb.y, width: to.width / scale, height: to.height / scale }
}

/**
 * The viewBox after the canvas went from `from` to `to` pixels by entering or leaving
 * fullscreen: about the same centre, and drawn larger or smaller with the canvas.
 * Leaving undoes entering.
 */
export function rescaleViewBox(vb: ViewBox, from: Size, to: Size): ViewBox {
  const ratios = [to.width / from.width, to.height / from.height] as const
  const grow = ratios[0] * ratios[1] >= 1 ? Math.min(...ratios) : Math.max(...ratios)
  const scale = (from.width / vb.width) * grow
  const width = to.width / scale
  const height = to.height / scale
  return {
    x: vb.x + (vb.width - width) / 2,
    y: vb.y + (vb.height - height) / 2,
    width,
    height,
  }
}

export function formatViewBox(vb: ViewBox): string {
  return `${vb.x} ${vb.y} ${vb.width} ${vb.height}`
}

/** The affine part of a DOMMatrix (what getScreenCTM returns). */
export type Affine = Pick<DOMMatrix, 'a' | 'b' | 'c' | 'd' | 'e' | 'f'>

/** Maps a client point to SVG user units with a given screen CTM (inverted here). */
export function clientToSvg(ctm: Affine, clientX: number, clientY: number): Point {
  const { a, b, c, d, e, f } = ctm
  const det = a * d - b * c
  const x = clientX - e
  const y = clientY - f
  return { x: (d * x - c * y) / det, y: (a * y - b * x) / det }
}

/**
 * Whether the wheel zooms a preview: always with Ctrl (or Cmd), which is also how
 * browsers report a pinch on a trackpad, and in fullscreen, where nothing scrolls.
 */
export function wheelZooms(event: WheelEvent, expanded: boolean): boolean {
  return expanded || event.ctrlKey || event.metaKey
}

/** How much a turn of the wheel zooms; the same for a notch as for many small steps. */
export function wheelZoomFactor(event: WheelEvent): number {
  const pixels = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 33 : event.deltaY
  // a pinch comes in much smaller steps than a notch, of 100 × ln(scale) pixels
  const isPinch = event.ctrlKey && Math.abs(pixels) < 50
  return Math.exp(-pixels / (isPinch ? 100 : 500))
}

export interface PanZoomOptions {
  /** Pan with a finger too. */
  touchPans?: boolean
  /** Whether the canvas is in fullscreen. */
  expanded?: () => boolean
  /** Largest viewBox width, for drawings larger than MAX_VIEW_WIDTH. */
  maxWidth?: () => number
}

export function usePanZoom(
  svgRef: Ref<SVGSVGElement | null>,
  initial: ViewBox,
  options: PanZoomOptions = {},
) {
  const viewBox = ref<ViewBox>({ ...initial })
  /** Canvas size in pixels, once known. */
  let size: Size | null = null
  /** Whether that size is the one in fullscreen. */
  let sizeExpanded = false
  /** What the view was fitted to, until it is zoomed or panned. */
  const fitted = ref<ViewBox | null>(null)
  const isFitted = computed(() => fitted.value !== null)
  const isPanning = ref(false)

  let panStart: { ctm: DOMMatrix; client: Point; viewBox: ViewBox; pointerId: number } | null = null

  const viewBoxString = computed(() => formatViewBox(viewBox.value))

  function screenToSvg(clientX: number, clientY: number): Point | null {
    const ctm = svgRef.value?.getScreenCTM()
    return ctm ? clientToSvg(ctm, clientX, clientY) : null
  }

  function fit(vb: ViewBox) {
    fitted.value = { ...vb }
    viewBox.value = size ? visibleViewBox(vb, size) : { ...vb }
  }

  /**
   * The canvas was resized (ResizeObserver); keeps what is drawn in place, except
   * for fullscreen, which shows the same part of the board larger.
   */
  function setSize(next: Size) {
    if (!next.width || !next.height) return
    const expanded = options.expanded?.() ?? false
    if (!size) viewBox.value = visibleViewBox(viewBox.value, next)
    else if (expanded === sizeExpanded) viewBox.value = resizeViewBox(viewBox.value, size, next)
    else if (fitted.value) viewBox.value = visibleViewBox(fitted.value, next)
    else viewBox.value = rescaleViewBox(viewBox.value, size, next)
    size = { ...next }
    sizeExpanded = expanded
  }

  /** Zooms around `at`, or the centre of the view (toolbar buttons). */
  function zoomBy(factor: number, at?: Point) {
    fitted.value = null
    const vb = viewBox.value
    const centre = { x: vb.x + vb.width / 2, y: vb.y + vb.height / 2 }
    viewBox.value = zoomViewBoxAt(vb, at ?? centre, factor, options.maxWidth?.())
  }

  /** Zooms at the cursor (see wheelZooms). */
  function onWheel(event: WheelEvent) {
    if (!wheelZooms(event, options.expanded?.() ?? false)) return
    event.preventDefault()
    zoomBy(wheelZoomFactor(event), screenToSvg(event.clientX, event.clientY) ?? undefined)
  }

  /** Starts a pan on a button that pans. Returns true if it did. */
  function onPointerDown(event: PointerEvent): boolean {
    const wantsPan =
      event.button === 1 ||
      (event.button === 0 && options.touchPans && event.pointerType === 'touch')
    const ctm = svgRef.value?.getScreenCTM()
    if (!wantsPan || !ctm) return false
    event.preventDefault()
    panStart = {
      ctm,
      client: { x: event.clientX, y: event.clientY },
      viewBox: { ...viewBox.value },
      pointerId: event.pointerId,
    }
    isPanning.value = true
    ;(event.currentTarget as Element | null)?.setPointerCapture?.(event.pointerId)
    return true
  }

  function onPointerMove(event: PointerEvent): boolean {
    if (!panStart || event.pointerId !== panStart.pointerId) return false
    fitted.value = null
    // measure with the CTM from the start, the viewBox changes while panning
    const a = clientToSvg(panStart.ctm, panStart.client.x, panStart.client.y)
    const b = clientToSvg(panStart.ctm, event.clientX, event.clientY)
    viewBox.value = panViewBox(panStart.viewBox, { x: b.x - a.x, y: b.y - a.y })
    return true
  }

  function onPointerUp(event: PointerEvent): boolean {
    if (!panStart || event.pointerId !== panStart.pointerId) return false
    ;(event.currentTarget as Element | null)?.releasePointerCapture?.(event.pointerId)
    panStart = null
    isPanning.value = false
    return true
  }

  return {
    viewBox,
    viewBoxString,
    isPanning,
    isFitted,
    screenToSvg,
    fit,
    setSize,
    zoomBy,
    onWheel,
    onPointerDown,
    onPointerMove,
    onPointerUp,
  }
}
