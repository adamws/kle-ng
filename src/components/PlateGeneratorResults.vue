<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { usePlateGeneratorStore } from '@/stores/plateGenerator'
import { storeToRefs } from 'pinia'
import BiExclamationTriangle from 'bootstrap-icons/icons/exclamation-triangle.svg'
import BiInfoCircle from 'bootstrap-icons/icons/info-circle.svg'
import Plate3DPreview from './Plate3DPreview.vue'
import PlateJscadPreview from './PlateJscadPreview.vue'
import PlateCutDepthWarning from './PlateCutDepthWarning.vue'
import PlateMissingStabilizerWarning from './PlateMissingStabilizerWarning.vue'
import PlateSpacingWarning from './PlateSpacingWarning.vue'
import PlateSvgPreview from './PlateSvgPreview.vue'
import PreviewFullscreen from './PreviewFullscreen.vue'
import PlateStabilizerWarning from './PlateStabilizerWarning.vue'

const plateStore = usePlateGeneratorStore()
const { generationState } = storeToRefs(plateStore)

const activeTab = ref<'2d' | '3d' | 'jscad'>('2d')

// Expanded to the full page
const expanded = ref(false)

const isLoading = computed(
  () => generationState.value.status === 'loading' || generationState.value.status === 'generating',
)

const isSuccess = computed(() => generationState.value.status === 'success')

const isIdle = computed(() => generationState.value.status === 'idle')

const isRegenerating = computed(
  () => generationState.value.status === 'generating' && generationState.value.result != null,
)

/** In the page it is shown under the Generate button, which fullscreen covers. */
const fullscreenError = computed(() =>
  expanded.value && generationState.value.status === 'error' ? generationState.value.error : null,
)

const result = computed(() => generationState.value.result)

const showResults = computed(() => (isSuccess.value || isRegenerating.value) && result.value)

const hasJscad = computed(() => !!result.value?.jscadScript)

const tabs = computed(() => [
  { id: '2d' as const, label: '2D' },
  { id: '3d' as const, label: '3D' },
  ...(hasJscad.value ? [{ id: 'jscad' as const, label: 'JSCAD' }] : []),
])

// the script needs an outline
watch(hasJscad, (has) => {
  if (!has && activeTab.value === 'jscad') activeTab.value = '2d'
})
</script>

<template>
  <PreviewFullscreen v-model="expanded" title="Plate Preview" data-testid="plate-preview">
    <div class="plate-generator-results">
      <!-- Tab bar (only when results available) -->
      <div v-if="showResults" class="tab-bar" role="tablist" aria-label="Plate views">
        <button
          v-for="tab in tabs"
          :key="tab.id"
          type="button"
          class="tab-bar-item"
          :class="{ active: activeTab === tab.id }"
          role="tab"
          :aria-selected="activeTab === tab.id"
          :data-testid="`plate-results-tab-${tab.id}`"
          @click="activeTab = tab.id"
        >
          {{ tab.label }}
        </button>
      </div>

      <!-- Results shown when successful OR regenerating with previous result -->
      <div v-if="showResults" class="canvas-window">
        <PlateSvgPreview
          v-show="activeTab === '2d'"
          :svg="result!.svgPreview"
          :expanded="expanded"
          @toggle-expanded="expanded = !expanded"
        />
        <Plate3DPreview
          v-show="activeTab === '3d'"
          :stlData="result?.stlData"
          :components="result?.components"
          :visible="activeTab === '3d'"
          :expanded="expanded"
          @toggle-expanded="expanded = !expanded"
        />
        <PlateJscadPreview
          v-if="hasJscad"
          v-show="activeTab === 'jscad'"
          :jscadScript="result?.jscadScript"
          :expanded="expanded"
          @toggle-expanded="expanded = !expanded"
        />

        <div v-if="isRegenerating" class="canvas-note regenerating-note" role="status">
          <span class="spinner-border spinner-border-sm" aria-hidden="true"></span>
          Generating plate&hellip;
        </div>

        <!-- Over the bottom of the preview, so they never resize it -->
        <div class="canvas-notices">
          <PlateSpacingWarning />
          <PlateStabilizerWarning />
          <PlateMissingStabilizerWarning />
          <PlateCutDepthWarning />
        </div>
      </div>

      <!-- First run, no previous result -->
      <div v-else-if="isLoading" class="canvas-window window-message">
        <div class="spinner-border text-primary" role="status">
          <span class="visually-hidden">Loading...</span>
        </div>
        <p class="mt-2 mb-0">
          {{ generationState.status === 'loading' ? 'Loading library...' : 'Generating plate...' }}
        </p>
      </div>

      <!-- Failed in fullscreen -->
      <div
        v-else-if="fullscreenError"
        class="canvas-window window-message"
        role="alert"
        data-testid="plate-fullscreen-error"
      >
        <BiExclamationTriangle class="mb-2" />
        <p class="text-center mb-0">
          <strong>The plate could not be generated.</strong><br />{{ fullscreenError }}
        </p>
      </div>

      <!-- Idle State -->
      <div v-else-if="isIdle" class="canvas-window window-message" data-testid="plate-idle-message">
        <BiInfoCircle class="mb-2" />
        <p class="small text-center mb-0">
          Click "Generate" to create switch cutouts and outlines from your keyboard layout.
        </p>
      </div>
    </div>
  </PreviewFullscreen>
</template>

<style scoped>
.plate-generator-results {
  width: 100%;
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

/* Segmented tab bar matching PlateGeneratorPanel style */
.tab-bar {
  display: flex;
  background-color: var(--bs-secondary-bg);
  border-radius: 5px;
  padding: 3px;
  gap: 2px;
  margin-bottom: 8px;
  flex-shrink: 0;
  width: fit-content;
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

/* the three views share this layout: a canvas beside its tool strip, over a status bar */
.canvas-window :deep(.plate-view) {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
}

.canvas-window :deep(.plate-view-canvas) {
  position: relative;
  /* the rest of the card; 400 px where the card has no set height */
  flex: 1 1 400px;
  min-height: 250px;
  padding-right: var(--canvas-tools-width);
  overflow: hidden;
}

.canvas-notices {
  bottom: calc(var(--canvas-status-height) + 8px);
}

.regenerating-note {
  position: absolute;
  top: 8px;
  right: 8px;
  align-items: center;
  z-index: 20;
  pointer-events: none;
}

.window-message {
  align-items: center;
  justify-content: center;
  min-height: 250px;
  padding: 2rem;
  color: var(--bs-secondary-color);
}

.window-message > svg {
  width: 32px;
  height: 32px;
}
</style>
