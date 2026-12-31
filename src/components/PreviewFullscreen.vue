<!--
  PreviewFullscreen: wraps a preview window and opens it over the whole page while the
  model is true (see PreviewFullscreenButton). The same elements move into a modal and
  back, so a canvas keeps its state, and a WebGL scene its context.
-->
<script setup lang="ts">
import { onUnmounted, watch } from 'vue'

defineOptions({ inheritAttrs: false })
defineProps<{ title: string }>()
const expanded = defineModel<boolean>({ required: true })

/** Esc closes it, unless the preview used the key, for example to end a route or a field. */
function closeOnEscape(event: KeyboardEvent) {
  if (event.key === 'Escape' && !event.defaultPrevented) expanded.value = false
}

function setPageLocked(locked: boolean) {
  document.body.classList.toggle('modal-open', locked)
  if (locked) document.addEventListener('keydown', closeOnEscape)
  else document.removeEventListener('keydown', closeOnEscape)
}

watch(expanded, setPageLocked)
onUnmounted(() => {
  if (expanded.value) setPageLocked(false)
})
</script>

<template>
  <Teleport to="body" :disabled="!expanded">
    <div
      v-bind="$attrs"
      :class="expanded ? 'modal fade show d-block preview-modal' : 'preview-part'"
      :role="expanded ? 'dialog' : undefined"
      :aria-modal="expanded || undefined"
      :aria-label="expanded ? title : undefined"
      @click.self="expanded = false"
    >
      <div :class="expanded ? 'modal-content preview-dialog' : 'preview-part'">
        <div v-if="expanded" class="modal-header">
          <h5 class="modal-title">{{ title }}</h5>
          <button
            type="button"
            class="btn-close"
            aria-label="Close"
            @click="expanded = false"
          ></button>
        </div>
        <div class="preview-part" :class="{ 'preview-dialog-body': expanded }">
          <slot />
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.preview-part {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
  width: 100%;
}

.preview-modal {
  background: rgba(0, 0, 0, 0.5);
}

.preview-dialog {
  width: calc(100vw - 2rem);
  height: calc(100vh - 2rem);
  margin: 1rem;
}

.preview-dialog-body {
  padding: 0.75rem;
}
</style>
