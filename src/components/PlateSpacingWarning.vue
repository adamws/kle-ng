<!--
  PlateSpacingWarning: the key spacing is unusual for the selected switch cutout.
  The button changes it (undoable).
-->
<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { usePlateGeneratorStore } from '@/stores/plateGenerator'
import type { KeySpacing } from '@/utils/plate/switch-spacing'
import PlatePreviewNotice from './PlatePreviewNotice.vue'

const plateStore = usePlateGeneratorStore()
const { keySpacing, suggestedSpacing } = storeToRefs(plateStore)

const format = (spacing: KeySpacing) => `${spacing.x} × ${spacing.y} mm`
</script>

<template>
  <PlatePreviewNotice
    v-if="suggestedSpacing"
    data-testid="plate-spacing-warning"
    :action="`Use ${format(suggestedSpacing)}`"
    action-tooltip="Change the spacing in Keyboard Metadata"
    action-test-id="plate-spacing-apply-btn"
    @apply="plateStore.applySuggestedSpacing()"
  >
    Key spacing is {{ format(keySpacing) }}, but this switch typically uses
    {{ format(suggestedSpacing) }}
  </PlatePreviewNotice>
</template>
