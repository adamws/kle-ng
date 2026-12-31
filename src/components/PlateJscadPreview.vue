<script setup lang="ts">
import { computed, ref, watch, onMounted, onUnmounted } from 'vue'
import { getCodeMirror } from '@/utils/codemirror-loader'
import type { EditorView } from '@codemirror/view'
import BiClipboard from 'bootstrap-icons/icons/clipboard.svg'
import BiClipboardCheck from 'bootstrap-icons/icons/clipboard-check.svg'
import { vTooltip } from '@/directives/vTooltip'
import PreviewFullscreenButton from './PreviewFullscreenButton.vue'

const props = defineProps<{
  jscadScript: string | undefined
  expanded: boolean
}>()
defineEmits<{ toggleExpanded: [] }>()

const containerRef = ref<HTMLDivElement>()
const editorReady = ref(false)
const loadError = ref(false)
const copied = ref(false)

let editorView: EditorView | null = null
let themeObserver: MutationObserver | null = null
let copyTimeout: ReturnType<typeof setTimeout> | null = null

const lineCount = computed(() => props.jscadScript?.trimEnd().split('\n').length ?? 0)

function getTheme(): 'dark' | 'light' {
  return document.documentElement.getAttribute('data-bs-theme') === 'dark' ? 'dark' : 'light'
}

async function initEditor() {
  if (!containerRef.value || !props.jscadScript) return

  try {
    const cm = await getCodeMirror()
    if (!containerRef.value) return // component may have unmounted
    editorView = cm.createReadOnlyEditor(containerRef.value, props.jscadScript, getTheme())
    editorReady.value = true
  } catch (err) {
    console.error('Failed to load CodeMirror:', err)
    loadError.value = true
  }
}

onMounted(() => {
  initEditor()

  // Watch for theme changes (Bootstrap data-bs-theme attribute)
  themeObserver = new MutationObserver(() => {
    if (!editorView || !editorReady.value) return
    const content = editorView.state.doc.toString()
    editorView.destroy()
    editorView = null
    editorReady.value = false
    if (containerRef.value) containerRef.value.innerHTML = ''
    if (!containerRef.value) return
    getCodeMirror()
      .then((cm) => {
        if (!containerRef.value) return
        editorView = cm.createReadOnlyEditor(containerRef.value, content, getTheme())
        editorReady.value = true
      })
      .catch((err) => {
        console.error('Failed to rebuild editor on theme change:', err)
        loadError.value = true
      })
  })
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-bs-theme'],
  })
})

onUnmounted(() => {
  editorView?.destroy()
  editorView = null
  themeObserver?.disconnect()
  themeObserver = null
  if (copyTimeout !== null) clearTimeout(copyTimeout)
})

// Update editor content when jscadScript changes
watch(
  () => props.jscadScript,
  (newScript) => {
    if (!newScript) return
    if (editorView && editorReady.value) {
      getCodeMirror()
        .then((cm) => {
          if (editorView && newScript) cm.updateContent(editorView, newScript)
        })
        .catch((err) => console.error('Failed to update editor content:', err))
    } else if (!editorView && !loadError.value) {
      // Editor not yet created (e.g. prop arrived after mount but before async init completed,
      // or initEditor bailed because jscadScript was undefined at mount time)
      initEditor()
    }
  },
)

async function copyToClipboard() {
  if (!props.jscadScript) return
  try {
    await navigator.clipboard.writeText(props.jscadScript)
    copied.value = true
    if (copyTimeout !== null) clearTimeout(copyTimeout)
    copyTimeout = setTimeout(() => {
      copied.value = false
      copyTimeout = null
    }, 2000)
  } catch (err) {
    console.error('Failed to copy to clipboard:', err)
  }
}
</script>

<template>
  <div class="plate-view">
    <div class="plate-view-canvas">
      <div v-if="loadError" class="editor-placeholder error">
        <p class="text-muted small mb-0">Failed to load code editor.</p>
      </div>
      <div v-else-if="!editorReady" class="editor-placeholder">
        <p class="text-muted small mb-0">Loading editor...</p>
      </div>
      <div v-show="editorReady && !loadError" ref="containerRef" class="cm-container"></div>

      <div
        class="canvas-toolstrip canvas-toolstrip-right"
        role="toolbar"
        aria-label="Script"
        aria-orientation="vertical"
      >
        <button
          type="button"
          class="btn btn-sm btn-toggle"
          :class="{ 'text-success': copied }"
          :disabled="!jscadScript"
          aria-label="Copy to clipboard"
          v-tooltip:left="copied ? 'Copied!' : 'Copy to clipboard'"
          data-testid="plate-jscad-copy"
          @click="copyToClipboard"
        >
          <BiClipboardCheck v-if="copied" />
          <BiClipboard v-else />
        </button>
        <PreviewFullscreenButton
          :expanded="expanded"
          data-testid="plate-jscad-fullscreen"
          @toggle="$emit('toggleExpanded')"
        />
      </div>
    </div>

    <div class="canvas-status-bar">
      <span class="canvas-status-hint">JSCAD script · read only</span>
      <span class="canvas-status-field">
        <span class="canvas-status-label">lines</span>{{ lineCount }}
      </span>
    </div>
  </div>
</template>

<style scoped>
.editor-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  padding: 1rem;
}

.editor-placeholder.error {
  color: var(--bs-danger);
}

.cm-container {
  height: 100%;
  overflow: auto;
}

/* Override CodeMirror default height to fill container */
.cm-container :deep(.cm-editor) {
  height: 100%;
}

.cm-container :deep(.cm-scroller) {
  height: 100%;
  overflow: auto;
}
</style>
