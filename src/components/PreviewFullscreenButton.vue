<!--
  PreviewFullscreenButton: the last button in the view tools of a preview. It opens the
  preview over the whole page, and closes it again (see PreviewFullscreen).
-->
<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import BiArrowsFullscreen from 'bootstrap-icons/icons/arrows-fullscreen.svg'
import BiFullscreenExit from 'bootstrap-icons/icons/fullscreen-exit.svg'
import { vTooltip } from '@/directives/vTooltip'

const props = defineProps<{ expanded: boolean }>()
defineEmits<{ toggle: [] }>()

const button = ref<HTMLButtonElement>()
const label = computed(() => (props.expanded ? 'Exit fullscreen (Esc)' : 'Fullscreen'))

// the button moves with the preview, which takes the focus from it
watch(
  () => props.expanded,
  async () => {
    await nextTick()
    button.value?.focus({ preventScroll: true })
  },
)
</script>

<template>
  <!-- the key makes a new button, or the tooltip would stay where the old one was -->
  <button
    ref="button"
    :key="label"
    type="button"
    class="btn btn-sm btn-toggle fullscreen-btn"
    :aria-label="label"
    v-tooltip:left="label"
    @click="$emit('toggle')"
  >
    <BiFullscreenExit v-if="expanded" />
    <BiArrowsFullscreen v-else />
  </button>
</template>

<style scoped>
/* apart from the view tools, at the foot */
.fullscreen-btn {
  margin-top: auto;
}
</style>
