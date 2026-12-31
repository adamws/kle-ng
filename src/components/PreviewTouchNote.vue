<!--
  PreviewTouchNote: shown over a preview for a moment when a finger scrolled the page from
  it, as embedded maps do (see useCanvasInput).
-->
<script setup lang="ts">
defineProps<{ show: boolean }>()
</script>

<template>
  <Transition name="touch-note">
    <div v-if="show" class="touch-note" role="status" data-testid="preview-touch-note">
      Use two fingers to move the view
    </div>
  </Transition>
</template>

<style scoped>
.touch-note {
  position: absolute;
  inset: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  text-align: center;
  color: #fff;
  background-color: rgba(0, 0, 0, 0.5);
  pointer-events: none;
}

.touch-note-enter-active,
.touch-note-leave-active {
  transition: opacity 0.2s ease;
}

.touch-note-enter-from,
.touch-note-leave-to {
  opacity: 0;
}
</style>
