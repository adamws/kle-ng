/**
 * Centralized selectors for UI elements
 *
 * This file contains all selectors used in tests. When the UI changes,
 * update selectors here rather than in individual tests.
 */

export const SELECTORS = {
  /**
   * Canvas toolbar buttons
   */
  TOOLBAR: {
    ADD_KEY: '[data-testid="toolbar-add-key"]',
    DELETE_KEYS: '[data-testid="toolbar-delete-keys"]',
    UNDO: '[data-testid="toolbar-undo"]',
    REDO: '[data-testid="toolbar-redo"]',
    ROTATE_SELECTION: '[data-testid="toolbar-rotate-selection"]',
    MIRROR_VERTICAL: '[data-testid="toolbar-mirror-vertical"]',
    MOVE_EXACTLY: '[data-testid="toolbar-move-exactly"]',
  },

  /**
   * Status counters
   */
  COUNTERS: {
    KEYS: '[data-testid="counter-keys"]',
    SELECTED: '[data-testid="counter-selected"]',
  },

  /**
   * Canvas and rendering
   */
  CANVAS: {
    MAIN: '[data-testid="canvas-main"]',
    TOOLBAR: '[data-testid="canvas-toolbar"]',
  },

  /**
   * Panels and sidebars
   */
  PANELS: {
    PROPERTIES: '[data-testid="panel-properties"]',
    TOOLBAR_CONTAINER: '[data-testid="panel-toolbar-container"]',
  },

  /**
   * Key label inputs (9-grid layout)
   */
  LABELS: {
    GRID: '[data-testid="labels-grid"]',
    INPUT: '[data-testid="labels-grid"] .form-control',
  },

  /**
   * Import/Export
   */
  IMPORT_EXPORT: {
    IMPORT_BUTTON: '[data-testid="button-import"]',
    EXPORT_BUTTON: '[data-testid="button-export"]',
    FROM_FILE: '[data-testid="import-from-file"]',
    DOWNLOAD_JSON: '[data-testid="export-download-json"]',
    DOWNLOAD_PNG: '[data-testid="export-download-png"]',
  },

  /**
   * Hover preview pane in the QMK/VIA import modals
   */
  LAYOUT_PREVIEW: {
    PANE: '[data-testid="layout-preview-pane"]',
    IDLE: '[data-testid="layout-preview-idle"]',
    LOADING: '[data-testid="layout-preview-loading"]',
    PROGRESS: '[data-testid="layout-preview-progress"]',
    ERROR: '[data-testid="layout-preview-error"]',
    TOO_LARGE: '[data-testid="layout-preview-too-large"]',
    PINNED: '[data-testid="layout-preview-pinned"]',
    VARIANT_PREV: '[data-testid="layout-preview-variant-prev"]',
    VARIANT_NEXT: '[data-testid="layout-preview-variant-next"]',
  },

  /**
   * Modals and dialogs
   */
  MODALS: {
    ROTATION_PANEL: '[data-testid="modal-rotation-panel"]',
    ROTATION_INFO: '[data-testid="modal-rotation-info"]',
    MATRIX_MODAL: '[data-testid="modal-matrix"]',
    COLOR_PICKER_POPUP: '[data-testid="modal-color-picker"]',
  },

  /**
   * Theme switching
   */
  /**
   * Theme switching. The theme picker lives inside the account menu, so these point
   * at that menu rather than a dedicated toggle.
   */
  THEME: {
    TOGGLE_BUTTON: '[data-testid="user-menu-button"]',
    DROPDOWN_MENU: '[data-testid="user-menu-dropdown"]',
  },

  /**
   * Miscellaneous
   */
  MISC: {
    UNSAVED_INDICATOR: '[data-testid="unsaved-changes-indicator"]',
  },

  /**
   * Presets, which live on two surfaces: a curated shortlist inside the Import
   * dropdown, and the whole library in the "From Preset" modal.
   */
  PRESET: {
    DROPDOWN: '.import-menu',
    SELECT_BUTTON: '[data-testid="button-import"]',
    /** One of the curated presets listed directly in the Import menu */
    DROPDOWN_ITEM: '[data-testid="import-from-preset"] .dropdown-item',
    /** The Import menu entry that opens the full library */
    BROWSE_ITEM: '[data-testid="import-from-preset-browse"]',
    MODAL: '[data-testid="modal-preset-import"]',
    SEARCH: '[data-testid="preset-search"]',
    CARD: '[data-testid="preset-card"]',
    COUNT: '[data-testid="preset-count"]',
    EMPTY_STATE: '[data-testid="preset-empty-state"]',
    /**
     * The optional language control in a card's corner. Only cards whose preset
     * ships with several sets of legends have one; clicking the card itself always
     * loads the default without going near this.
     */
    LANGUAGE_TOGGLE: '[data-testid="preset-language-toggle"]',
    LANGUAGE_MENU: '[data-testid="preset-language-menu"]',
    LANGUAGE_OPTION: '[data-testid="preset-language-option"]',
  },

  /**
   * Zoom control
   * ⚠️ TECH DEBT: These selectors use CSS classes instead of data-testid.
   * Should be migrated to data-testid attributes in the future.
   */
  ZOOM: {
    CONTROL: '.zoom-control',
    INPUT: '.zoom-control .custom-number-input input',
  },

  /**
   * Toast notifications
   * ⚠️ TECH DEBT: These selectors use CSS classes instead of data-testid.
   * Should be migrated to data-testid attributes in the future.
   */
  TOAST: {
    NOTIFICATION: '.toast.show',
    TITLE: '.toast-header strong',
    TEXT: '.toast-body',
    CLOSE: '.btn-close',
  },

  /**
   * Extra tools dropdown
   * ⚠️ TECH DEBT: These selectors use CSS classes instead of data-testid.
   * Should be migrated to data-testid attributes in the future.
   */
  EXTRA_TOOLS: {
    BUTTON: '.extra-tools-group > button',
    DROPDOWN: '.extra-tools-group .dropdown-menu',
    DROPDOWN_ITEM: '.extra-tools-group .dropdown-menu .dropdown-item',
  },

  /**
   * Move step control
   * ⚠️ TECH DEBT: These selectors use CSS classes instead of data-testid.
   * Should be migrated to data-testid attributes in the future.
   */
  MOVE_STEP: {
    CONTROL: '.move-step-control',
    INPUT: '.move-step-control .custom-number-input input',
  },

  /**
   * Summary tab and Key Center Positions
   * ⚠️ TECH DEBT: These selectors use CSS classes instead of data-testid.
   * Should be migrated to data-testid attributes in the future.
   */
  SUMMARY_TAB: {
    TAB_BUTTON: 'button.tab-btn:has-text("Summary")',
    KEY_CENTERS_TABLE: '.key-centers-table-container table',
    TABLE_ROW: '.key-centers-table-container table tbody tr',
    TABLE_CELL: '.key-centers-table-container table tbody td',
    UNITS_TOGGLE_U: 'label[for="centers-units-u"]',
    UNITS_TOGGLE_MM: 'label[for="centers-units-mm"]',
  },

  /**
   * Key Selection Popup - Overlapping key disambiguation
   */
  KEY_SELECTION_POPUP: {
    OVERLAY: '[data-testid="key-selection-overlay"]',
    POPUP: '[data-testid="key-selection-popup"]',
    HEADER: '[data-testid="key-selection-header"]',
    LIST: '[data-testid="key-selection-list"]',
    /** Use getItem(index) helper for specific items */
    ITEM_PREFIX: 'key-selection-item',
    ITEM_FOCUSED: '.popup-item--focused',
    KEY_COLOR: '[data-testid="key-selection-color"]',
    KEY_LABEL: '[data-testid="key-selection-label"]',
    KEY_INFO: '[data-testid="key-selection-info"]',
  },

  /**
   * Canvas Label Search
   *
   * The search bar is rendered with v-if (not v-show), so SEARCH_BAR is absent
   * from the DOM when closed. TRIGGER_BUTTON uses v-show so it is always present
   * but toggled between visible/hidden.
   *
   * ⚠️ TECH DEBT: TRIGGER_BUTTON and SEARCH_BAR use CSS classes / ARIA roles
   * instead of data-testid. Should be migrated to data-testid attributes.
   */
  SEARCH: {
    /** Magnifying-glass button shown when the search bar is closed. */
    TRIGGER_BUTTON: '.canvas-search-trigger',
    /** Root element of the search bar overlay (present only while open). */
    SEARCH_BAR: '[role="search"]',
    /** Text input inside the search bar (narrowed to input to avoid matching the trigger button). */
    INPUT: 'input[aria-label="Search key labels"]',
    /** Match count / "No matches" display span. */
    COUNT_DISPLAY: '.search-count',
    /** "Previous match" chevron button. */
    PREV_BUTTON: '[aria-label="Previous match"]',
    /** "Next match" chevron button. */
    NEXT_BUTTON: '[aria-label="Next match"]',
    /** "Close search" X button. */
    CLOSE_BUTTON: '[aria-label="Close search"]',
  },
  /**
   * Layout option toolbar (alternative layouts preview)
   */
  LAYOUT_OPTIONS: {
    TOOLBAR: '[data-testid="layout-option-toolbar"]',
    ALL_BUTTON: '[data-testid="layout-option-all"]',
    CHOICE_BUTTON: '[data-testid="layout-option-choice"]',
    PREVIEW_HINT: '[data-testid="layout-option-preview-hint"]',
    OPTION_GROUP: '[data-testid="layout-option-group"]',
  },

  /**
   * Plate Generator panel
   */
  PLATE_GENERATOR: {
    SECTION: '[data-section-id="plate"]',
    COLLAPSE_BTN: '[data-section-id="plate"] .collapse-btn',
    GENERATE_BTN: '[data-testid="plate-generate-btn"]',
    SVG_PREVIEW: '[data-testid="plate-svg-preview"]',
    IDLE_MESSAGE: '[data-testid="plate-idle-message"]',
    SPACING_WARNING: '[data-testid="plate-spacing-warning"]',
    SPACING_APPLY_BTN: '[data-testid="plate-spacing-apply-btn"]',
    STABILIZER_WARNING: '[data-testid="plate-stabilizer-warning"]',
    MISSING_STABILIZER_WARNING: '[data-testid="plate-missing-stabilizer-warning"]',
    STABILIZER_APPLY_BTN: '[data-testid="plate-stabilizer-apply-btn"]',
    CUT_DEPTH_WARNING: '[data-testid="plate-cut-depth-warning"]',
    CUT_DEPTH_APPLY_BTN: '[data-testid="plate-cut-depth-apply-btn"]',
    TAB_3D_SETTINGS: '[data-testid="plate-tab-3d"]',
    DOWNLOAD_SVG: '[data-testid="plate-download-svg"]',
    DOWNLOAD_DXF: '[data-testid="plate-download-dxf"]',
    TAB_CUTOUTS: '[data-testid="plate-tab-cutouts"]',
    TAB_OUTLINE: '[data-testid="plate-tab-outline"]',
    OUTLINE_TYPE_SELECT: '#outlineType',
    MERGE_WITH_CUTOUTS: '#mergeWithCutouts',
    RESULTS_TAB_3D: '[data-testid="plate-results-tab-3d"]',
    THREE_CANVAS: '[data-testid="plate-3d-canvas"]',
    WEBGL_WARNING: '[data-testid="plate-3d-webgl-warning"]',
    FULLSCREEN_BTN: '[data-testid="plate-3d-fullscreen"]',
    MODELS_TOGGLE: '[data-testid="plate-3d-models-toggle"]',
    MODELS_EXPLANATION: '#plate-3d-models-explanation',
    WIREFRAME_BTN: '[data-testid="plate-3d-wireframe"]',
    ZOOM_IN_3D: '[data-testid="plate-3d-zoom-in"]',
    RESET_3D: '[data-testid="plate-3d-reset"]',
    SIZE_2D: '[data-testid="plate-2d-size"]',
    ZOOM_IN_2D: '[data-testid="plate-2d-zoom-in"]',
    ZOOM_FIT_2D: '[data-testid="plate-2d-zoom-fit"]',
    TAB_JSON: '[data-testid="plate-tab-json"]',
    JSON_DEFAULTS_BTN: '[data-testid="plate-json-defaults-btn"]',
    JSON_APPLY_BTN: '.plate-json-view button:has-text("Apply")',
    JSON_STATUS: '.plate-json-view .status-bar',
  },
} as const
