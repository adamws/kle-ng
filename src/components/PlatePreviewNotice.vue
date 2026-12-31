<!--
  PlatePreviewNotice: a warning over the bottom of the plate preview, like the PCB
  StalePresetBanner, with a button that fixes the problem.
-->
<script setup lang="ts">
import BiExclamationTriangle from 'bootstrap-icons/icons/exclamation-triangle.svg'
import { vTooltip } from '@/directives/vTooltip'

defineProps<{
  action: string
  actionTooltip: string
  actionTestId: string
}>()
defineEmits<{ apply: [] }>()
</script>

<template>
  <div class="alert alert-warning plate-notice" role="alert">
    <BiExclamationTriangle class="notice-icon" />
    <div class="notice-text"><slot /></div>
    <button
      type="button"
      class="btn btn-sm btn-outline-secondary"
      v-tooltip="actionTooltip"
      :data-testid="actionTestId"
      @click="$emit('apply')"
    >
      {{ action }}
    </button>
  </div>
</template>

<style scoped>
.plate-notice {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  align-self: stretch;
  padding: 0.25rem 0.375rem 0.25rem 0.5rem;
  margin: 0;
  font-size: 0.8125rem;
  box-shadow: 0 2px 8px rgb(0 0 0 / 0.15);
  pointer-events: auto;
}

.notice-icon {
  flex: none;
}

.notice-text {
  flex: 1;
}

.plate-notice .btn {
  flex: none;
  padding: 0.0625rem 0.5rem;
  font-size: 0.8125rem;
}

/* the button goes below the text, which would be a narrow and tall column beside it */
@container (max-width: 480px) {
  .plate-notice {
    flex-wrap: wrap;
    row-gap: 0.25rem;
  }

  .notice-text {
    flex-basis: calc(100% - 2rem);
  }

  .plate-notice .btn {
    margin-left: auto;
  }
}
</style>
