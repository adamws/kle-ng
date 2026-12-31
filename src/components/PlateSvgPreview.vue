<!--
  PlateSvgPreview: the 2D view of the plate preview, a pan and zoom canvas like the PCB
  generator's FootprintPreview.
-->
<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { navigationHint } from '@/composables/useCanvasInput'
import { MAX_VIEW_WIDTH, usePanZoom } from '@/composables/usePanZoom'
import type { ViewBox } from '@/types/footprint'
import { SVG_PREVIEW_PADDING } from '@/utils/plate/plate-dimensions'
import { formatPlateSize } from '@/utils/plate/plate-size'
import { vTooltip } from '@/directives/vTooltip'
import PreviewFullscreenButton from './PreviewFullscreenButton.vue'
import PreviewTouchNote from './PreviewTouchNote.vue'
import BiFullscreen from 'bootstrap-icons/icons/fullscreen.svg'
import BiZoomIn from 'bootstrap-icons/icons/zoom-in.svg'
import BiZoomOut from 'bootstrap-icons/icons/zoom-out.svg'

const props = defineProps<{ svg: string; expanded: boolean }>()
defineEmits<{ toggleExpanded: [] }>()

/** Free space around the plate when it is fitted, as a part of its longer side. */
const FIT_MARGIN = 0.03

const drawing = computed(() => {
  const [x = 0, y = 0, width = 100, height = 100] =
    props.svg
      .match(/viewBox="([^"]+)"/)?.[1]
      ?.split(/\s+/)
      .map(Number) ?? []
  const content = props.svg.replace(/^[^]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '')
  return { viewBox: { x, y, width, height }, content }
})

const size = computed(() => {
  const { width, height } = drawing.value.viewBox
  return formatPlateSize(width - 2 * SVG_PREVIEW_PADDING, height - 2 * SVG_PREVIEW_PADDING)
})

const fittedViewBox = computed<ViewBox>(() => {
  const { x, y, width, height } = drawing.value.viewBox
  const margin = Math.max(width, height) * FIT_MARGIN
  return { x: x - margin, y: y - margin, width: width + 2 * margin, height: height + 2 * margin }
})

const svgRef = ref<SVGSVGElement | null>(null)
const panZoom = usePanZoom(svgRef, fittedViewBox.value, {
  expanded: () => props.expanded,
  // the view of a tall plate in a wide canvas is much wider than the plate
  maxWidth: () =>
    Math.max(MAX_VIEW_WIDTH, 4 * Math.max(fittedViewBox.value.width, fittedViewBox.value.height)),
})

// Until it is zoomed or panned, the view follows the plate and the canvas's size
const fit = () => panZoom.fit(fittedViewBox.value)
fit()

watch(drawing, () => {
  if (panZoom.isFitted.value) fit()
})

let resizeObserver: ResizeObserver | null = null
onMounted(() => {
  if (typeof ResizeObserver === 'undefined' || !svgRef.value) return
  resizeObserver = new ResizeObserver(([entry]) => {
    if (!entry) return
    panZoom.setSize({ width: entry.contentRect.width, height: entry.contentRect.height })
    if (panZoom.isFitted.value) fit()
  })
  resizeObserver.observe(svgRef.value)
})
onUnmounted(() => resizeObserver?.disconnect())
</script>

<template>
  <div class="plate-view">
    <div class="plate-view-canvas" data-testid="plate-svg-preview">
      <svg
        ref="svgRef"
        :viewBox="panZoom.viewBoxString.value"
        class="plate-svg"
        :class="{ 'pan-ready': panZoom.spaceHeld.value, panning: panZoom.isPanning.value }"
        :style="{ touchAction: panZoom.touchAction.value }"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="Plate cutouts and outline"
        @pointerdown="panZoom.onPointerDown"
        @pointermove="panZoom.onPointerMove"
        @pointerup="panZoom.onPointerUp"
        @pointercancel="panZoom.onPointerUp"
        @mousedown.middle.prevent
        @wheel="panZoom.onWheel"
      >
        <g v-html="drawing.content"></g>
      </svg>
      <PreviewTouchNote :show="panZoom.touchNote.value" />

      <div
        class="canvas-toolstrip canvas-toolstrip-right"
        role="toolbar"
        aria-label="View"
        aria-orientation="vertical"
      >
        <button
          type="button"
          class="btn btn-sm btn-toggle"
          aria-label="Zoom in"
          v-tooltip:left="'Zoom in'"
          data-testid="plate-2d-zoom-in"
          @click="panZoom.zoomBy(1.5)"
        >
          <BiZoomIn />
        </button>
        <button
          type="button"
          class="btn btn-sm btn-toggle"
          aria-label="Zoom out"
          v-tooltip:left="'Zoom out'"
          data-testid="plate-2d-zoom-out"
          @click="panZoom.zoomBy(1 / 1.5)"
        >
          <BiZoomOut />
        </button>
        <button
          type="button"
          class="btn btn-sm btn-toggle"
          aria-label="Zoom to fit"
          v-tooltip:left="'Zoom to fit'"
          data-testid="plate-2d-zoom-fit"
          @click="fit"
        >
          <BiFullscreen />
        </button>
        <PreviewFullscreenButton
          :expanded="expanded"
          data-testid="plate-2d-fullscreen"
          @toggle="$emit('toggleExpanded')"
        />
      </div>
    </div>

    <div class="canvas-status-bar">
      <span class="canvas-status-hint">{{
        navigationHint(panZoom.isTouchPrimaryDevice.value, expanded)
      }}</span>
      <span class="canvas-status-field" data-testid="plate-2d-size">
        <span class="canvas-status-label">size</span>{{ size }}
      </span>
    </div>
  </div>
</template>

<style scoped>
.plate-svg {
  display: block;
  width: 100%;
  height: 100%;
  user-select: none;
}

.plate-svg.pan-ready {
  cursor: grab;
}

.plate-svg.panning {
  cursor: grabbing;
}
</style>
