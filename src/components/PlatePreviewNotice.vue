<!--
  PlatePreviewNotice: a warning over the bottom of the plate preview, like the PCB
  StalePresetBanner, with a button that fixes the problem if there is a fix. It can be minimized to its
  icon, and stays so until it is clicked or the problem is gone.
-->
<script setup lang="ts">
import { nextTick, ref } from 'vue'
import BiDashLg from 'bootstrap-icons/icons/dash-lg.svg'
import BiExclamationTriangle from 'bootstrap-icons/icons/exclamation-triangle.svg'
import { vTooltip } from '@/directives/vTooltip'

defineProps<{
  message: string
  action?: string
  actionTooltip?: string
  actionTestId?: string
}>()
defineEmits<{ apply: [] }>()

const minimized = ref(false)
const toggleRef = ref<HTMLButtonElement>()

/** The button that undoes it takes the focus: the clicked one is gone. */
async function setMinimized(value: boolean) {
  minimized.value = value
  await nextTick()
  toggleRef.value?.focus({ preventScroll: true })
}
</script>

<template>
  <button
    v-if="minimized"
    ref="toggleRef"
    type="button"
    class="alert alert-warning plate-notice-minimized"
    :aria-label="`Show warning: ${message}`"
    v-tooltip:right="message"
    data-notice-expand
    @click="setMinimized(false)"
  >
    <BiExclamationTriangle />
  </button>
  <div v-else class="alert alert-warning plate-notice" role="alert">
    <BiExclamationTriangle class="notice-icon" />
    <div class="notice-text">{{ message }}</div>
    <button
      v-if="action"
      type="button"
      class="btn btn-sm btn-outline-secondary notice-action"
      v-tooltip="actionTooltip ?? ''"
      :data-testid="actionTestId"
      @click="$emit('apply')"
    >
      {{ action }}
    </button>
    <button
      ref="toggleRef"
      type="button"
      class="btn btn-sm notice-minimize"
      aria-label="Minimize warning"
      v-tooltip="'Minimize'"
      data-notice-minimize
      @click="setMinimized(true)"
    >
      <BiDashLg />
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

.plate-notice-minimized {
  display: flex;
  padding: 0.375rem 0.5rem;
  margin: 0;
  /* the icon stays where it is in the whole warning */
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

.plate-notice .notice-minimize {
  display: inline-flex;
  padding: 0.25rem;
  color: inherit;
}

.plate-notice .notice-minimize:hover {
  background-color: color-mix(in srgb, currentcolor 15%, transparent);
}

/* the button goes below the text, which would be a narrow and tall column beside it */
@container (max-width: 480px) {
  .plate-notice {
    flex-wrap: wrap;
    row-gap: 0.25rem;
  }

  .notice-text {
    flex-basis: calc(100% - 4rem);
  }

  .plate-notice .notice-action {
    order: 1;
    margin-left: auto;
  }
}
</style>
