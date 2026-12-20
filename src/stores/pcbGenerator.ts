import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'
import type {
  PcbSettings,
  PcbApiSettings,
  TaskStatusResponse,
  WorkerStatusResponse,
  RenderViews,
  RenderFile,
  SchematicView,
  BuildLogLine,
  BuildLogMessage,
} from '@/types/pcb'
import { pcbApi, ApiError } from '@/utils/pcbApi'
import {
  serializePcbSettings,
  deserializePcbSettings,
  type PcbSettingsJson,
} from '@/utils/pcb/pcb-settings-serializer'
import { validatePcbSettingsJson } from '@/utils/pcb/pcb-settings-validator'
import { applyViaEncoderSwitchMount } from '@/utils/pcb-encoder'
import { applyQmkLayoutOptions } from '@/utils/pcb/qmk-layout-options'
import { annotateMatrixAutomatically } from '@/utils/matrix-annotation'
import { getKleInternalFormatForExport } from '@/utils/serialization'
import { useKeyboardStore, type Keyboard } from '@/stores/keyboard'
import { useToast } from '@/composables/useToast'
import { trackPresetToWire } from '@/utils/pcb/track-preset'
import { setCustomBackendUrl, getDefaultBackendUrl } from '@/config/api'

// Default settings — single source of truth for the initial state and for
// merging with (potentially older) persisted settings on load.
const DEFAULT_SETTINGS: PcbSettings = {
  switchFootprint: 'Switch_Keyboard_Cherry_MX:SW_Cherry_MX_PCB_{:.2f}u',
  stabilizerFootprint: 'Mounting_Keyboard_Stabilizer:Stabilizer_Cherry_MX_{:.2f}u',
  diodeFootprint: 'Diode_SMD:D_SOD-123F',
  routing: 'Full',
  // Switch configuration
  switchRotation: 0,
  switchSide: 'FRONT',
  // Diode configuration
  diodeRotation: 90,
  diodeSide: 'BACK',
  diodePositionX: 5.08,
  diodePositionY: 4.0,
  // LED chain configuration (feature off by default)
  createLedSchFile: false,
  skipLedDecoupling: false,
  ledFootprint: 'LED_SMD:LED_SK6812MINI-E_3.2x2.8mm_P1.5mm_ReverseMount',
  ledCapacitorFootprint: 'Capacitor_SMD:C_0603_1608Metric',
  ledRotation: 0,
  ledSide: 'BACK',
  ledPositionX: 0,
  ledPositionY: 5.25,
  ledCapacitorRotation: 0,
  ledCapacitorSide: 'BACK',
  ledCapacitorPositionX: 5.5,
  ledCapacitorPositionY: 5.75,
}

const ANNOTATE_AUTOMATICALLY_KEY = 'kle-ng-pcb-annotate-automatically'

function loadAnnotateAutomatically(): boolean {
  try {
    return localStorage.getItem(ANNOTATE_AUTOMATICALLY_KEY) !== 'false'
  } catch {
    return true
  }
}

export const usePcbGeneratorStore = defineStore('pcbGenerator', () => {
  // Settings state (stored as numeric values)
  const settings = ref<PcbSettings>(structuredClone(DEFAULT_SETTINGS))

  // Annotate a not-yet-annotated layout automatically on Generate. A
  // client-side option, not part of the PCB settings sent to the backend.
  const annotateAutomatically = ref(loadAnnotateAutomatically())
  watch(annotateAutomatically, (value) => {
    try {
      localStorage.setItem(ANNOTATE_AUTOMATICALLY_KEY, String(value))
    } catch (error) {
      console.warn('Failed to save PCB annotation setting:', error)
    }
  })

  // Task state
  const currentTaskId = ref<string | null>(null)
  const taskStatus = ref<TaskStatusResponse | null>(null)
  const pollingInterval = ref<number | null>(null)
  const isPolling = ref(false)

  // Results state
  const renders = ref<RenderViews>({
    front: null,
    back: null,
    schematics: [],
  })

  // Download expiration tracking
  const downloadExpiresAt = ref<number | null>(null)
  const expirationTimerId = ref<number | null>(null)
  const countdownTimerId = ref<number | null>(null)
  const countdownTick = ref(0)

  // Worker state
  const workerStatus = ref<WorkerStatusResponse | null>(null)
  const workerStatusError = ref<string | null>(null)

  // Backend URL state (session-only, not persisted to localStorage)
  const customBackendUrl = ref<string | null>(null)

  // Computed: get effective backend URL (custom or default from env)
  const effectiveBackendUrl = computed(() => {
    return customBackendUrl.value !== null ? customBackendUrl.value : getDefaultBackendUrl()
  })

  // Rate limiting state
  const lastSubmitTime = ref<number | null>(null)
  const SUBMIT_COOLDOWN_MS = 5000

  // Polling state
  let pollFailureCount = 0
  const MAX_POLL_FAILURES = 5

  // Download timeout configuration
  const DOWNLOAD_TIMEOUT_MS = import.meta.env.VITE_DOWNLOAD_TIMEOUT_MS
    ? parseInt(import.meta.env.VITE_DOWNLOAD_TIMEOUT_MS)
    : 60 * 60 * 1000
  const COUNTDOWN_UPDATE_INTERVAL_MS = 1000

  // AbortController for request cancellation
  const abortController = ref<AbortController | null>(null)

  // Build log streaming state (WebSocket). The socket itself is module-scoped
  // (non-reactive) so Vue doesn't try to proxy the WebSocket instance.
  const buildLogs = ref<BuildLogLine[]>([])
  const isLogStreamActive = ref(false)
  let logSocket: WebSocket | null = null
  let logReconnectAttempts = 0
  const MAX_LOG_RECONNECTS = 3

  // Computed
  const isTaskActive = computed(
    () =>
      taskStatus.value?.task_status === 'PENDING' || taskStatus.value?.task_status === 'PROGRESS',
  )

  // Settings stay as they were submitted while a task or its result is shown,
  // the user starts a new task (resetTask) to edit them again.
  const isSettingsLocked = computed(() => taskStatus.value !== null)

  const isTaskSuccess = computed(() => taskStatus.value?.task_status === 'SUCCESS')

  const isTaskFailed = computed(() => taskStatus.value?.task_status === 'FAILURE')

  const isBackendAvailable = computed(() => {
    // Backend is available if we have worker status and at least one worker is idle
    return workerStatus.value !== null && workerStatus.value.idle_capacity > 0
  })

  const isDownloadAvailable = computed(() => {
    if (!isTaskSuccess.value || !downloadExpiresAt.value) return false
    return Date.now() < downloadExpiresAt.value
  })

  const downloadTimeRemaining = computed(() => {
    if (!downloadExpiresAt.value) return 0
    // Force dependency on countdownTick to trigger updates every second
    void countdownTick.value // Force Vue to track this dependency
    const remaining = downloadExpiresAt.value - Date.now()
    return Math.max(0, remaining)
  })

  const isDownloadExpired = computed(() => {
    if (!downloadExpiresAt.value) return false
    // Force dependency on countdownTick to trigger updates every second
    void countdownTick.value // Force Vue to track this dependency
    return Date.now() >= downloadExpiresAt.value
  })

  // Helper functions
  function canSubmitTask(): boolean {
    if (!lastSubmitTime.value) return true
    return Date.now() - lastSubmitTime.value > SUBMIT_COOLDOWN_MS
  }

  function startDownloadTimer() {
    // Clear any existing timers
    stopDownloadTimer()

    // Set expiration timestamp
    downloadExpiresAt.value = Date.now() + DOWNLOAD_TIMEOUT_MS

    // Start countdown interval for UI updates
    countdownTimerId.value = window.setInterval(() => {
      // Increment tick to trigger Vue reactivity for computed properties
      countdownTick.value++
    }, COUNTDOWN_UPDATE_INTERVAL_MS)

    // Set timeout for auto-reset when expired
    expirationTimerId.value = window.setTimeout(() => {
      handleDownloadExpired()
    }, DOWNLOAD_TIMEOUT_MS)
  }

  function stopDownloadTimer() {
    if (countdownTimerId.value !== null) {
      clearInterval(countdownTimerId.value)
      countdownTimerId.value = null
    }

    if (expirationTimerId.value !== null) {
      clearTimeout(expirationTimerId.value)
      expirationTimerId.value = null
    }

    downloadExpiresAt.value = null
    countdownTick.value = 0
  }

  function handleDownloadExpired() {
    const { showWarning } = useToast()

    showWarning(
      'The download link has expired. You can generate a new PCB to get a fresh download link.',
      'Download Expired',
      { duration: 8000 },
    )

    // Stop timer and invalidate download (keeps renders visible)
    stopDownloadTimer()
  }

  // The layout to send in kle-internal format. A layout the user has not
  // fully annotated gets automatic matrix coordinates when enabled; that runs
  // on a copy, the layout in the editor stays as it is.
  function getLayoutForTask() {
    const keyboardStore = useKeyboardStore()
    if (!annotateAutomatically.value || keyboardStore.isViaAnnotated) {
      return keyboardStore.getSerializedData('kle-internal')
    }
    const keyboard: Keyboard = keyboardStore.getSerializedData('internal')
    const error = annotateMatrixAutomatically(keyboard.keys)
    if (error) throw new ApiError('Validation error', error)
    return getKleInternalFormatForExport(keyboard)
  }

  // Actions
  async function startTask() {
    // Check rate limiting
    if (!canSubmitTask()) {
      const remainingTime = Math.ceil(
        (SUBMIT_COOLDOWN_MS - (Date.now() - lastSubmitTime.value!)) / 1000,
      )
      throw new ApiError(
        'Rate limit',
        `Please wait ${remainingTime} seconds before submitting another task`,
      )
    }

    try {
      // Cancel any existing request
      abortController.value?.abort()
      abortController.value = new AbortController()

      const layout = getLayoutForTask()

      // Validate layout size
      // kle-internal format returns: { meta: {...}, keys: [...] }
      // Ghost keys are not part of the switch matrix, so they do not count.
      const keys: { ghost?: boolean }[] = layout?.keys ?? []
      const keyCount = keys.filter((key) => !key.ghost).length

      if (keyCount === 0) {
        throw new ApiError('Validation error', 'Layout is empty. Please add keys to your layout.')
      }

      if (keyCount > 150) {
        throw new ApiError(
          'Validation error',
          `Layout has ${keyCount} keys. Layouts exceeding 150 keys are not supported.`,
        )
      }

      // Note: Matrix duplicate validation is handled at UI level (PcbGeneratorControls.vue)
      // The Generate button is disabled when invalid duplicates are detected

      // Convert settings to API format
      const apiSettings: PcbApiSettings = {
        switchFootprint: settings.value.switchFootprint,
        stabilizerFootprint: settings.value.stabilizerFootprint,
        diodeFootprint: settings.value.diodeFootprint,
        routing: settings.value.routing,
        // Switch configuration
        switchRotation: settings.value.switchRotation,
        switchSide: settings.value.switchSide,
        // Diode configuration
        diodeRotation: settings.value.diodeRotation,
        diodeSide: settings.value.diodeSide,
        diodePositionX: settings.value.diodePositionX,
        diodePositionY: settings.value.diodePositionY,
      }

      // LED chain fields are only sent when the feature is enabled. This mirrors
      // the backend contract (all LED fields optional, feature off unless
      // createLedSchFile is true) and avoids sending stale placement data.
      if (settings.value.createLedSchFile) {
        apiSettings.createLedSchFile = true
        apiSettings.skipLedDecoupling = settings.value.skipLedDecoupling
        apiSettings.ledFootprint = settings.value.ledFootprint
        apiSettings.ledRotation = settings.value.ledRotation
        apiSettings.ledSide = settings.value.ledSide
        apiSettings.ledPositionX = settings.value.ledPositionX
        apiSettings.ledPositionY = settings.value.ledPositionY

        // Decoupling capacitor placement is only relevant when not skipped.
        if (!settings.value.skipLedDecoupling) {
          apiSettings.ledCapacitorFootprint = settings.value.ledCapacitorFootprint
          apiSettings.ledCapacitorRotation = settings.value.ledCapacitorRotation
          apiSettings.ledCapacitorSide = settings.value.ledCapacitorSide
          apiSettings.ledCapacitorPositionX = settings.value.ledCapacitorPositionX
          apiSettings.ledCapacitorPositionY = settings.value.ledCapacitorPositionY
        }
      }

      // Track preset in kbplacer's format, without the editor's basis.
      const trackPreset = settings.value.trackPreset
      if (trackPreset && trackPreset.items.length > 0) {
        const { version, items } = trackPresetToWire(trackPreset)
        apiSettings.trackPreset = { version, items }
      }

      // Mark VIA-annotated rotary encoders with sm="rot_ec11" so the backend
      // places encoder footprints, and turn QMK layout membership (labels[9])
      // into the option,choice labels kbplacer reads, so the variants of a
      // multi-layout QMK import do not count as duplicate matrix positions.
      // Both operate on the serialized snapshot only, leaving the user's
      // layout untouched.
      const backendLayout = applyViaEncoderSwitchMount(applyQmkLayoutOptions(layout))

      const request = {
        layout: backendLayout,
        settings: apiSettings,
      }

      const response = await pcbApi.submitTask(request, abortController.value.signal)
      currentTaskId.value = response.task_id
      taskStatus.value = response
      lastSubmitTime.value = Date.now()

      // Reset polling failure count
      pollFailureCount = 0

      // Start polling and the live build-log stream (additive, independent
      // channel; a failure to connect never affects the task itself).
      startPolling()
      startLogStream(response.task_id)
    } catch (error) {
      console.error('Failed to start task:', error)
      throw error
    }
  }

  function startPolling() {
    if (pollingInterval.value) {
      clearInterval(pollingInterval.value)
    }

    isPolling.value = true

    pollingInterval.value = window.setInterval(async () => {
      await pollTaskStatus()
    }, 1000)
  }

  function stopPolling() {
    if (pollingInterval.value) {
      clearInterval(pollingInterval.value)
      pollingInterval.value = null
    }
    isPolling.value = false
  }

  async function pollTaskStatus() {
    if (!currentTaskId.value) return

    try {
      const response = await pcbApi.getTaskStatus(
        currentTaskId.value,
        abortController.value?.signal,
      )
      taskStatus.value = response

      // Reset failure count on success
      pollFailureCount = 0

      if (response.task_status === 'SUCCESS') {
        stopPolling()
        await fetchRenders()
        startDownloadTimer()
      } else if (response.task_status === 'FAILURE') {
        stopPolling()
      }
    } catch (error) {
      console.error('Failed to poll task status:', error)

      // Increment failure count
      pollFailureCount++

      // Stop polling after too many failures
      if (pollFailureCount >= MAX_POLL_FAILURES) {
        stopPolling()
        taskStatus.value = {
          task_id: currentTaskId.value!,
          task_status: 'FAILURE',
          task_result: {
            error: 'Lost connection to server after multiple failures. Please try again.',
          },
        }
      }
    }
  }

  // Historical fixed render set, used as a fallback when the backend response
  // does not include a file manifest (older backend).
  const FALLBACK_RENDERS: RenderFile[] = [
    { name: 'front', kind: 'pcb-front' },
    { name: 'back', kind: 'pcb-back' },
    { name: 'schematic', kind: 'schematic' },
  ]

  // Turn a schematic render into a human-friendly tab label. The root sheet is
  // just "Schematic"; child sheets are derived from their sheet name
  // (e.g. 'led-chain' -> 'LED Chain', 'key-matrix' -> 'Key Matrix').
  function schematicLabel(render: RenderFile): string {
    if (!render.sheet) return 'Schematic'
    return render.sheet
      .split('-')
      .map((word) =>
        word.toLowerCase() === 'led' ? 'LED' : word.charAt(0).toUpperCase() + word.slice(1),
      )
      .join(' ')
  }

  function revokeRenderUrls() {
    if (renders.value.front) URL.revokeObjectURL(renders.value.front)
    if (renders.value.back) URL.revokeObjectURL(renders.value.back)
    for (const schematic of renders.value.schematics) {
      if (schematic.url) URL.revokeObjectURL(schematic.url)
    }
  }

  async function fetchRenders() {
    if (!currentTaskId.value) return
    const taskId = currentTaskId.value
    const signal = abortController.value?.signal

    // Revoke old blob URLs to prevent memory leaks
    revokeRenderUrls()

    // Prefer the file manifest returned by the backend: it lists exactly which
    // renders exist, including one schematic per sheet for multi-sheet projects.
    // Fall back to the fixed set if an older backend omits it.
    const manifest = taskStatus.value?.task_result?.files?.renders
    const wanted = manifest && manifest.length > 0 ? manifest : FALLBACK_RENDERS

    // Fetch every advertised render as a blob URL, handling individual failures
    const results = await Promise.allSettled(
      wanted.map((render) => pcbApi.getTaskRenderAsBlobUrl(taskId, render.name, signal)),
    )

    let front: string | null = null
    let back: string | null = null
    const schematics: SchematicView[] = []

    wanted.forEach((render, index) => {
      const result = results[index]
      const url = result && result.status === 'fulfilled' ? result.value : null
      if (result && result.status === 'rejected') {
        console.error(`Failed to fetch ${render.name} render:`, result.reason)
      }

      if (render.kind === 'pcb-front') {
        front = url
      } else if (render.kind === 'pcb-back') {
        back = url
      } else if (render.kind === 'schematic') {
        schematics.push({
          name: render.name,
          sheet: render.sheet ?? '',
          label: schematicLabel(render),
          url,
        })
      }
    })

    // Order child sheets alphabetically, then the root ("Main") sheet last. For
    // the multi-sheet LED-chain layout this yields Key Matrix / LED Chain / Main.
    // Single-sheet projects only have the root, so ordering is a no-op there.
    schematics.sort((a, b) => {
      if ((a.sheet === '') !== (b.sheet === '')) return a.sheet === '' ? 1 : -1
      return a.label.localeCompare(b.label)
    })

    renders.value = { front, back, schematics }
  }

  function getResultDownloadUrl() {
    if (!currentTaskId.value) return null
    return pcbApi.getTaskResultUrl(currentTaskId.value)
  }

  async function fetchWorkerStatus() {
    try {
      const status = await pcbApi.getWorkerStatus()
      workerStatus.value = status
      workerStatusError.value = null
    } catch (error) {
      // Don't log to console - we handle this gracefully in the UI
      workerStatus.value = null
      if (error instanceof ApiError) {
        workerStatusError.value = error.userMessage
      } else {
        workerStatusError.value = 'No online backend server found'
      }
    }
  }

  // --- Build log streaming ------------------------------------------------

  // Open the WebSocket log stream for a task. The server replays the full
  // retained backfill from the start of the build, then live-tails, then sends
  // one terminal `end` frame. Because reconnects replay from the start, we clear
  // buildLogs on every (re)connect to avoid duplicating lines.
  function startLogStream(taskId: string) {
    // Tear down any previous socket without clobbering reconnect bookkeeping.
    closeLogSocket()
    logReconnectAttempts = 0
    openLogSocket(taskId)
  }

  function openLogSocket(taskId: string) {
    let socket: WebSocket
    try {
      socket = new WebSocket(pcbApi.getTaskLogsWsUrl(taskId))
    } catch (error) {
      console.error('Failed to open build log stream:', error)
      isLogStreamActive.value = false
      return
    }

    // Fresh (re)connect: server replays from the start, so start clean. Only
    // clear once the socket was actually constructed, so a throwing
    // constructor doesn't wipe already-visible logs.
    buildLogs.value = []

    logSocket = socket
    isLogStreamActive.value = true

    // A healthy (re)connection resets the reconnect budget, so the bound is on
    // consecutive failures rather than cumulative drops over a long build.
    socket.onopen = () => {
      if (socket === logSocket) logReconnectAttempts = 0
    }

    socket.onmessage = (event) => {
      let msg: BuildLogMessage
      try {
        msg = JSON.parse(event.data)
      } catch (error) {
        console.error('Failed to parse build log message:', error)
        return
      }

      if ('event' in msg && msg.event === 'end') {
        // Terminal frame — stop the stream but keep logs readable.
        stopLogStream()
        return
      }

      // Ignore anything that isn't a well-formed log line (e.g. an unknown
      // control frame) so we never render a blank/undefined row.
      if (typeof (msg as BuildLogLine).line !== 'string') return

      buildLogs.value.push(msg as BuildLogLine)
    }

    socket.onclose = () => handleLogSocketDrop(taskId, socket)
    socket.onerror = () => handleLogSocketDrop(taskId, socket)
  }

  // On an unexpected drop (not a clean `end`), reconnect a bounded number of
  // times while the task is still active. Each reconnect clears+refills.
  function handleLogSocketDrop(taskId: string, socket: WebSocket) {
    // Ignore stale sockets (superseded by a newer connection or clean shutdown).
    if (socket !== logSocket) return

    logSocket = null

    // If the stream was intentionally stopped or the task is no longer active,
    // don't reconnect.
    if (!isLogStreamActive.value || !isTaskActive.value) {
      isLogStreamActive.value = false
      return
    }

    if (logReconnectAttempts >= MAX_LOG_RECONNECTS) {
      isLogStreamActive.value = false
      return
    }

    logReconnectAttempts++
    openLogSocket(taskId)
  }

  // Detach handlers and close the current socket without touching reactive
  // state. Used internally before (re)connecting or during teardown.
  function closeLogSocket() {
    if (logSocket) {
      const socket = logSocket
      logSocket = null
      socket.onopen = null
      socket.onmessage = null
      socket.onclose = null
      socket.onerror = null
      try {
        socket.close()
      } catch {
        // ignore
      }
    }
  }

  // Stop the stream but keep buildLogs populated so the terminal stays readable
  // after SUCCESS/FAILURE.
  function stopLogStream() {
    closeLogSocket()
    isLogStreamActive.value = false
  }

  function resetTask() {
    stopPolling()
    stopLogStream()
    buildLogs.value = []
    stopDownloadTimer()

    // Cancel any in-flight requests
    abortController.value?.abort()
    abortController.value = null

    // Revoke blob URLs to prevent memory leaks
    revokeRenderUrls()

    // Reset state
    currentTaskId.value = null
    taskStatus.value = null
    renders.value = { front: null, back: null, schematics: [] }
    pollFailureCount = 0
  }

  // Cleanup function for component unmount
  function cleanup() {
    stopDownloadTimer()
    resetTask()
  }

  // Backend URL management
  function setBackendUrl(url: string) {
    customBackendUrl.value = url
    setCustomBackendUrl(url)
    // Reset worker status since backend may have changed
    workerStatus.value = null
    workerStatusError.value = null
  }

  function resetBackendUrl() {
    customBackendUrl.value = null
    setCustomBackendUrl(null)
    // Reset worker status since backend may have changed
    workerStatus.value = null
    workerStatusError.value = null
  }

  // Settings persistence
  function loadSettings() {
    const saved = localStorage.getItem('kle-ng-pcb-settings')
    if (!saved) return
    try {
      // An unreadable track preset (e.g. saved by a newer version) is dropped on
      // its own, keeping the rest of the settings.
      const result = validatePcbSettingsJson(saved, { dropInvalidTracks: true })
      if (!result.valid) {
        console.warn('PCB settings: invalid format, resetting to defaults:', result.error)
        localStorage.removeItem('kle-ng-pcb-settings')
        return
      }
      settings.value = deserializePcbSettings(result.json, DEFAULT_SETTINGS)
      const dropped = result.warnings.find((w) => w.startsWith('Track preset ignored'))
      if (dropped) {
        console.warn(`PCB settings: ${dropped}`)
        useToast().showWarning(dropped, 'PCB Generator')
      }
    } catch (error) {
      console.warn('Failed to load PCB settings:', error)
    }
  }

  function saveSettings() {
    localStorage.setItem(
      'kle-ng-pcb-settings',
      JSON.stringify(serializePcbSettings(settings.value), null, 2),
    )
  }

  function applySettings(json: PcbSettingsJson) {
    settings.value = deserializePcbSettings(json, DEFAULT_SETTINGS)
  }

  /** The default settings in the JSON format, e.g. to load them into the JSON editor. */
  function getDefaultSettingsJson(): PcbSettingsJson {
    return serializePcbSettings(DEFAULT_SETTINGS)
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

  // Load settings on store creation
  loadSettings()

  return {
    settings,
    annotateAutomatically,
    currentTaskId,
    taskStatus,
    renders,
    workerStatus,
    workerStatusError,
    customBackendUrl,
    effectiveBackendUrl,
    buildLogs,
    isLogStreamActive,
    isPolling,
    isTaskActive,
    isSettingsLocked,
    isTaskSuccess,
    isTaskFailed,
    isBackendAvailable,
    isDownloadAvailable,
    downloadTimeRemaining,
    isDownloadExpired,
    startTask,
    pollTaskStatus,
    fetchRenders,
    getResultDownloadUrl,
    fetchWorkerStatus,
    startLogStream,
    stopLogStream,
    resetTask,
    stopPolling,
    cleanup,
    setBackendUrl,
    resetBackendUrl,
    applySettings,
    getDefaultSettingsJson,
  }
})
