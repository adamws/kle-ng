<script setup lang="ts">
import { ref, computed, nextTick, watch } from 'vue'
import type { SchematicView } from '@/types/pcb'
import { useCanvasGestures } from '@/composables/useCanvasGestures'
import { navigationHint } from '@/composables/useCanvasInput'
import { wheelZoomFactor, wheelZooms } from '@/composables/usePanZoom'
import PcbBuildLog from './PcbBuildLog.vue'
import PreviewFullscreen from './PreviewFullscreen.vue'
import PreviewFullscreenButton from './PreviewFullscreenButton.vue'
import PreviewTouchNote from './PreviewTouchNote.vue'
import { vTooltip } from '@/directives/vTooltip'
import BiFullscreen from 'bootstrap-icons/icons/fullscreen.svg'
import BiZoomIn from 'bootstrap-icons/icons/zoom-in.svg'
import BiZoomOut from 'bootstrap-icons/icons/zoom-out.svg'

interface Props {
  frontSvg: string | null
  backSvg: string | null
  // One entry per schematic sheet (child sheets first, root last). Multi-sheet
  // projects (e.g. the LED chain) supply several; single-sheet projects supply
  // exactly one.
  schematics: SchematicView[]
  // When true, append a "Logs" tab (last) showing the build-log terminal so the
  // logs stay accessible after the task finishes.
  hasLogs?: boolean
}

const props = defineProps<Props>()

type ViewKind = 'schematic' | 'front' | 'back' | 'logs'

interface Tab {
  key: string // unique tab id: schematic render name, or 'front' / 'back'
  label: string
  kind: ViewKind
  schematicIndex: number // index into props.schematics (-1 for PCB tabs)
}

/** Zoom limits, relative to the fitted render. */
const MIN_ZOOM = 0.25
const MAX_ZOOM = 10

// Selected tab, tracked by key so it survives changes to the tab set.
const currentTabKey = ref<string>('')

// Schematic and PCB (front/back) have independent zoom/pan state
const schematicState = ref({ zoom: 1, panX: 0, panY: 0 })
const pcbState = ref({ zoom: 1, panX: 0, panY: 0 })

// Flat tab list: one tab per schematic sheet, then the two PCB views. Each
// schematic sheet is a top-level tab; when there is more than one sheet the root
// is labelled "Main" and ordered last (e.g. Key Matrix / LED Chain / Main / PCB
// Front / PCB Back), otherwise it keeps its plain "Schematic" label.
const tabs = computed<Tab[]>(() => {
  const multiSheet = props.schematics.length > 1
  const schematicTabs: Tab[] = props.schematics.map((schematic, index) => ({
    key: schematic.name,
    label: multiSheet && schematic.sheet === '' ? 'Main' : schematic.label,
    kind: 'schematic',
    schematicIndex: index,
  }))

  const list: Tab[] = [
    ...schematicTabs,
    { key: 'front', label: 'PCB Front', kind: 'front', schematicIndex: -1 },
    { key: 'back', label: 'PCB Back', kind: 'back', schematicIndex: -1 },
  ]

  // Build log lives in the last tab so it stays accessible after completion.
  if (props.hasLogs) {
    list.push({ key: 'logs', label: 'Logs', kind: 'logs', schematicIndex: -1 })
  }

  return list
})

const currentTab = computed<Tab | null>(
  () => tabs.value.find((tab) => tab.key === currentTabKey.value) ?? tabs.value[0] ?? null,
)

// Default / repair the selection when the tab set changes (e.g. a new task with
// a different number of sheets). Defaults to the first schematic sheet.
watch(
  tabs,
  (list) => {
    if (!list.some((tab) => tab.key === currentTabKey.value)) {
      currentTabKey.value = list[0]?.key ?? ''
    }
  },
  { immediate: true },
)

const viewState = computed(() =>
  currentTab.value?.kind === 'schematic' ? schematicState.value : pcbState.value,
)

const currentSvgUrl = computed(() => {
  const tab = currentTab.value
  if (!tab) return null
  if (tab.kind === 'front') return props.frontSvg
  if (tab.kind === 'back') return props.backSvg
  return props.schematics[tab.schematicIndex]?.url ?? null
})

function setTab(tab: Tab) {
  if (tab.key === currentTabKey.value) return
  // Reset schematic pan/zoom when switching to a different schematic sheet so it
  // starts framed (sheets differ in size).
  if (tab.kind === 'schematic') {
    schematicState.value = { zoom: 1, panX: 0, panY: 0 }
  }
  currentTabKey.value = tab.key
}

/** Zooms around `at`, from the centre of the view (toolbar buttons: the centre itself). */
function zoomBy(factor: number, at = { x: 0, y: 0 }) {
  const view = viewState.value
  const zoom = Math.min(Math.max(view.zoom * factor, MIN_ZOOM), MAX_ZOOM)
  const ratio = zoom / view.zoom
  view.panX = at.x - (at.x - view.panX) * ratio
  view.panY = at.y - (at.y - view.panY) * ratio
  view.zoom = zoom
}

/** Zooms at the cursor (see wheelZooms). */
function onWheel(event: WheelEvent) {
  if (!wheelZooms(event, expanded.value)) return
  event.preventDefault()
  zoomBy(wheelZoomFactor(event), fromCentre({ x: event.clientX, y: event.clientY }))
}

/** A point on the screen, from the centre of the canvas. */
function fromCentre(client: { x: number; y: number }) {
  const box = canvasRef.value!.getBoundingClientRect()
  return { x: client.x - box.x - box.width / 2, y: client.y - box.y - box.height / 2 }
}

// Expanded to the full page. The renders grow with the canvas, and how far they are
// panned has to follow.
const expanded = ref(false)
const imageRef = ref<HTMLImageElement>()
watch(expanded, async () => {
  const before = imageRef.value?.offsetWidth
  await nextTick()
  const after = imageRef.value?.offsetWidth
  if (!before || !after) return
  for (const view of [schematicState.value, pcbState.value]) {
    view.panX *= after / before
    view.panY *= after / before
  }
})

function fit() {
  Object.assign(viewState.value, { zoom: 1, panX: 0, panY: 0 })
}

const canvasRef = ref<HTMLElement>()
const gestures = useCanvasGestures(
  canvasRef,
  () => expanded.value,
  ({ from, to, scale }) => {
    if (!canvasRef.value) return
    viewState.value.panX += to.x - from.x
    viewState.value.panY += to.y - from.y
    zoomBy(scale, fromCentre(to))
  },
)
const { isPanning, spaceHeld, touchAction, touchNote, isTouchPrimaryDevice } = gestures

const transformStyle = computed(() => {
  const { panX, panY, zoom } = viewState.value
  return `translate(${panX}px, ${panY}px) scale(${zoom})`
})

const statusHint = computed(() => {
  if (!currentSvgUrl.value) return ''
  return navigationHint(isTouchPrimaryDevice.value, expanded.value)
})

const backgroundClass = computed(() =>
  currentTab.value?.kind === 'schematic' ? 'render-schematic' : 'render-pcb',
)
</script>

<template>
  <PreviewFullscreen v-model="expanded" title="PCB Preview" data-testid="pcb-render-preview">
    <div class="pcb-render-viewer">
      <!-- Tab bar at top: one tab per schematic sheet, then the PCB views -->
      <div class="tab-bar" role="tablist" aria-label="Render views">
        <button
          v-for="tab in tabs"
          :key="tab.key"
          class="tab-bar-item"
          :class="{ active: tab.key === currentTabKey }"
          :aria-selected="tab.key === currentTabKey"
          role="tab"
          @click="setTab(tab)"
        >
          {{ tab.label }}
        </button>
      </div>

      <!-- Build log terminal (last tab) -->
      <PcbBuildLog v-if="currentTab?.kind === 'logs'" fill />

      <!-- Render viewer, laid out like FootprintPreview -->
      <div v-else class="canvas-window" data-testid="pcb-render-window">
        <div class="render-area">
          <div
            ref="canvasRef"
            class="render-canvas"
            :class="[backgroundClass, { 'pan-ready': spaceHeld, panning: isPanning }]"
            :style="{ touchAction }"
            data-testid="pcb-render-canvas"
            @pointerdown="gestures.onPointerDown"
            @pointermove="gestures.onPointerMove"
            @pointerup="gestures.onPointerUp"
            @pointercancel="gestures.onPointerUp"
            @wheel="onWheel"
            @mousedown.middle.prevent
          >
            <div v-if="currentSvgUrl" class="svg-wrapper" :style="{ transform: transformStyle }">
              <img ref="imageRef" :src="currentSvgUrl" :alt="`${currentTab?.label} render`" />
            </div>
            <div v-else class="render-missing">No render available for this view</div>
          </div>
          <PreviewTouchNote :show="touchNote" />

          <div
            class="canvas-toolstrip canvas-toolstrip-right"
            role="toolbar"
            aria-label="View"
            aria-orientation="vertical"
          >
            <button
              type="button"
              class="btn btn-sm btn-toggle"
              :disabled="!currentSvgUrl"
              aria-label="Zoom in"
              v-tooltip:left="'Zoom in'"
              data-testid="pcb-render-zoom-in"
              @click="zoomBy(1.5)"
            >
              <BiZoomIn />
            </button>
            <button
              type="button"
              class="btn btn-sm btn-toggle"
              :disabled="!currentSvgUrl"
              aria-label="Zoom out"
              v-tooltip:left="'Zoom out'"
              data-testid="pcb-render-zoom-out"
              @click="zoomBy(1 / 1.5)"
            >
              <BiZoomOut />
            </button>
            <button
              type="button"
              class="btn btn-sm btn-toggle"
              :disabled="!currentSvgUrl"
              aria-label="Zoom to fit"
              v-tooltip:left="'Zoom to fit'"
              data-testid="pcb-render-zoom-fit"
              @click="fit"
            >
              <BiFullscreen />
            </button>
            <PreviewFullscreenButton
              :expanded="expanded"
              data-testid="pcb-render-fullscreen"
              @toggle="expanded = !expanded"
            />
          </div>
        </div>

        <div class="canvas-status-bar">
          <span class="canvas-status-hint">{{ statusHint }}</span>
          <span v-if="currentSvgUrl" class="canvas-status-field" data-testid="pcb-render-zoom">
            <span class="canvas-status-label">zoom</span>{{ Math.round(viewState.zoom * 100) }}%
          </span>
        </div>
      </div>
    </div>
  </PreviewFullscreen>
</template>

<style scoped>
.pcb-render-viewer {
  display: flex;
  flex-direction: column;
  width: 100%;
  flex: 1 1 auto;
  min-height: 0;
}

/* Segmented tab bar matching PlateGeneratorResults style */
.tab-bar {
  display: flex;
  flex-wrap: wrap;
  background-color: var(--bs-secondary-bg);
  border-radius: 5px;
  padding: 3px;
  gap: 2px;
  margin-bottom: 8px;
  flex-shrink: 0;
  width: fit-content;
  max-width: 100%;
}

.tab-bar-item {
  padding: 0.25rem 1rem;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.3px;
  color: var(--bs-secondary-color);
  background: transparent;
  border: none;
  border-radius: 3px;
  cursor: pointer;
  transition:
    background-color 0.15s ease,
    color 0.15s ease,
    box-shadow 0.15s ease;
}

.tab-bar-item:hover:not(.active) {
  color: var(--bs-body-color);
  background-color: var(--bs-tertiary-bg);
}

.tab-bar-item.active {
  color: var(--bs-body-color);
  background-color: var(--bs-body-bg);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
}

.render-area {
  position: relative;
  /* the rest of the card; 400 px where the card has no set height */
  flex: 1 1 400px;
  min-height: 250px;
  padding-right: var(--canvas-tools-width);
}

.render-canvas {
  width: 100%;
  height: 100%;
  overflow: hidden;
  user-select: none;
}

.render-canvas.pan-ready {
  cursor: grab;
}

.render-canvas.panning {
  cursor: grabbing;
}

/* the renders are drawn for these backgrounds in both themes */
.render-schematic {
  background-color: #f5f4ef;
  color: #55534c;
}

.render-pcb {
  background-color: #2b2b2b;
  color: #c8c8c8;
}

.render-missing {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  padding: 1rem;
  font-size: 0.875rem;
}

.svg-wrapper {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  transform-origin: center center;
}

.svg-wrapper img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  pointer-events: none;
  user-select: none;
}
</style>
