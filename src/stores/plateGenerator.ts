import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import type {
  PlateSettings,
  GenerationState,
  PlateGenerationResult,
  BacksideFeature,
} from '@/types/plate'
import {
  getCutoutGenerator,
  validateFilletRadius,
  getMaxStabilizerFilletRadius,
  validateStabilizerFilletRadius,
  validateCustomCutoutDimension,
} from '@/utils/plate/cutout-generator'
import { useKeyboardStore } from '@/stores/keyboard'
import { collapseViaLayout } from '@/utils/layout-options'
import type { PlateWorkerResponse } from '@/utils/plate/plate-worker'
import PlateWorker from '@/utils/plate/plate-worker?worker'
import {
  serializePlateSettings,
  deserializePlateSettings,
  type PlateSettingsJson,
} from '@/utils/plate/plate-settings-serializer'
import { validatePlateSettingsJson } from '@/utils/plate/plate-settings-validator'
import {
  DEFAULT_KEY_SPACING,
  getSuggestedSpacing,
  type KeySpacing,
} from '@/utils/plate/switch-spacing'
import { getSuggestedCutDepth } from '@/utils/plate/stabilizer-clearance'
import { getStabilizerMismatch } from '@/utils/plate/stabilizer-compatibility'
import { saveBlob } from '@/utils/download'
import { createZip } from '@/utils/zip'

const STORAGE_KEY = 'kle-ng-plate-settings'

/**
 * Default plate settings
 */
const defaultSettings: PlateSettings = {
  cutoutType: 'cherry-mx-basic',
  stabilizerType: 'mx-basic',
  filletRadius: 0,
  stabilizerFilletRadius: 0,
  sizeAdjust: 0,
  customCutoutWidth: 14,
  customCutoutHeight: 14,
  mergeCutouts: false,
  rotaryEncoderHandwired: false,
  thickness: 1.5,
  outline: {
    outlineType: 'rectangular' as const,
    marginTop: 5,
    marginBottom: 5,
    marginLeft: 5,
    marginRight: 5,
    tightMargin: 5,
    mergeWithCutouts: true,
    filletRadius: 1,
  },
  mountingHoles: {
    enabled: false,
    diameter: 3,
    edgeDistance: 3,
  },
  customHoles: {
    enabled: false,
    holes: [],
  },
  backsideFeatures: [{ type: 'cherry-mx-snap-notch', enabled: false } satisfies BacksideFeature],
  backsideDepth: 0,
}

export const usePlateGeneratorStore = defineStore('plateGenerator', () => {
  // Settings state. A deep copy: nested objects shared with the defaults would
  // be mutated through the ref, changing what later loads fall back to.
  const settings = ref<PlateSettings>(structuredClone(defaultSettings))

  // Auto-refresh state (persisted separately from plate settings)
  const autoRefresh = ref(false)

  // Generation state
  const generationState = ref<GenerationState>({
    status: 'idle',
    error: null,
    result: null,
  })

  /** Key spacing from the keyboard metadata, mm per U. */
  const keySpacing = computed<KeySpacing>(() => {
    const { metadata } = useKeyboardStore()
    return {
      x: metadata.spacing_x || DEFAULT_KEY_SPACING,
      y: metadata.spacing_y || DEFAULT_KEY_SPACING,
    }
  })

  /** Set when the key spacing is not common for the selected switch cutout. */
  const suggestedSpacing = computed(() =>
    getSuggestedSpacing(settings.value.cutoutType, keySpacing.value),
  )

  /** Set when the plate has cutouts for stabilizers that are not used with its switches. */
  const stabilizerMismatch = computed(() => {
    if (!generationState.value.result?.components?.stabilizers.length) return null
    return getStabilizerMismatch(settings.value.cutoutType, settings.value.stabilizerType)
  })

  /**
   * Set when the plate is too thick for its stabilizers and needs (deeper) clearance
   * pockets, mm. Thickness and cut depth only apply to a plate with an outline.
   */
  const suggestedCutDepth = computed(() => {
    const { outline, stabilizerType, thickness, backsideDepth } = settings.value
    const hasStabilizers = !!generationState.value.result?.components?.stabilizers.length
    if (!hasStabilizers || outline.outlineType === 'none') return null
    return getSuggestedCutDepth(stabilizerType, thickness, backsideDepth)
  })

  // Persistent worker instance (created lazily on first generate)
  let worker: Worker | null = null

  // Counter to ignore stale worker responses when a newer generation is in flight
  let generationId = 0

  // Cache of previously computed plate results, keyed by JSON-stringified options.
  // Cleared on layout change (requestRegenerate), so growth is naturally bounded.
  const cache = new Map<string, PlateGenerationResult>()

  // Flag to defer regeneration when a generation is already in-flight.
  // Multiple mid-flight setting changes collapse into a single deferred generation.
  let pendingRegeneration = false

  function getWorker(): Worker {
    if (!worker) {
      worker = new PlateWorker()
    }
    return worker
  }

  /**
   * Generate a plate from the current keyboard layout.
   * Dispatches work to a Web Worker so the main thread stays responsive.
   */
  function generatePlate(): void {
    const keyboardStore = useKeyboardStore()

    // Get spacing from keyboard metadata
    const { x: spacingX, y: spacingY } = keySpacing.value

    // Serialize options once — used as both cache key and worker payload.
    const optionsJson = JSON.stringify({
      cutoutType: settings.value.cutoutType,
      stabilizerType: settings.value.stabilizerType,
      filletRadius: settings.value.filletRadius,
      stabilizerFilletRadius: settings.value.stabilizerFilletRadius,
      sizeAdjust: settings.value.sizeAdjust,
      customCutoutWidth: settings.value.customCutoutWidth,
      customCutoutHeight: settings.value.customCutoutHeight,
      mergeCutouts: settings.value.mergeCutouts,
      rotaryEncoderHandwired: settings.value.rotaryEncoderHandwired,
      thickness: settings.value.thickness,
      outline: settings.value.outline,
      mountingHoles: settings.value.mountingHoles,
      customHoles: settings.value.customHoles,
      backsideFeatures: settings.value.backsideFeatures,
      backsideDepth: settings.value.backsideDepth,
      spacingX,
      spacingY,
    })

    // Check cache — return instantly on hit
    const cached = cache.get(optionsJson)
    if (cached) {
      ++generationId // invalidate any in-flight worker response
      generationState.value = {
        status: 'success',
        error: null,
        result: cached,
      }
      return
    }

    // If a generation is already in-flight, defer to avoid queueing
    // redundant work on the worker. The flag is checked on completion.
    if (generationState.value.status === 'generating') {
      pendingRegeneration = true
      return
    }

    // Preserve previous result so the UI can show it dimmed during regeneration
    const previousResult = generationState.value.result

    generationState.value = {
      status: 'generating',
      error: null,
      result: previousResult,
    }

    // Collapse VIA-annotated layouts into a superset physical layout (default keys
    // plus repositioned, de-duplicated alternatives) so the plate supports every
    // layout option — mirroring the PCB backend. Non-VIA layouts pass through
    // unchanged. See utils/layout-options.ts / docs/development/via-layout-collapsing.md.
    const sourceKeys = keyboardStore.isViaAnnotated
      ? collapseViaLayout(keyboardStore.keys)
      : keyboardStore.keys

    // Serialize reactive data to plain objects for postMessage.
    // JSON round-trip strips Vue Proxy wrappers that structuredClone cannot handle.
    const keys = JSON.parse(JSON.stringify(sourceKeys))
    const options = JSON.parse(optionsJson)

    const currentId = ++generationId
    const w = getWorker()

    w.onmessage = (event: MessageEvent<PlateWorkerResponse>) => {
      // Stale response (generationId was bumped by a cache hit or layout change).
      // Don't cache or display — but still check pendingRegeneration so a
      // deferred layout-change regeneration can proceed.
      if (currentId !== generationId) {
        if (pendingRegeneration) {
          pendingRegeneration = false
          generationState.value = {
            status: 'success',
            error: null,
            result: generationState.value.result,
          }
          generatePlate()
        }
        return
      }

      const data = event.data
      if (data.type === 'success') {
        cache.set(optionsJson, data.result)
        generationState.value = {
          status: 'success',
          error: null,
          result: data.result,
        }
      } else {
        generationState.value = {
          status: 'error',
          error: data.message,
          result: null,
        }
      }

      if (pendingRegeneration) {
        pendingRegeneration = false
        generatePlate()
      }
    }

    w.onerror = (event: ErrorEvent) => {
      if (currentId !== generationId) {
        if (pendingRegeneration) {
          pendingRegeneration = false
          generationState.value = {
            status: 'success',
            error: null,
            result: generationState.value.result,
          }
          generatePlate()
        }
        return
      }

      generationState.value = {
        status: 'error',
        error: event.message || 'An unexpected error occurred in the plate generation worker.',
        result: null,
      }

      if (pendingRegeneration) {
        pendingRegeneration = false
        generatePlate()
      }
    }

    w.postMessage({ keys, options })
  }

  /**
   * Reset generation state to idle
   */
  function resetGeneration(): void {
    generationState.value = {
      status: 'idle',
      error: null,
      result: null,
    }
  }

  /**
   * Download the generated SVG
   */
  function downloadSvg(): void {
    const result = generationState.value.result
    if (!result) return

    downloadFile(result.svgDownload, 'keyboard-plate.svg', 'image/svg+xml')
  }

  /**
   * Download the generated DXF
   */
  function downloadDxf(): void {
    const result = generationState.value.result
    if (!result) return

    downloadFile(result.dxfContent, 'keyboard-plate.dxf', 'application/dxf')
  }

  /**
   * Download the SVG: the merged file when the outline is merged with the cutouts,
   * otherwise the cutouts and the separate outline file as one zip.
   */
  function downloadAllSvg(): void {
    const result = generationState.value.result
    if (!result) return
    downloadCutoutsAndOutline(
      result.mergedSvgDownload ?? result.svgDownload,
      result.outlineSvgDownload,
      'svg',
      'image/svg+xml',
    )
  }

  /** Download the DXF, as `downloadAllSvg` does the SVG. */
  function downloadAllDxf(): void {
    const result = generationState.value.result
    if (!result) return
    downloadCutoutsAndOutline(
      result.mergedDxfContent ?? result.dxfContent,
      result.outlineDxfContent,
      'dxf',
      'application/dxf',
    )
  }

  /**
   * One file, or with a separate outline both in a zip: browsers block or drop the
   * second of two downloads started by one click (see saveBlob).
   */
  function downloadCutoutsAndOutline(
    cutouts: string,
    outline: string | undefined,
    extension: string,
    mimeType: string,
  ): void {
    if (outline === undefined) {
      downloadFile(cutouts, `keyboard-plate.${extension}`, mimeType)
      return
    }
    const zip = createZip([
      { name: `keyboard-plate.${extension}`, text: cutouts },
      { name: `keyboard-plate-outline.${extension}`, text: outline },
    ])
    saveBlob(new Blob([zip], { type: 'application/zip' }), `keyboard-plate-${extension}.zip`)
  }

  /**
   * Download the generated STL file
   */
  function downloadStl(): void {
    const data = generationState.value.result?.stlData
    if (!data) return
    downloadFile(data, 'keyboard-plate.stl', 'model/stl')
  }

  /**
   * Download the generated JSCAD script
   */
  function downloadJscad(): void {
    const script = generationState.value.result?.jscadScript
    if (!script) return
    downloadFile(script, 'keyboard-plate.jscad', 'text/plain')
  }

  function downloadFile(content: string, filename: string, mimeType: string): void {
    saveBlob(new Blob([content], { type: mimeType }), filename)
  }

  // Settings persistence
  function loadSettings(): void {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (!saved) return
    try {
      const result = validatePlateSettingsJson(saved)
      if (!result.valid) {
        console.warn('Plate settings: invalid format, resetting to defaults:', result.error)
        localStorage.removeItem(STORAGE_KEY)
        return
      }
      const loaded = deserializePlateSettings(result.json, defaultSettings)
      // larger radii used to be allowed, and would stop the plate from generating
      loaded.filletRadius = Math.min(
        loaded.filletRadius,
        getCutoutGenerator(
          loaded.cutoutType,
          loaded.customCutoutWidth,
          loaded.customCutoutHeight,
        ).getMaxFilletRadius(loaded.sizeAdjust),
      )
      loaded.stabilizerFilletRadius = Math.min(
        loaded.stabilizerFilletRadius,
        getMaxStabilizerFilletRadius(loaded.stabilizerType, loaded.sizeAdjust),
      )
      settings.value = loaded
    } catch (error) {
      console.warn('Failed to load plate settings:', error)
    }
  }

  function saveSettings(): void {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(serializePlateSettings(settings.value), null, 2),
    )
  }

  function applySettings(json: PlateSettingsJson): void {
    settings.value = deserializePlateSettings(json, defaultSettings)
  }

  /** The default settings in the JSON format, e.g. to load them into the JSON editor. */
  function getDefaultSettingsJson(): PlateSettingsJson {
    return serializePlateSettings(defaultSettings)
  }

  // Manual debounce helper
  function useDebounceFn<T extends (...args: unknown[]) => unknown>(fn: T, delay: number) {
    let timeoutId: number | null = null
    return (...args: Parameters<T>) => {
      if (timeoutId) clearTimeout(timeoutId)
      timeoutId = window.setTimeout(() => fn(...args), delay)
    }
  }

  // Watch settings for changes with debouncing (500ms) to prevent excessive writes
  const debouncedSave = useDebounceFn(saveSettings, 500)
  watch(settings, debouncedSave, { deep: true })

  /**
   * Check whether all settings are valid for regeneration.
   */
  function hasSettingsErrors(): boolean {
    const s = settings.value
    const cw = s.customCutoutWidth
    const ch = s.customCutoutHeight
    if (validateFilletRadius(s.cutoutType, s.filletRadius, cw, ch, s.sizeAdjust)) return true
    if (validateStabilizerFilletRadius(s.stabilizerType, s.stabilizerFilletRadius, s.sizeAdjust))
      return true
    if (s.cutoutType === 'custom-rectangle') {
      if (validateCustomCutoutDimension(cw, 'width')) return true
      if (validateCustomCutoutDimension(ch, 'height')) return true
    }
    return false
  }

  // Auto-refresh: regenerate plate when cutout settings change (only if already generated)
  const debouncedRegenerate = useDebounceFn(() => {
    const status = generationState.value.status
    if ((status === 'success' || status === 'generating') && !hasSettingsErrors()) {
      generatePlate()
    }
  }, 300)
  watch(settings, debouncedRegenerate, { deep: true })

  // Persist autoRefresh changes and trigger generation when enabled
  watch(autoRefresh, (enabled) => {
    debouncedSave()
    if (enabled && generationState.value.status !== 'success' && !hasSettingsErrors()) {
      generatePlate()
    }
  })

  /** Change the keyboard metadata to the suggested spacing, as one undo step. */
  function applySuggestedSpacing(): void {
    const suggested = suggestedSpacing.value
    if (!suggested) return
    const keyboardStore = useKeyboardStore()
    // The default is stored as unset, like the metadata panel does
    const toMetadata = (value: number) => (value === DEFAULT_KEY_SPACING ? undefined : value)
    Object.assign(keyboardStore.metadata, {
      spacing_x: toMetadata(suggested.x),
      spacing_y: toMetadata(suggested.y),
    })
    keyboardStore.saveState()
    // saveState only regenerates with auto refresh on, and the shown plate is now outdated
    if (generationState.value.result && !hasSettingsErrors()) generatePlate()
  }

  /** Select stabilizers used with the switch; the settings watcher updates the plate. */
  function applySuggestedStabilizer(): void {
    if (!stabilizerMismatch.value) return
    const type = stabilizerMismatch.value.suggested
    settings.value.stabilizerType = type
    // a radius above the limit of the new cutout would stop the plate from updating
    settings.value.stabilizerFilletRadius = Math.min(
      settings.value.stabilizerFilletRadius,
      getMaxStabilizerFilletRadius(type, settings.value.sizeAdjust),
    )
  }

  /** Deepen the back pockets as suggested; the settings watcher updates the plate. */
  function applySuggestedCutDepth(): void {
    if (suggestedCutDepth.value !== null) settings.value.backsideDepth = suggestedCutDepth.value
  }

  function clearCache(): void {
    cache.clear()
  }

  /**
   * Called by the keyboard store when the layout changes (saveState, undo, redo).
   * Clears the cache immediately (layout changed, all cached results are stale),
   * then debounces the actual regeneration.
   */
  const debouncedLayoutRegenerate = useDebounceFn(() => {
    if (autoRefresh.value && !hasSettingsErrors()) {
      generatePlate()
    }
  }, 500)

  function requestRegenerate(): void {
    clearCache()
    if (generationState.value.status === 'generating') {
      ++generationId // mark in-flight result as stale (layout changed)
      pendingRegeneration = true
    }
    debouncedLayoutRegenerate()
  }

  // Load settings on store creation
  loadSettings()

  return {
    settings,
    autoRefresh,
    generationState,
    keySpacing,
    suggestedSpacing,
    applySuggestedSpacing,
    stabilizerMismatch,
    applySuggestedStabilizer,
    suggestedCutDepth,
    applySuggestedCutDepth,
    generatePlate,
    resetGeneration,
    requestRegenerate,
    applySettings,
    getDefaultSettingsJson,
    downloadSvg,
    downloadDxf,
    downloadAllSvg,
    downloadAllDxf,
    downloadStl,
    downloadJscad,
  }
})
