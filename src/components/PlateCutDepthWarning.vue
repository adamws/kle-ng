<!--
  PlateCutDepthWarning: the plate is too thick for its stabilizers, whose housings
  and wire need clearance pockets on the back. The button sets their depth.
-->
<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { usePlateGeneratorStore } from '@/stores/plateGenerator'
import PlatePreviewNotice from './PlatePreviewNotice.vue'

const plateStore = usePlateGeneratorStore()
const { settings, suggestedCutDepth } = storeToRefs(plateStore)

const message = computed(() =>
  settings.value.backsideDepth > 0
    ? `The stabilizer pockets are too shallow for a ${settings.value.thickness} mm plate`
    : `The stabilizers do not fit a ${settings.value.thickness} mm plate without pockets on its back`,
)
</script>

<template>
  <PlatePreviewNotice
    v-if="suggestedCutDepth !== null"
    data-testid="plate-cut-depth-warning"
    :message="message"
    :action="`Set Cut Depth to ${suggestedCutDepth} mm`"
    action-tooltip="Cut pockets into the back of the plate. Only in STL and JSCAD exports"
    action-test-id="plate-cut-depth-apply-btn"
    @apply="plateStore.applySuggestedCutDepth()"
  />
</template>
