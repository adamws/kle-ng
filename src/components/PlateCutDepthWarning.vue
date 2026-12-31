<!--
  PlateCutDepthWarning: the plate is too thick for its stabilizers, whose housings
  and wire need clearance pockets on the back. The button sets their depth.
-->
<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { usePlateGeneratorStore } from '@/stores/plateGenerator'
import PlatePreviewNotice from './PlatePreviewNotice.vue'

const plateStore = usePlateGeneratorStore()
const { settings, suggestedCutDepth } = storeToRefs(plateStore)
</script>

<template>
  <PlatePreviewNotice
    v-if="suggestedCutDepth !== null"
    data-testid="plate-cut-depth-warning"
    :action="`Set Cut Depth to ${suggestedCutDepth} mm`"
    action-tooltip="Cut pockets into the back of the plate. Only in STL and JSCAD exports"
    action-test-id="plate-cut-depth-apply-btn"
    @apply="plateStore.applySuggestedCutDepth()"
  >
    <template v-if="settings.backsideDepth > 0">
      The stabilizer pockets are too shallow for a {{ settings.thickness }} mm plate
    </template>
    <template v-else>
      The stabilizers do not fit a {{ settings.thickness }} mm plate without pockets on its back
    </template>
  </PlatePreviewNotice>
</template>
