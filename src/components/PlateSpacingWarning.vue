<!--
  PlateSpacingWarning (an overlay on the plate preview, like the PCB StalePresetBanner): the key
  spacing is unusual for the selected switch cutout. The button changes it (undoable).
-->
<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { usePlateGeneratorStore } from '@/stores/plateGenerator'
import type { KeySpacing } from '@/utils/plate/switch-spacing'
import BiExclamationTriangle from 'bootstrap-icons/icons/exclamation-triangle.svg'
import { vTooltip } from '@/directives/vTooltip'

const plateStore = usePlateGeneratorStore()
const { keySpacing, suggestedSpacing } = storeToRefs(plateStore)

const format = (spacing: KeySpacing) => `${spacing.x} × ${spacing.y} mm`
</script>

<template>
  <div
    v-if="suggestedSpacing"
    class="alert alert-warning spacing-warning"
    role="alert"
    data-testid="plate-spacing-warning"
  >
    <BiExclamationTriangle class="spacing-icon" />
    <div class="spacing-text">
      Key spacing is {{ format(keySpacing) }}, but this switch typically uses
      {{ format(suggestedSpacing) }}
    </div>
    <button
      type="button"
      class="btn btn-sm btn-outline-secondary"
      v-tooltip="'Change the spacing in Keyboard Metadata'"
      data-testid="plate-spacing-apply-btn"
      @click="plateStore.applySuggestedSpacing()"
    >
      Use {{ format(suggestedSpacing) }}
    </button>
  </div>
</template>

<style scoped>
.spacing-warning {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.25rem 0.375rem 0.25rem 0.5rem;
  margin: 0;
  font-size: 0.8125rem;
  box-shadow: 0 2px 8px rgb(0 0 0 / 0.15);
}

.spacing-icon {
  flex: none;
}

.spacing-text {
  flex: 1;
}

.spacing-warning .btn {
  flex: none;
  padding: 0.0625rem 0.5rem;
  font-size: 0.8125rem;
}
</style>
