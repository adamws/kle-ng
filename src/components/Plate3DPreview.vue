<script setup lang="ts">
import { computed, ref, watch, onMounted, onUnmounted } from 'vue'
import { getThree } from '@/utils/three-loader'
import {
  createPlateModels,
  disposePlateModels,
  getModelAvailability,
} from '@/utils/plate/plate-models'
import type { PlateComponents } from '@/types/plate'
import type * as THREE from 'three'
import { formatPlateSize } from '@/utils/plate/plate-size'
import { vTooltip } from '@/directives/vTooltip'
import PreviewFullscreenButton from './PreviewFullscreenButton.vue'
import PreviewTouchNote from './PreviewTouchNote.vue'
import { navigationHint, useCanvasInput } from '@/composables/useCanvasInput'
import { wheelZooms } from '@/composables/usePanZoom'
import BiBox from 'bootstrap-icons/icons/box.svg'
import BiBoxFill from 'bootstrap-icons/icons/box-fill.svg'
import BiExclamationTriangle from 'bootstrap-icons/icons/exclamation-triangle.svg'
import BiHouse from 'bootstrap-icons/icons/house.svg'
import BiKeyboard from 'bootstrap-icons/icons/keyboard.svg'
import BiZoomIn from 'bootstrap-icons/icons/zoom-in.svg'
import BiZoomOut from 'bootstrap-icons/icons/zoom-out.svg'

const props = defineProps<{
  stlData: string | undefined
  components?: PlateComponents
  visible: boolean
  expanded: boolean
}>()
defineEmits<{ toggleExpanded: [] }>()

const containerRef = ref<HTMLDivElement>()
const canvasRef = ref<HTMLCanvasElement>()
const threeReady = ref(false)
const webglError = ref(false)
const plateSize = ref('')
const canvasShown = computed(() => threeReady.value && !webglError.value && !!props.stlData)
const viewMode = ref<'solid' | 'wireframe'>('solid')

// Switch and stabilizer models. The choice is kept while there is no model for
// the selected cutouts, so they come back with a type that has one.
const modelsWanted = ref(false)
const modelsLoading = ref(false)
const modelsFailed = ref(false)
const modelAvailability = computed(() => getModelAvailability(props.components))
const modelsShown = computed({
  get: () => modelsWanted.value && modelAvailability.value.available,
  set: (value) => {
    modelsWanted.value = value
    modelsFailed.value = false
  },
})
const modelsTooltip = computed(() =>
  modelsFailed.value
    ? 'The 3D models could not be loaded. Click to try again'
    : modelAvailability.value.explanation,
)

const { spaceHeld, touchNote, touchAction, isTouchPrimaryDevice } = useCanvasInput(
  canvasRef,
  () => props.expanded,
)
const statusHint = computed(() => {
  if (isTouchPrimaryDevice.value && props.expanded)
    return 'drag: rotate · two fingers: pan and zoom'
  const hint = navigationHint(isTouchPrimaryDevice.value, props.expanded)
  return isTouchPrimaryDevice.value ? hint : `drag: rotate · ${hint}`
})

/** Across the shorter side of the view, degrees. */
const FIELD_OF_VIEW = 45

// Three.js scene state
let renderer: THREE.WebGLRenderer | null = null
let scene: THREE.Scene | null = null
let camera: THREE.PerspectiveCamera | null = null
let controls: InstanceType<
  typeof import('three/examples/jsm/controls/OrbitControls.js').OrbitControls
> | null = null
let currentMesh: THREE.Mesh | null = null
let currentEdgeLines: THREE.LineSegments | null = null
let currentModels: THREE.Group | null = null
/** Counts model updates, so a load that was overtaken by a newer one is dropped. */
let modelsUpdate = 0
let rafId: number | null = null
let resizeObserver: ResizeObserver | null = null
let themeObserver: MutationObserver | null = null

// Initial camera state for reset
let initialCameraPosition: [number, number, number] | null = null
let initialTarget: [number, number, number] | null = null

// Cached runtime THREE module (set once scene is first created)
let runtimeTHREE: Awaited<ReturnType<typeof getThree>>['THREE'] | null = null

// --- Theme color helpers ---

function getThemeColors() {
  const T = runtimeTHREE!
  // Read the container's fully-resolved background color (avoids unresolved var() in CSS custom props)
  const bgResolved = containerRef.value
    ? getComputedStyle(containerRef.value).backgroundColor
    : 'rgb(248, 249, 250)'
  const bgColor = new T.Color(bgResolved)
  const primaryStr =
    getComputedStyle(document.documentElement).getPropertyValue('--bs-primary').trim() || '#00ab91'
  const primary = new T.Color(primaryStr)
  const specular = primary.clone().multiplyScalar(0.35)
  return { bgColor, primary, specular }
}

function applyThemeColors() {
  if (!runtimeTHREE || !renderer) return
  // Defer to next frame so the browser finishes style recalculation before we read colors
  requestAnimationFrame(() => {
    if (!runtimeTHREE || !renderer) return
    const { bgColor, primary, specular } = getThemeColors()
    renderer.setClearColor(bgColor)
    if (currentMesh) {
      const mat = currentMesh.material as THREE.MeshPhongMaterial
      mat.color.set(primary)
      mat.specular.set(specular)
      mat.needsUpdate = true
    }
    if (currentEdgeLines) {
      const mat = currentEdgeLines.material as THREE.LineBasicMaterial
      mat.color.set(primary)
      mat.needsUpdate = true
    }
  })
}

function applyViewMode() {
  if (!currentMesh || !scene) return
  if (viewMode.value === 'wireframe') {
    currentMesh.visible = false
    if (!currentEdgeLines) {
      const { primary } = getThemeColors()
      const edgesGeo = new runtimeTHREE!.EdgesGeometry(currentMesh.geometry, 10)
      const edgesMat = new runtimeTHREE!.LineBasicMaterial({ color: primary })
      currentEdgeLines = new runtimeTHREE!.LineSegments(edgesGeo, edgesMat)
      scene.add(currentEdgeLines)
    }
    currentEdgeLines.visible = true
  } else {
    currentMesh.visible = true
    if (currentEdgeLines) currentEdgeLines.visible = false
  }
}

function removeModels() {
  modelsUpdate++
  modelsLoading.value = false
  if (currentModels) disposePlateModels(currentModels)
  currentModels = null
}

async function updateModels() {
  removeModels()
  if (!scene || !runtimeTHREE || !modelsShown.value || !props.components) return
  const update = modelsUpdate
  modelsLoading.value = true
  try {
    const models = await createPlateModels(
      runtimeTHREE,
      props.components,
      viewMode.value === 'wireframe',
    )
    if (update !== modelsUpdate) {
      disposePlateModels(models)
      return
    }
    currentModels = models
    scene.add(models)
  } catch (error) {
    if (update !== modelsUpdate) return
    console.warn('Plate 3D preview: failed to load the switch and stabilizer models', error)
    modelsWanted.value = false
    modelsFailed.value = true
  }
  modelsLoading.value = false
}

// Load Three.js eagerly
onMounted(async () => {
  await getThree()
  threeReady.value = true
  // Try to set up scene if we already have STL data and container is visible
  if (props.stlData && props.visible) {
    waitForNonZeroSize()
  }
})

onUnmounted(disposeScene)

// Watch for stlData changes — re-render
watch(
  () => props.stlData,
  (newData) => {
    if (newData && threeReady.value) {
      if (props.visible) {
        waitForNonZeroSize()
      } else if (renderer) {
        // stlData changed while hidden — the existing scene is now stale.
        // Dispose it so the visible watcher triggers a full rebuild instead of
        // just resuming RAF with the wrong (or empty) scene.
        disposeScene()
      }
    } else if (!newData) {
      disposeMesh()
    }
  },
)

watch(viewMode, applyViewMode)
watch([() => props.expanded, spaceHeld], applyInput, { flush: 'sync' })
watch([modelsShown, viewMode, () => props.components], updateModels)

// Watch visible prop — pause/resume RAF
watch(
  () => props.visible,
  (isVisible) => {
    if (isVisible) {
      if (props.stlData && threeReady.value) {
        if (renderer && currentMesh) {
          // Scene is populated and current — just resume the render loop
          startRaf()
        } else {
          // renderer is null, or mesh was disposed (stlData went undefined then
          // came back) — need a full scene rebuild
          waitForNonZeroSize()
        }
      }
    } else {
      stopRaf()
    }
  },
)

function waitForNonZeroSize() {
  const container = containerRef.value
  if (!container) return

  if (container.offsetWidth > 0 && container.offsetHeight > 0) {
    setupScene()
  } else {
    // Wait for ResizeObserver to fire with non-zero dimensions
    const obs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0 && entry.contentRect.height > 0) {
          obs.disconnect()
          setupScene()
          return
        }
      }
    })
    obs.observe(container)
  }
}

async function setupScene() {
  if (!canvasRef.value || !containerRef.value || !props.stlData) return

  const modules = await getThree()
  const { THREE, STLLoader, OrbitControls } = modules

  // Cache runtime module for theme color helpers
  runtimeTHREE = THREE

  // Save current camera state before disposal so we can restore it after rebuild
  let savedCameraPosition: [number, number, number] | null = null
  let savedTarget: [number, number, number] | null = null
  if (camera && controls) {
    savedCameraPosition = [camera.position.x, camera.position.y, camera.position.z]
    savedTarget = [controls.target.x, controls.target.y, controls.target.z]
  }

  // Dispose previous scene
  disposeScene()

  const container = containerRef.value
  const width = container.offsetWidth
  const height = container.offsetHeight

  // Create renderer. THREE.WebGLRenderer throws when WebGL is unavailable
  // (unsupported browser, disabled hardware acceleration, blocklisted GPU, ...)
  webglError.value = false
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvasRef.value, antialias: true })
  } catch (error) {
    console.warn('Plate 3D preview: failed to create WebGL renderer', error)
    renderer = null
    webglError.value = true
    return
  }

  // Check WebGL context
  if (!renderer.getContext()) {
    webglError.value = true
    renderer.dispose()
    renderer = null
    return
  }

  renderer.setSize(width, height)
  renderer.setPixelRatio(window.devicePixelRatio)

  // Create scene
  scene = new THREE.Scene()

  // Create camera
  camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 10000)
  setCameraAspect(width / height)

  // Lights
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.6)
  scene.add(ambientLight)
  const dirLight = new THREE.DirectionalLight(0xffffff, 1.2)
  dirLight.position.set(1, 2, 3)
  scene.add(dirLight)
  const fillLight = new THREE.DirectionalLight(0xffffff, 0.3)
  fillLight.position.set(-2, -1, -1)
  scene.add(fillLight)

  // Load STL
  const encoder = new TextEncoder()
  const buffer = encoder.encode(props.stlData).buffer
  const geometry = new STLLoader().parse(buffer)

  const { bgColor, primary, specular } = getThemeColors()

  renderer.setClearColor(bgColor)

  const material = new THREE.MeshPhongMaterial({
    color: primary,
    specular: specular,
    shininess: 60,
  })
  currentMesh = new THREE.Mesh(geometry, material)
  scene.add(currentMesh)
  applyViewMode()
  void updateModels()

  // Auto-fit camera to bounding box
  geometry.computeBoundingBox()
  const box = geometry.boundingBox!
  const center = new THREE.Vector3()
  box.getCenter(center)
  const size = new THREE.Vector3()
  box.getSize(size)
  const maxDim = Math.max(size.x, size.y, size.z)
  plateSize.value = formatPlateSize(size.x, size.y, size.z)

  // Store initial state for reset button (always the auto-fit view)
  initialCameraPosition = [center.x, center.y, center.z + maxDim * 1.5]
  initialTarget = [center.x, center.y, center.z]

  // Orbit controls
  controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.05
  controls.minDistance = maxDim * 0.05
  controls.maxDistance = maxDim * 10
  // the middle button pans, as in the 2D view and the PCB preview
  controls.mouseButtons.MIDDLE = THREE.MOUSE.PAN
  controls.touches.TWO = THREE.TOUCH.DOLLY_PAN
  applyInput()

  if (savedCameraPosition && savedTarget) {
    // Restore user's previous navigation state
    camera.position.set(...savedCameraPosition)
    controls.target.set(...savedTarget)
  } else {
    // First load: use auto-fit
    camera.position.set(...initialCameraPosition)
    camera.lookAt(center)
    controls.target.copy(center)
  }
  controls.update()

  // ResizeObserver
  resizeObserver = new ResizeObserver(() => {
    if (!renderer || !camera || !containerRef.value) return
    const w = containerRef.value.offsetWidth
    const h = containerRef.value.offsetHeight
    if (w === 0 || h === 0) return
    renderer.setSize(w, h)
    setCameraAspect(w / h)
  })
  resizeObserver.observe(container)

  // Watch for theme changes and update colors
  themeObserver = new MutationObserver(applyThemeColors)
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-bs-theme'],
  })

  // Start render loop
  startRaf()
}

/** The field of view is the vertical one: widen it in portrait, or the sides are cut off. */
function setCameraAspect(aspect: number) {
  if (!camera) return
  const halfAngle = (FIELD_OF_VIEW * Math.PI) / 360
  camera.aspect = aspect
  camera.fov = (Math.atan(Math.tan(halfAngle) / Math.min(aspect, 1)) * 360) / Math.PI
  camera.updateProjectionMatrix()
}

function startRaf() {
  if (rafId !== null) return
  function animate() {
    rafId = requestAnimationFrame(animate)
    controls?.update()
    if (renderer && scene && camera) {
      renderer.render(scene, camera)
    }
  }
  animate()
}

function stopRaf() {
  if (rafId !== null) {
    cancelAnimationFrame(rafId)
    rafId = null
  }
}

function disposeMesh() {
  removeModels()
  if (currentEdgeLines) {
    currentEdgeLines.geometry.dispose()
    ;(currentEdgeLines.material as THREE.Material).dispose()
    scene?.remove(currentEdgeLines)
    currentEdgeLines = null
  }
  if (currentMesh) {
    currentMesh.geometry.dispose()
    ;(currentMesh.material as THREE.Material).dispose()
    scene?.remove(currentMesh)
    currentMesh = null
  }
}

/** The rules of useCanvasInput, for OrbitControls. */
function applyInput() {
  if (!controls || !runtimeTHREE || !renderer) return
  const { MOUSE, TOUCH } = runtimeTHREE
  controls.mouseButtons.LEFT = spaceHeld.value ? MOUSE.PAN : MOUSE.ROTATE
  // in the page one finger scrolls
  controls.touches.ONE = props.expanded ? TOUCH.ROTATE : null
  // OrbitControls sets its own
  renderer.domElement.style.touchAction = touchAction.value
}

/**
 * Keeps the wheel from OrbitControls where it scrolls the page. Its enableZoom would turn
 * off the pinch too.
 */
function onWheelCapture(event: WheelEvent) {
  if (!wheelZooms(event, props.expanded)) event.stopPropagation()
}

/** Moves the camera toward the point it looks at (toolbar buttons). */
function zoomBy(factor: number) {
  if (!camera || !controls) return
  const offset = camera.position.clone().sub(controls.target)
  const { minDistance, maxDistance } = controls
  offset.setLength(Math.min(Math.max(offset.length() / factor, minDistance), maxDistance))
  camera.position.copy(controls.target).add(offset)
  controls.update()
}

function resetView() {
  if (!camera || !controls || !initialCameraPosition || !initialTarget) return
  camera.position.set(...initialCameraPosition)
  controls.target.set(...initialTarget)
  controls.update()
}

function disposeScene() {
  stopRaf()
  themeObserver?.disconnect()
  themeObserver = null
  resizeObserver?.disconnect()
  resizeObserver = null
  disposeMesh()
  controls?.dispose()
  controls = null
  renderer?.dispose()
  renderer = null
  scene = null
  camera = null
  initialCameraPosition = null
  initialTarget = null
}
</script>

<template>
  <div class="plate-view">
    <div class="plate-view-canvas">
      <div ref="containerRef" class="plate-3d-preview" @wheel.capture="onWheelCapture">
        <!-- Loading Three.js -->
        <div v-if="!threeReady" class="preview-placeholder">
          <span
            class="spinner-border spinner-border-sm me-2"
            role="status"
            aria-hidden="true"
          ></span>
          Loading 3D engine&hellip;
        </div>

        <!-- WebGL error -->
        <div
          v-else-if="webglError"
          class="preview-placeholder"
          data-testid="plate-3d-webgl-warning"
        >
          <div class="alert alert-warning mb-0 mx-3 text-center" role="alert">
            <BiExclamationTriangle class="me-1" />
            3D preview is unavailable: WebGL 2 could not be initialized. Check that your browser
            supports WebGL 2 and that hardware acceleration is enabled, or that too many tabs are
            not using WebGL. Plate generation and export are not affected.
          </div>
        </div>

        <!-- No STL (outline disabled) -->
        <div v-else-if="!stlData" class="preview-placeholder">
          Enable Outline and Generate to preview 3D
        </div>

        <!-- Three.js canvas -->
        <canvas
          ref="canvasRef"
          v-show="canvasShown"
          class="three-canvas"
          :class="{ 'pan-ready': spaceHeld }"
          data-testid="plate-3d-canvas"
          @mousedown.middle.prevent
        />
        <PreviewTouchNote :show="touchNote" />
      </div>

      <div
        class="canvas-toolstrip canvas-toolstrip-right"
        role="toolbar"
        aria-label="View"
        aria-orientation="vertical"
      >
        <button
          type="button"
          class="btn btn-sm btn-toggle"
          :disabled="!canvasShown"
          aria-label="Zoom in"
          v-tooltip:left="'Zoom in'"
          data-testid="plate-3d-zoom-in"
          @click="zoomBy(1.5)"
        >
          <BiZoomIn />
        </button>
        <button
          type="button"
          class="btn btn-sm btn-toggle"
          :disabled="!canvasShown"
          aria-label="Zoom out"
          v-tooltip:left="'Zoom out'"
          data-testid="plate-3d-zoom-out"
          @click="zoomBy(1 / 1.5)"
        >
          <BiZoomOut />
        </button>
        <button
          type="button"
          class="btn btn-sm btn-toggle"
          :disabled="!canvasShown"
          aria-label="Reset view"
          v-tooltip:left="'Reset view'"
          data-testid="plate-3d-reset"
          @click="resetView"
        >
          <BiHouse />
        </button>
        <span class="canvas-toolstrip-separator" aria-hidden="true"></span>
        <button
          type="button"
          class="btn btn-sm btn-toggle"
          :disabled="!canvasShown"
          :aria-pressed="viewMode === 'solid'"
          aria-label="Solid"
          v-tooltip:left="'Solid'"
          data-testid="plate-3d-solid"
          @click="viewMode = 'solid'"
        >
          <BiBoxFill />
        </button>
        <button
          type="button"
          class="btn btn-sm btn-toggle"
          :disabled="!canvasShown"
          :aria-pressed="viewMode === 'wireframe'"
          aria-label="Wireframe"
          v-tooltip:left="'Wireframe'"
          data-testid="plate-3d-wireframe"
          @click="viewMode = 'wireframe'"
        >
          <BiBox />
        </button>
        <span class="canvas-toolstrip-separator" aria-hidden="true"></span>
        <button
          type="button"
          class="btn btn-sm btn-toggle"
          :disabled="!canvasShown || !modelAvailability.available"
          :aria-pressed="modelsShown"
          aria-label="Switches &amp; stabilizers"
          aria-describedby="plate-3d-models-explanation"
          v-tooltip:left="modelsTooltip"
          data-testid="plate-3d-models-toggle"
          @click="modelsShown = !modelsShown"
        >
          <span
            v-if="modelsLoading"
            class="spinner-border spinner-border-sm"
            role="status"
            aria-label="Loading 3D models"
          ></span>
          <BiKeyboard v-else />
        </button>
        <span id="plate-3d-models-explanation" class="visually-hidden">{{ modelsTooltip }}</span>
        <PreviewFullscreenButton
          :expanded="expanded"
          data-testid="plate-3d-fullscreen"
          @toggle="$emit('toggleExpanded')"
        />
      </div>
    </div>

    <div class="canvas-status-bar">
      <span class="canvas-status-hint">
        <template v-if="canvasShown">{{ statusHint }}</template>
      </span>
      <span v-if="canvasShown" class="canvas-status-field" data-testid="plate-3d-size">
        <span class="canvas-status-label">size</span>{{ plateSize }}
      </span>
    </div>
  </div>
</template>

<style scoped>
.plate-3d-preview {
  position: relative;
  width: 100%;
  height: 100%;
  /* read for the scene's background */
  background: var(--bs-body-bg);
  overflow: hidden;
}

.preview-placeholder {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.875rem;
  color: var(--bs-secondary-color);
}

.three-canvas {
  display: block;
  width: 100%;
  height: 100%;
  cursor: grab;
}

.three-canvas.pan-ready {
  cursor: move;
}

.three-canvas:active {
  cursor: grabbing;
}
</style>
