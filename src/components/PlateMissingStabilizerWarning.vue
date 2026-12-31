<!--
  PlateMissingStabilizerWarning: some long keys got no stabilizer cutout, because the
  selected stabilizers are not made for their size (see low-profile-stabilizers.ts).
-->
<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { usePlateGeneratorStore } from '@/stores/plateGenerator'
import { getOptionName, getStabilizerOptions } from '@/utils/plate/cutout-generator'
import PlatePreviewNotice from './PlatePreviewNotice.vue'

const { generationState } = storeToRefs(usePlateGeneratorStore())

// all from the plate that is shown, the settings may be newer
const message = computed(() => {
  const components = generationState.value.result?.components
  if (!components?.unstabilizedKeySizes?.length) return null
  const sizes = components.unstabilizedKeySizes.map((size) => `${size}U`).join(', ')
  const name = getOptionName(getStabilizerOptions(), components.stabilizerType)
  return `Keys of ${sizes} get no stabilizer cutout: no ${name} stabilizers are known for them`
})
</script>

<template>
  <PlatePreviewNotice
    v-if="message"
    data-testid="plate-missing-stabilizer-warning"
    :message="message"
  />
</template>
