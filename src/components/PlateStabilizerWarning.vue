<!--
  PlateStabilizerWarning: the stabilizer cutouts are for stabilizers that are not used
  with the selected switch. The button selects ones that are.
-->
<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { usePlateGeneratorStore } from '@/stores/plateGenerator'
import {
  getCutoutOptions,
  getOptionName,
  getStabilizerOptions,
} from '@/utils/plate/cutout-generator'
import type { StabilizerType } from '@/types/plate'
import PlatePreviewNotice from './PlatePreviewNotice.vue'

const plateStore = usePlateGeneratorStore()
const { settings, stabilizerMismatch } = storeToRefs(plateStore)

const switchName = computed(() => getOptionName(getCutoutOptions(), settings.value.cutoutType))
const stabilizerName = (type: StabilizerType) => getOptionName(getStabilizerOptions(), type)

const message = computed(() => {
  const reason =
    stabilizerMismatch.value?.reason === 'keycaps' ? 'no common keycap' : 'different height'
  return `${stabilizerName(settings.value.stabilizerType)} stabilizers are unusual with ${switchName.value} switches (${reason})`
})
</script>

<template>
  <PlatePreviewNotice
    v-if="stabilizerMismatch"
    data-testid="plate-stabilizer-warning"
    :message="message"
    :action="`Use ${stabilizerName(stabilizerMismatch.suggested)}`"
    action-tooltip="Change the Stabilizer Cutout Type"
    action-test-id="plate-stabilizer-apply-btn"
    @apply="plateStore.applySuggestedStabilizer()"
  />
</template>
