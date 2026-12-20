import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { usePcbGeneratorStore } from '../pcbGenerator'
import { pcbApi, ApiError } from '@/utils/pcbApi'
import type { TaskStatusResponse, WorkerStatusResponse } from '@/types/pcb'
import { useToast } from '@/composables/useToast'
import { Key, Keyboard } from '@adamws/kle-serial'
import { clusterSymmetryAnnotationAlgorithm } from '@/utils/matrix-annotation'

// Mock the pcbApi module
vi.mock('@/utils/pcbApi', () => ({
  pcbApi: {
    submitTask: vi.fn(),
    getTaskStatus: vi.fn(),
    getTaskRenderAsBlobUrl: vi.fn(),
    getTaskResultUrl: vi.fn(),
    getWorkerStatus: vi.fn(),
    getTaskLogsWsUrl: vi.fn((taskId: string) => `ws://test/api/pcb/${taskId}/logs`),
  },
  ApiError: class ApiError extends Error {
    constructor(
      message: string,
      public userMessage: string,
      public status?: number,
    ) {
      super(message)
      this.name = 'ApiError'
    }
  },
}))

// Mock the keyboard store
const mockKeyboardStore = {
  getSerializedData: vi.fn(),
  isViaAnnotated: true,
  keys: [] as { x: number; y: number; labels?: string[]; ghost?: boolean; decal?: boolean }[],
}

vi.mock('@/stores/keyboard', () => ({
  useKeyboardStore: () => mockKeyboardStore,
}))

// Minimal controllable WebSocket mock. Tracks instances so tests can drive
// message/close/error events and assert on socket lifecycle.
class MockWebSocket {
  static instances: MockWebSocket[] = []
  static OPEN = 1
  static CLOSED = 3

  url: string
  readyState = MockWebSocket.OPEN
  onmessage: ((ev: { data: string }) => void) | null = null
  onclose: (() => void) | null = null
  onerror: (() => void) | null = null
  close = vi.fn(() => {
    this.readyState = MockWebSocket.CLOSED
  })

  constructor(url: string) {
    this.url = url
    MockWebSocket.instances.push(this)
  }

  emitMessage(data: unknown) {
    this.onmessage?.({ data: typeof data === 'string' ? data : JSON.stringify(data) })
  }

  emitClose() {
    this.readyState = MockWebSocket.CLOSED
    this.onclose?.()
  }
}

describe('pcbGenerator store', () => {
  let localStorageMock: { [key: string]: string }

  beforeEach(() => {
    setActivePinia(createPinia())

    // Mock localStorage
    localStorageMock = {}
    const storage = {
      getItem: vi.fn((key) => localStorageMock[key] || null),
      setItem: vi.fn((key, value) => {
        localStorageMock[key] = value
      }),
      removeItem: vi.fn((key) => {
        delete localStorageMock[key]
      }),
      clear: vi.fn(() => {
        localStorageMock = {}
      }),
      length: 0,
      key: vi.fn(),
    } as Storage
    Object.defineProperty(window, 'localStorage', { value: storage, configurable: true })

    // Reset mocks
    vi.clearAllMocks()
    vi.useFakeTimers()
    mockKeyboardStore.keys = [] // Reset keys for each test
    mockKeyboardStore.isViaAnnotated = true

    // Fresh WebSocket mock per test
    MockWebSocket.instances = []
    global.WebSocket = MockWebSocket as unknown as typeof WebSocket
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  describe('initialization', () => {
    it('should initialize with default settings', () => {
      const store = usePcbGeneratorStore()

      expect(store.settings).toEqual({
        switchFootprint: 'Switch_Keyboard_Cherry_MX:SW_Cherry_MX_PCB_{:.2f}u',
        stabilizerFootprint: 'Mounting_Keyboard_Stabilizer:Stabilizer_Cherry_MX_{:.2f}u',
        diodeFootprint: 'Diode_SMD:D_SOD-123F',
        routing: 'Full',
        switchRotation: 0,
        switchSide: 'FRONT',
        diodeRotation: 90,
        diodeSide: 'BACK',
        diodePositionX: 5.08,
        diodePositionY: 4,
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
      })
      expect(store.currentTaskId).toBeNull()
      expect(store.taskStatus).toBeNull()
      expect(store.renders).toEqual({
        front: null,
        back: null,
        schematics: [],
      })
    })

    it('should load settings from localStorage (grouped JSON format)', () => {
      const savedSettings = {
        switch: { footprint: 'Switch_Keyboard_Alps_Matias:SW_Alps_Matias_{:.2f}u' },
        diode: { footprint: 'Diode_SMD:D_SOD-123' },
        routing: 'Disabled',
      }
      localStorageMock['kle-ng-pcb-settings'] = JSON.stringify(savedSettings)

      const store = usePcbGeneratorStore()

      // Grouped fields deserialize on top of defaults for everything omitted
      expect(store.settings).toEqual({
        switchFootprint: 'Switch_Keyboard_Alps_Matias:SW_Alps_Matias_{:.2f}u',
        stabilizerFootprint: 'Mounting_Keyboard_Stabilizer:Stabilizer_Cherry_MX_{:.2f}u',
        diodeFootprint: 'Diode_SMD:D_SOD-123',
        routing: 'Disabled',
        switchRotation: 0,
        switchSide: 'FRONT',
        diodeRotation: 90,
        diodeSide: 'BACK',
        diodePositionX: 5.08,
        diodePositionY: 4.0,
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
      })
    })

    it('should reset to defaults when localStorage holds the old flat format', () => {
      // Old exports had a top-level `switchFootprint` key; these are rejected on load.
      localStorageMock['kle-ng-pcb-settings'] = JSON.stringify({
        switchFootprint: 'Switch_Keyboard_Alps_Matias:SW_Alps_Matias_{:.2f}u',
        routing: 'Disabled',
      })

      const store = usePcbGeneratorStore()

      expect(store.settings.switchFootprint).toBe(
        'Switch_Keyboard_Cherry_MX:SW_Cherry_MX_PCB_{:.2f}u',
      )
      expect(store.settings.routing).toBe('Full')
      expect(localStorage.removeItem).toHaveBeenCalledWith('kle-ng-pcb-settings')
    })

    it('should drop only an unreadable track preset from saved settings, with a warning', () => {
      localStorageMock['kle-ng-pcb-settings'] = JSON.stringify({
        routing: 'Switch-Diode only',
        tracks: { version: 2, items: [{ type: 'arc' }] },
      })

      const store = usePcbGeneratorStore()

      expect(store.settings.routing).toBe('Switch-Diode only')
      expect(store.settings.trackPreset).toBeUndefined()
      expect(localStorage.removeItem).not.toHaveBeenCalled()
      expect(useToast().toasts.value.map((t) => t.message)).toContain(
        "Track preset ignored: 'tracks.version' must be 1, got 2",
      )
    })

    it('should handle corrupted localStorage gracefully', () => {
      localStorageMock['kle-ng-pcb-settings'] = 'invalid json'

      const store = usePcbGeneratorStore()

      // Should fall back to defaults
      expect(store.settings.switchFootprint).toBe(
        'Switch_Keyboard_Cherry_MX:SW_Cherry_MX_PCB_{:.2f}u',
      )
    })
  })

  describe('settings persistence', () => {
    it('should save settings to localStorage when changed', async () => {
      const store = usePcbGeneratorStore()

      store.settings.routing = 'Switch-Diode only'

      // Wait for debounce (500ms)
      await vi.advanceTimersByTimeAsync(500)

      // Persisted in the grouped serializer format (pretty-printed)
      const saved = localStorageMock['kle-ng-pcb-settings']
      expect(saved).toBeDefined()
      const parsed = JSON.parse(saved as string)
      expect(parsed.routing).toBe('Switch-Diode only')
      expect(parsed.switch.footprint).toBe(store.settings.switchFootprint)
      // LED feature is off by default, so the led section is omitted
      expect(parsed.led).toBeUndefined()
    })

    it('should debounce settings saves', async () => {
      const store = usePcbGeneratorStore()

      store.settings.routing = 'Disabled'
      store.settings.routing = 'Full'
      store.settings.routing = 'Switch-Diode only'

      // Should not save yet
      expect(localStorage.setItem).not.toHaveBeenCalled()

      // Wait for debounce
      await vi.advanceTimersByTimeAsync(500)

      // Should only save once
      expect(localStorage.setItem).toHaveBeenCalledTimes(1)
    })
  })

  describe('applySettings', () => {
    it('should replace settings from grouped JSON, applying defaults for omitted fields', () => {
      const store = usePcbGeneratorStore()

      store.applySettings({
        switch: { footprint: 'Custom:SW', rotation: 90, side: 'BACK' },
        diode: { footprint: 'Diode_SMD:D_SOD-323', offsetX: 1, offsetY: 2 },
        routing: 'Disabled',
      })

      expect(store.settings.switchFootprint).toBe('Custom:SW')
      expect(store.settings.switchRotation).toBe(90)
      expect(store.settings.switchSide).toBe('BACK')
      expect(store.settings.diodeFootprint).toBe('Diode_SMD:D_SOD-323')
      expect(store.settings.diodePositionX).toBe(1)
      expect(store.settings.diodePositionY).toBe(2)
      expect(store.settings.routing).toBe('Disabled')
      // Omitted diode.rotation falls back to default
      expect(store.settings.diodeRotation).toBe(90)
    })

    it('should treat presence of the led section as enabling the LED feature', () => {
      const store = usePcbGeneratorStore()

      store.applySettings({
        led: {
          footprint: 'LED:X',
          offsetX: 3,
          capacitor: { footprint: 'Cap:Y', offsetY: 7 },
        },
      })

      expect(store.settings.createLedSchFile).toBe(true)
      expect(store.settings.skipLedDecoupling).toBe(false)
      expect(store.settings.ledFootprint).toBe('LED:X')
      expect(store.settings.ledPositionX).toBe(3)
      expect(store.settings.ledCapacitorFootprint).toBe('Cap:Y')
      expect(store.settings.ledCapacitorPositionY).toBe(7)
    })

    it('should skip decoupling when the led section has no capacitor', () => {
      const store = usePcbGeneratorStore()

      store.applySettings({ led: { footprint: 'LED:X' } })

      expect(store.settings.createLedSchFile).toBe(true)
      expect(store.settings.skipLedDecoupling).toBe(true)
    })

    it('should disable the LED feature when the led section is absent', () => {
      const store = usePcbGeneratorStore()
      store.settings.createLedSchFile = true

      store.applySettings({ routing: 'Full' })

      expect(store.settings.createLedSchFile).toBe(false)
    })
  })

  describe('getDefaultSettingsJson', () => {
    it('should give the defaults, which applySettings restores after edits', () => {
      localStorageMock['kle-ng-pcb-settings'] = JSON.stringify({
        switch: { footprint: 'Custom:SW', rotation: 90, side: 'BACK' },
        routing: 'Disabled',
      })
      const store = usePcbGeneratorStore()
      store.settings.trackPreset = { version: 1, items: [] }

      const defaults = store.getDefaultSettingsJson()
      expect(defaults.routing).toBe('Full')
      expect(defaults.switch?.side).toBe('FRONT')

      store.applySettings(defaults)

      expect(store.settings.switchFootprint).toBe(
        'Switch_Keyboard_Cherry_MX:SW_Cherry_MX_PCB_{:.2f}u',
      )
      expect(store.settings.switchSide).toBe('FRONT')
      expect(store.settings.routing).toBe('Full')
      expect(store.settings.trackPreset).toBeUndefined()
    })
  })

  describe('computed properties', () => {
    it('should compute isTaskActive correctly', () => {
      const store = usePcbGeneratorStore()

      expect(store.isTaskActive).toBe(false)

      store.taskStatus = {
        task_id: 'test-123',
        task_status: 'PENDING',
        task_result: {},
      }
      expect(store.isTaskActive).toBe(true)

      store.taskStatus.task_status = 'PROGRESS'
      expect(store.isTaskActive).toBe(true)

      store.taskStatus.task_status = 'SUCCESS'
      expect(store.isTaskActive).toBe(false)
    })

    it('should compute isTaskSuccess correctly', () => {
      const store = usePcbGeneratorStore()

      expect(store.isTaskSuccess).toBe(false)

      store.taskStatus = {
        task_id: 'test-123',
        task_status: 'SUCCESS',
        task_result: {},
      }
      expect(store.isTaskSuccess).toBe(true)
    })

    it('should compute isTaskFailed correctly', () => {
      const store = usePcbGeneratorStore()

      expect(store.isTaskFailed).toBe(false)

      store.taskStatus = {
        task_id: 'test-123',
        task_status: 'FAILURE',
        task_result: { error: 'Test error' },
      }
      expect(store.isTaskFailed).toBe(true)
    })

    it('should lock settings while a task or its result is shown, until resetTask', () => {
      const store = usePcbGeneratorStore()

      expect(store.isSettingsLocked).toBe(false)

      for (const task_status of ['PENDING', 'SUCCESS', 'FAILURE'] as const) {
        store.taskStatus = { task_id: 'test-123', task_status, task_result: {} }
        expect(store.isSettingsLocked).toBe(true)
      }

      store.resetTask()
      expect(store.isSettingsLocked).toBe(false)
    })

    it('should compute isBackendAvailable correctly', () => {
      const store = usePcbGeneratorStore()

      // Initially no worker status
      expect(store.isBackendAvailable).toBe(false)

      // Backend available with idle capacity
      store.workerStatus = {
        worker_processes: 4,
        total_capacity: 4,
        active_tasks: 2,
        idle_capacity: 2,
        workers: [],
      }
      expect(store.isBackendAvailable).toBe(true)

      // All workers busy
      store.workerStatus = {
        worker_processes: 4,
        total_capacity: 4,
        active_tasks: 4,
        idle_capacity: 0,
        workers: [],
      }
      expect(store.isBackendAvailable).toBe(false)

      // Backend offline
      store.workerStatus = null
      expect(store.isBackendAvailable).toBe(false)
    })
  })

  describe('startTask', () => {
    it('should submit task successfully', async () => {
      const store = usePcbGeneratorStore()
      const mockLayout = {
        meta: {},
        keys: [{ x: 0, y: 0 }],
      }
      mockKeyboardStore.getSerializedData.mockReturnValue(mockLayout)

      const mockResponse: TaskStatusResponse = {
        task_id: 'test-task-123',
        task_status: 'PENDING',
        task_result: {},
      }
      vi.mocked(pcbApi.submitTask).mockResolvedValue(mockResponse)

      await store.startTask()

      expect(pcbApi.submitTask).toHaveBeenCalledWith(
        {
          layout: mockLayout,
          settings: {
            switchFootprint: store.settings.switchFootprint,
            stabilizerFootprint: store.settings.stabilizerFootprint,
            diodeFootprint: store.settings.diodeFootprint,
            routing: store.settings.routing,
            switchRotation: store.settings.switchRotation,
            switchSide: store.settings.switchSide,
            diodeRotation: store.settings.diodeRotation,
            diodeSide: store.settings.diodeSide,
            diodePositionX: store.settings.diodePositionX,
            diodePositionY: store.settings.diodePositionY,
          },
        },
        expect.any(Object), // AbortController signal
      )
      expect(store.currentTaskId).toBe('test-task-123')
      expect(store.taskStatus).toEqual(mockResponse)
    })

    it('should send QMK layout variants as option,choice labels', async () => {
      const store = usePcbGeneratorStore()
      const qmkKey = (x: number, width: number, tag: string) => ({
        labels: ['3,5', '', '', '', '', '', '', '', '', tag],
        x,
        y: 0,
        width,
      })
      const layout = { meta: {}, keys: [qmkKey(5, 1, '0'), qmkKey(5, 2, '1')] }
      mockKeyboardStore.getSerializedData.mockReturnValue(layout)
      vi.mocked(pcbApi.submitTask).mockResolvedValue({
        task_id: 't',
        task_status: 'PENDING',
        task_result: {},
      })

      await store.startTask()

      const sent = vi.mocked(pcbApi.submitTask).mock.calls[0]![0].layout as typeof layout
      expect(sent.keys.map((k) => k.labels[8])).toEqual(['', '0,1'])
      // The editor's layout is not changed.
      expect(layout.keys[1]!.labels[8]).toBe('')
    })

    it('should omit LED fields when the LED chain is disabled', async () => {
      const store = usePcbGeneratorStore()
      mockKeyboardStore.getSerializedData.mockReturnValue({ meta: {}, keys: [{ x: 0, y: 0 }] })
      vi.mocked(pcbApi.submitTask).mockResolvedValue({
        task_id: 't',
        task_status: 'PENDING',
        task_result: {},
      })

      await store.startTask()

      const submitted = vi.mocked(pcbApi.submitTask).mock.calls[0]![0].settings
      expect(submitted.createLedSchFile).toBeUndefined()
      expect(submitted.ledFootprint).toBeUndefined()
      expect(submitted.ledCapacitorFootprint).toBeUndefined()
    })

    it('should include LED fields when the LED chain is enabled', async () => {
      const store = usePcbGeneratorStore()
      store.settings.createLedSchFile = true
      mockKeyboardStore.getSerializedData.mockReturnValue({ meta: {}, keys: [{ x: 0, y: 0 }] })
      vi.mocked(pcbApi.submitTask).mockResolvedValue({
        task_id: 't',
        task_status: 'PENDING',
        task_result: {},
      })

      await store.startTask()

      const submitted = vi.mocked(pcbApi.submitTask).mock.calls[0]![0].settings
      expect(submitted.createLedSchFile).toBe(true)
      expect(submitted.ledFootprint).toBe('LED_SMD:LED_SK6812MINI-E_3.2x2.8mm_P1.5mm_ReverseMount')
      expect(submitted.ledSide).toBe('BACK')
      expect(submitted.ledPositionY).toBe(5.25)
      // Decoupling on by default → capacitor fields present
      expect(submitted.ledCapacitorFootprint).toBe('Capacitor_SMD:C_0603_1608Metric')
      expect(submitted.ledCapacitorPositionX).toBe(5.5)
    })

    it('should omit capacitor fields when decoupling is skipped', async () => {
      const store = usePcbGeneratorStore()
      store.settings.createLedSchFile = true
      store.settings.skipLedDecoupling = true
      mockKeyboardStore.getSerializedData.mockReturnValue({ meta: {}, keys: [{ x: 0, y: 0 }] })
      vi.mocked(pcbApi.submitTask).mockResolvedValue({
        task_id: 't',
        task_status: 'PENDING',
        task_result: {},
      })

      await store.startTask()

      const submitted = vi.mocked(pcbApi.submitTask).mock.calls[0]![0].settings
      expect(submitted.createLedSchFile).toBe(true)
      expect(submitted.skipLedDecoupling).toBe(true)
      expect(submitted.ledFootprint).toBe('LED_SMD:LED_SK6812MINI-E_3.2x2.8mm_P1.5mm_ReverseMount')
      expect(submitted.ledCapacitorFootprint).toBeUndefined()
      expect(submitted.ledCapacitorPositionX).toBeUndefined()
    })

    it('should send the track preset in kbplacer format without basis', async () => {
      const store = usePcbGeneratorStore()
      store.settings.trackPreset = {
        version: 1,
        basis: { switchFootprint: 'SW_Cherry_MX_PCB_1.00u' },
        items: [
          {
            type: 'track',
            start: { x: 2.54, y: -5.08 },
            end: { x: 5.08, y: 2.6 },
            width: 0.25,
            layer: 'B.Cu',
          },
        ],
      }
      mockKeyboardStore.getSerializedData.mockReturnValue({ meta: {}, keys: [{ x: 0, y: 0 }] })
      vi.mocked(pcbApi.submitTask).mockResolvedValue({
        task_id: 't',
        task_status: 'PENDING',
        task_result: {},
      })

      await store.startTask()

      const submitted = vi.mocked(pcbApi.submitTask).mock.calls[0]![0].settings
      expect(submitted.trackPreset).toEqual({
        version: 1,
        items: [
          {
            type: 'track',
            start: { x_nm: 2540000, y_nm: -5080000 },
            end: { x_nm: 5080000, y_nm: 2600000 },
            width_nm: 250000,
            layer: 'B.Cu',
          },
        ],
      })
    })

    it('should omit the track preset when there is none or it is empty', async () => {
      const store = usePcbGeneratorStore()
      mockKeyboardStore.getSerializedData.mockReturnValue({ meta: {}, keys: [{ x: 0, y: 0 }] })
      vi.mocked(pcbApi.submitTask).mockResolvedValue({
        task_id: 't',
        task_status: 'PENDING',
        task_result: {},
      })

      await store.startTask()
      store.settings.trackPreset = { version: 1, items: [] }
      vi.useFakeTimers()
      vi.setSystemTime(Date.now() + 60_000) // past the submit cooldown
      await store.startTask()
      vi.useRealTimers()

      const calls = vi.mocked(pcbApi.submitTask).mock.calls
      expect(calls).toHaveLength(2)
      expect('trackPreset' in calls[0]![0].settings).toBe(false)
      expect('trackPreset' in calls[1]![0].settings).toBe(false)
    })

    it('should validate empty layout', async () => {
      const store = usePcbGeneratorStore()
      mockKeyboardStore.getSerializedData.mockReturnValue({
        meta: {},
        keys: [],
      })

      const error = await store.startTask().catch((e) => e)
      expect(error).toBeInstanceOf(ApiError)
      expect(error.userMessage).toContain('Layout is empty')
      expect(pcbApi.submitTask).not.toHaveBeenCalled()
    })

    it('should validate layout size exceeds limit', async () => {
      const store = usePcbGeneratorStore()
      const mockLayout = {
        meta: {},
        keys: Array(151).fill({ x: 0, y: 0 }),
      }
      mockKeyboardStore.getSerializedData.mockReturnValue(mockLayout)

      const error = await store.startTask().catch((e) => e)
      expect(error).toBeInstanceOf(ApiError)
      expect(error.userMessage).toContain('151 keys')
      expect(pcbApi.submitTask).not.toHaveBeenCalled()
    })

    it('should not count ghost keys towards the layout size limit', async () => {
      const store = usePcbGeneratorStore()
      const mockLayout = {
        meta: {},
        keys: [...Array(150).fill({ x: 0, y: 0 }), { x: 0, y: 0, ghost: true }],
      }
      mockKeyboardStore.getSerializedData.mockReturnValue(mockLayout)
      vi.mocked(pcbApi.submitTask).mockResolvedValue({
        task_id: 'task-ghost',
        task_status: 'PENDING',
        task_result: {},
      })

      await store.startTask()
      // Ghost keys are still sent, kbplacer ignores them itself
      expect(vi.mocked(pcbApi.submitTask).mock.calls[0]![0].layout).toBe(mockLayout)
    })

    it('should treat a layout of only ghost keys as empty', async () => {
      const store = usePcbGeneratorStore()
      mockKeyboardStore.getSerializedData.mockReturnValue({
        meta: {},
        keys: [{ x: 0, y: 0, ghost: true }],
      })

      const error = await store.startTask().catch((e) => e)
      expect(error).toBeInstanceOf(ApiError)
      expect(error.userMessage).toContain('Layout is empty')
      expect(pcbApi.submitTask).not.toHaveBeenCalled()
    })

    it('should enforce rate limiting', async () => {
      const store = usePcbGeneratorStore()
      const mockLayout = {
        meta: {},
        keys: [{ x: 0, y: 0 }],
      }
      mockKeyboardStore.getSerializedData.mockReturnValue(mockLayout)

      const mockResponse: TaskStatusResponse = {
        task_id: 'test-task-123',
        task_status: 'PENDING',
        task_result: {},
      }
      vi.mocked(pcbApi.submitTask).mockResolvedValue(mockResponse)

      // First submission should succeed
      await store.startTask()

      // Immediate second submission should fail
      const error = await store.startTask().catch((e) => e)
      expect(error).toBeInstanceOf(ApiError)
      expect(error.userMessage).toContain('wait')

      // After cooldown, should succeed again
      await vi.advanceTimersByTimeAsync(5001)
      vi.mocked(pcbApi.submitTask).mockResolvedValue({
        ...mockResponse,
        task_id: 'test-task-456',
      })
      await store.startTask()
      expect(store.currentTaskId).toBe('test-task-456')
    })

    it('should start polling after successful submission', async () => {
      const store = usePcbGeneratorStore()
      const mockLayout = {
        meta: {},
        keys: [{ x: 0, y: 0 }],
      }
      mockKeyboardStore.getSerializedData.mockReturnValue(mockLayout)

      const mockResponse: TaskStatusResponse = {
        task_id: 'test-task-123',
        task_status: 'PENDING',
        task_result: {},
      }
      vi.mocked(pcbApi.submitTask).mockResolvedValue(mockResponse)
      vi.mocked(pcbApi.getTaskStatus).mockResolvedValue(mockResponse)

      await store.startTask()

      expect(store.isPolling).toBe(true)

      // Polling should happen every 1 second
      await vi.advanceTimersByTimeAsync(1000)
      expect(pcbApi.getTaskStatus).toHaveBeenCalledWith('test-task-123', expect.any(Object))
    })
  })

  describe('automatic annotation', () => {
    const makeKey = (x: number, y: number, labels: Record<number, string> = {}) => {
      const key = new Key()
      key.x = x
      key.y = y
      for (const [i, label] of Object.entries(labels)) key.labels[Number(i)] = label
      return key
    }

    // An unannotated 2x2 block with legends; getSerializedData('internal')
    // returns a fresh copy of it, as the real store does.
    const useUnannotatedLayout = (keys: Key[]) => {
      mockKeyboardStore.isViaAnnotated = false
      mockKeyboardStore.getSerializedData.mockImplementation((format: string) => {
        const keyboard = new Keyboard()
        keyboard.keys = JSON.parse(JSON.stringify(keys))
        return format === 'internal' ? keyboard : { meta: {}, keys: keyboard.keys }
      })
      vi.mocked(pcbApi.submitTask).mockResolvedValue({
        task_id: 't',
        task_status: 'PENDING',
        task_result: {},
      })
    }

    const submittedLabels = (): string[][] => {
      const layout = vi.mocked(pcbApi.submitTask).mock.calls[0]![0].layout as {
        keys: { labels: string[] }[]
      }
      return layout.keys.map((k) => k.labels)
    }

    it('is enabled by default and persisted', async () => {
      const store = usePcbGeneratorStore()
      expect(store.annotateAutomatically).toBe(true)

      store.annotateAutomatically = false
      await vi.runAllTimersAsync()
      expect(localStorageMock['kle-ng-pcb-annotate-automatically']).toBe('false')

      setActivePinia(createPinia())
      expect(usePcbGeneratorStore().annotateAutomatically).toBe(false)
    })

    it('annotates a copy of an unannotated layout before submitting', async () => {
      const keys = [
        makeKey(0, 0, { 0: 'Q', 8: 'note' }),
        makeKey(1, 0, { 0: 'W', 4: 'e0' }),
        makeKey(0, 1, { 0: 'A' }),
        makeKey(1, 1, { 0: 'S', 8: '0,1' }),
      ]
      useUnannotatedLayout(keys)

      await usePcbGeneratorStore().startTask()

      const labels = submittedLabels()
      expect(labels.map((l) => l[0]).sort()).toEqual(['0,0', '0,1', '1,0', '1,1'])
      // Other labels are kept, apart from an invalid layout-option label
      expect(labels.find((l) => l[4] === 'e0')).toBeDefined()
      expect(labels.find((l) => l[8] === '0,1')).toBeDefined()
      expect(labels.some((l) => l[8] === 'note')).toBe(false)
      // The source layout is untouched
      expect(keys.map((k) => k.labels[0])).toEqual(['Q', 'W', 'A', 'S'])
    })

    it("uses the user's annotation when the layout is already annotated", async () => {
      const layout = { meta: {}, keys: [{ x: 0, y: 0, labels: ['5,7'] }] }
      mockKeyboardStore.getSerializedData.mockReturnValue(layout)
      vi.mocked(pcbApi.submitTask).mockResolvedValue({
        task_id: 't',
        task_status: 'PENDING',
        task_result: {},
      })

      await usePcbGeneratorStore().startTask()

      expect(mockKeyboardStore.getSerializedData).toHaveBeenCalledWith('kle-internal')
      expect(submittedLabels()).toEqual([['5,7']])
    })

    it('sends the layout as is when disabled', async () => {
      useUnannotatedLayout([makeKey(0, 0, { 0: 'Q' })])
      const store = usePcbGeneratorStore()
      store.annotateAutomatically = false

      await store.startTask()

      expect(mockKeyboardStore.getSerializedData).not.toHaveBeenCalledWith('internal')
      expect(submittedLabels()[0]![0]).toBe('Q')
    })

    it('fails when the automatic annotation leaves keys unassigned', async () => {
      useUnannotatedLayout([makeKey(0, 0), makeKey(1, 0)])
      vi.spyOn(clusterSymmetryAnnotationAlgorithm, 'annotate').mockReturnValue({
        assignments: [{ row: 0, col: 0 }, null],
        status: 'partial',
        warnings: [],
      })

      await expect(usePcbGeneratorStore().startTask()).rejects.toMatchObject({
        userMessage: expect.stringContaining('could not assign matrix coordinates to 1 key.'),
      })
      expect(pcbApi.submitTask).not.toHaveBeenCalled()
    })
  })

  describe('pollTaskStatus', () => {
    it('should poll task status', async () => {
      const store = usePcbGeneratorStore()
      store.currentTaskId = 'test-task-123'

      const mockResponse: TaskStatusResponse = {
        task_id: 'test-task-123',
        task_status: 'PROGRESS',
        task_result: {},
      }
      vi.mocked(pcbApi.getTaskStatus).mockResolvedValue(mockResponse)

      await store.pollTaskStatus()

      expect(store.taskStatus).toEqual(mockResponse)
      expect(pcbApi.getTaskStatus).toHaveBeenCalledWith('test-task-123', undefined)
    })

    it('should stop polling and fetch renders on SUCCESS', async () => {
      const store = usePcbGeneratorStore()
      store.currentTaskId = 'test-task-123'

      const mockResponse: TaskStatusResponse = {
        task_id: 'test-task-123',
        task_status: 'SUCCESS',
        task_result: {},
      }
      vi.mocked(pcbApi.getTaskStatus).mockResolvedValue(mockResponse)
      vi.mocked(pcbApi.getTaskRenderAsBlobUrl).mockResolvedValue('blob:mock-url')

      // Start polling first
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ;(store as any).pollingInterval = window.setInterval(() => {}, 1000)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ;(store as any).isPolling = true

      await store.pollTaskStatus()

      expect(store.taskStatus).toEqual(mockResponse)
      expect(store.isPolling).toBe(false)
      expect(pcbApi.getTaskRenderAsBlobUrl).toHaveBeenCalledTimes(3) // front, back, schematic
    })

    it('should stop polling on FAILURE', async () => {
      const store = usePcbGeneratorStore()
      store.currentTaskId = 'test-task-123'

      const mockResponse: TaskStatusResponse = {
        task_id: 'test-task-123',
        task_status: 'FAILURE',
        task_result: { error: 'Test error' },
      }
      vi.mocked(pcbApi.getTaskStatus).mockResolvedValue(mockResponse)

      // Start polling first
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ;(store as any).pollingInterval = window.setInterval(() => {}, 1000)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ;(store as any).isPolling = true

      await store.pollTaskStatus()

      expect(store.taskStatus).toEqual(mockResponse)
      expect(store.isPolling).toBe(false)
    })

    it('should stop polling after max failures', async () => {
      const store = usePcbGeneratorStore()
      store.currentTaskId = 'test-task-123'

      vi.mocked(pcbApi.getTaskStatus).mockRejectedValue(new Error('Network error'))

      // Start polling
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ;(store as any).pollingInterval = window.setInterval(() => {}, 1000)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ;(store as any).isPolling = true

      // Fail 5 times (MAX_POLL_FAILURES)
      for (let i = 0; i < 5; i++) {
        await store.pollTaskStatus()
      }

      expect(store.isPolling).toBe(false)
      expect(store.taskStatus?.task_status).toBe('FAILURE')
      expect(store.taskStatus?.task_result?.error).toContain('Lost connection')
    })
  })

  describe('fetchRenders', () => {
    it('should fetch the fixed set when no manifest is present', async () => {
      const store = usePcbGeneratorStore()
      store.currentTaskId = 'test-task-123'

      vi.mocked(pcbApi.getTaskRenderAsBlobUrl)
        .mockResolvedValueOnce('blob:front-url')
        .mockResolvedValueOnce('blob:back-url')
        .mockResolvedValueOnce('blob:schematic-url')

      await store.fetchRenders()

      expect(store.renders.front).toBe('blob:front-url')
      expect(store.renders.back).toBe('blob:back-url')
      expect(store.renders.schematics).toEqual([
        { name: 'schematic', sheet: '', label: 'Schematic', url: 'blob:schematic-url' },
      ])
      expect(pcbApi.getTaskRenderAsBlobUrl).toHaveBeenCalledTimes(3)
    })

    it('should fetch one schematic render per sheet from the manifest', async () => {
      const store = usePcbGeneratorStore()
      store.currentTaskId = 'test-task-123'
      store.taskStatus = {
        task_id: 'test-task-123',
        task_status: 'SUCCESS',
        task_result: {
          files: {
            archive: 'test-task-123.zip',
            renders: [
              { name: 'front', kind: 'pcb-front' },
              { name: 'back', kind: 'pcb-back' },
              { name: 'schematic', kind: 'schematic' },
              { name: 'schematic-key-matrix', kind: 'schematic', sheet: 'key-matrix' },
              { name: 'schematic-led-chain', kind: 'schematic', sheet: 'led-chain' },
            ],
          },
        },
      }

      vi.mocked(pcbApi.getTaskRenderAsBlobUrl).mockImplementation(
        async (_taskId, name) => `blob:${name}`,
      )

      await store.fetchRenders()

      expect(pcbApi.getTaskRenderAsBlobUrl).toHaveBeenCalledTimes(5)
      expect(store.renders.front).toBe('blob:front')
      expect(store.renders.back).toBe('blob:back')
      // Child sheets first (alphabetical), then the root sheet last; labels
      // humanized (LED preserved).
      expect(store.renders.schematics).toEqual([
        {
          name: 'schematic-key-matrix',
          sheet: 'key-matrix',
          label: 'Key Matrix',
          url: 'blob:schematic-key-matrix',
        },
        {
          name: 'schematic-led-chain',
          sheet: 'led-chain',
          label: 'LED Chain',
          url: 'blob:schematic-led-chain',
        },
        { name: 'schematic', sheet: '', label: 'Schematic', url: 'blob:schematic' },
      ])
    })

    it('should handle individual render failures', async () => {
      const store = usePcbGeneratorStore()
      store.currentTaskId = 'test-task-123'

      vi.mocked(pcbApi.getTaskRenderAsBlobUrl)
        .mockResolvedValueOnce('blob:front-url')
        .mockRejectedValueOnce(new Error('Failed to fetch back'))
        .mockResolvedValueOnce('blob:schematic-url')

      await store.fetchRenders()

      expect(store.renders.front).toBe('blob:front-url')
      expect(store.renders.back).toBeNull()
      expect(store.renders.schematics).toEqual([
        { name: 'schematic', sheet: '', label: 'Schematic', url: 'blob:schematic-url' },
      ])
    })

    it('should revoke old blob URLs', async () => {
      const store = usePcbGeneratorStore()
      store.currentTaskId = 'test-task-123'
      store.renders = {
        front: 'blob:old-front',
        back: 'blob:old-back',
        schematics: [
          { name: 'schematic', sheet: '', label: 'Schematic', url: 'blob:old-schematic' },
        ],
      }

      const revokeObjectURLSpy = vi.spyOn(URL, 'revokeObjectURL')

      vi.mocked(pcbApi.getTaskRenderAsBlobUrl)
        .mockResolvedValueOnce('blob:new-front')
        .mockResolvedValueOnce('blob:new-back')
        .mockResolvedValueOnce('blob:new-schematic')

      await store.fetchRenders()

      expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:old-front')
      expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:old-back')
      expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:old-schematic')

      revokeObjectURLSpy.mockRestore()
    })
  })

  describe('getResultDownloadUrl', () => {
    it('should return download URL', () => {
      const store = usePcbGeneratorStore()
      store.currentTaskId = 'test-task-123'

      const mockUrl = 'http://localhost:8080/api/pcb/test-task-123/result'
      vi.mocked(pcbApi.getTaskResultUrl).mockReturnValue(mockUrl)

      const url = store.getResultDownloadUrl()

      expect(url).toBe(mockUrl)
      expect(pcbApi.getTaskResultUrl).toHaveBeenCalledWith('test-task-123')
    })

    it('should return null when no task', () => {
      const store = usePcbGeneratorStore()
      store.currentTaskId = null

      const url = store.getResultDownloadUrl()

      expect(url).toBeNull()
    })
  })

  describe('fetchWorkerStatus', () => {
    it('should fetch worker status successfully', async () => {
      const store = usePcbGeneratorStore()

      const mockResponse: WorkerStatusResponse = {
        worker_processes: 4,
        total_capacity: 4,
        active_tasks: 1,
        idle_capacity: 3,
        workers: [],
      }
      vi.mocked(pcbApi.getWorkerStatus).mockResolvedValue(mockResponse)

      await store.fetchWorkerStatus()

      expect(store.workerStatus).toEqual(mockResponse)
    })

    it('should handle worker status fetch errors', async () => {
      const store = usePcbGeneratorStore()

      vi.mocked(pcbApi.getWorkerStatus).mockRejectedValue(new Error('Network error'))

      await store.fetchWorkerStatus()

      // Should not throw, just set error state
      expect(store.workerStatus).toBeNull()
      expect(store.workerStatusError).toBe('No online backend server found')
    })

    it('should handle ApiError with user message', async () => {
      const store = usePcbGeneratorStore()

      const apiError = new ApiError(
        'HTTP 500',
        'Server is experiencing issues. Please try again later.',
        500,
      )
      vi.mocked(pcbApi.getWorkerStatus).mockRejectedValue(apiError)

      await store.fetchWorkerStatus()

      expect(store.workerStatus).toBeNull()
      expect(store.workerStatusError).toBe('Server is experiencing issues. Please try again later.')
    })

    it('should clear error on successful fetch', async () => {
      const store = usePcbGeneratorStore()

      // First, set an error
      store.workerStatusError = 'Previous error'

      const mockResponse: WorkerStatusResponse = {
        worker_processes: 4,
        total_capacity: 4,
        active_tasks: 0,
        idle_capacity: 4,
        workers: [],
      }
      vi.mocked(pcbApi.getWorkerStatus).mockResolvedValue(mockResponse)

      await store.fetchWorkerStatus()

      expect(store.workerStatus).toEqual(mockResponse)
      expect(store.workerStatusError).toBeNull()
    })
  })

  describe('resetTask', () => {
    it('should reset all task state', () => {
      const store = usePcbGeneratorStore()
      store.currentTaskId = 'test-task-123'
      store.taskStatus = {
        task_id: 'test-task-123',
        task_status: 'SUCCESS',
        task_result: {},
      }
      store.renders = {
        front: 'blob:front',
        back: 'blob:back',
        schematics: [{ name: 'schematic', sheet: '', label: 'Schematic', url: 'blob:schematic' }],
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ;(store as any).pollingInterval = window.setInterval(() => {}, 1000)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ;(store as any).isPolling = true

      const revokeObjectURLSpy = vi.spyOn(URL, 'revokeObjectURL')

      store.resetTask()

      expect(store.currentTaskId).toBeNull()
      expect(store.taskStatus).toBeNull()
      expect(store.renders).toEqual({
        front: null,
        back: null,
        schematics: [],
      })
      expect(store.isPolling).toBe(false)
      expect(revokeObjectURLSpy).toHaveBeenCalledTimes(3)

      revokeObjectURLSpy.mockRestore()
    })

    it('should handle cleanup of abort controller', () => {
      const store = usePcbGeneratorStore()

      // Just verify resetTask doesn't throw when there's no abort controller
      expect(() => store.resetTask()).not.toThrow()
    })
  })

  describe('cleanup', () => {
    it('should reset all state', () => {
      const store = usePcbGeneratorStore()
      store.currentTaskId = 'test-task-123'
      store.renders = {
        front: 'blob:front',
        back: 'blob:back',
        schematics: [{ name: 'schematic', sheet: '', label: 'Schematic', url: 'blob:schematic' }],
      }

      store.cleanup()

      expect(store.currentTaskId).toBeNull()
      expect(store.renders).toEqual({
        front: null,
        back: null,
        schematics: [],
      })
    })
  })

  describe('build log stream', () => {
    it('should open a socket and push log lines to buildLogs', () => {
      const store = usePcbGeneratorStore()
      store.startLogStream('task-1')

      expect(MockWebSocket.instances).toHaveLength(1)
      expect(MockWebSocket.instances[0]!.url).toBe('ws://test/api/pcb/task-1/logs')
      expect(store.isLogStreamActive).toBe(true)

      const socket = MockWebSocket.instances[0]!
      socket.emitMessage({ ts: 1, source: 'worker', line: 'Generating KiCad PCB files' })
      socket.emitMessage({ source: 'kbplacer', line: 'Routing SW1 with D1' })

      expect(store.buildLogs).toHaveLength(2)
      expect(store.buildLogs[1]).toEqual({ source: 'kbplacer', line: 'Routing SW1 with D1' })
    })

    it('should close the socket and go inactive on an end frame, keeping logs', () => {
      const store = usePcbGeneratorStore()
      store.startLogStream('task-1')
      const socket = MockWebSocket.instances[0]!

      socket.emitMessage({ source: 'worker', line: 'Task completed successfully' })
      socket.emitMessage({ event: 'end', status: 'success' })

      expect(socket.close).toHaveBeenCalled()
      expect(store.isLogStreamActive).toBe(false)
      // Logs stay readable after the stream ends
      expect(store.buildLogs).toHaveLength(1)
    })

    it('should reconnect and clear buildLogs when the socket drops mid-build', () => {
      const store = usePcbGeneratorStore()
      // Make the task look active so reconnect logic engages.
      store.taskStatus = {
        task_id: 'task-1',
        task_status: 'PROGRESS',
        task_result: {},
      }

      store.startLogStream('task-1')
      const first = MockWebSocket.instances[0]!
      first.emitMessage({ source: 'kbplacer', line: 'partial line' })
      expect(store.buildLogs).toHaveLength(1)

      // Unexpected drop → should reconnect and clear logs (server replays).
      first.emitClose()

      expect(MockWebSocket.instances).toHaveLength(2)
      expect(store.buildLogs).toHaveLength(0)
      expect(store.isLogStreamActive).toBe(true)
    })

    it('should not reconnect after the task is no longer active', () => {
      const store = usePcbGeneratorStore()
      store.taskStatus = {
        task_id: 'task-1',
        task_status: 'FAILURE',
        task_result: {},
      }

      store.startLogStream('task-1')
      const socket = MockWebSocket.instances[0]!
      socket.emitClose()

      expect(MockWebSocket.instances).toHaveLength(1)
      expect(store.isLogStreamActive).toBe(false)
    })

    it('should clear logs and close the socket on resetTask', () => {
      const store = usePcbGeneratorStore()
      store.startLogStream('task-1')
      const socket = MockWebSocket.instances[0]!
      socket.emitMessage({ source: 'worker', line: 'hello' })

      store.resetTask()

      expect(socket.close).toHaveBeenCalled()
      expect(store.isLogStreamActive).toBe(false)
      expect(store.buildLogs).toHaveLength(0)
    })
  })
})
