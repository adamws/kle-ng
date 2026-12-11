import { readFileSync } from 'node:fs'
import { test, expect } from '@playwright/test'
import { KeyboardEditorPage } from './pages/KeyboardEditorPage'
import { CanvasTestHelper } from './helpers/canvas-test-helpers'
import { PlateGeneratorHelper } from './helpers/plate-generator-helpers'
import { SELECTORS } from './constants/selectors'

const PG = SELECTORS.PLATE_GENERATOR

test.describe('Plate Generator', () => {
  test('shows idle state when section is expanded', async ({ page }) => {
    const editor = new KeyboardEditorPage(page)
    await editor.goto()

    const helper = new PlateGeneratorHelper(page)
    await helper.expandSection()

    // Idle message should be shown before any generation
    await expect(page.locator(PG.IDLE_MESSAGE)).toBeVisible()
    // Generate button should be present (disabled because layout is empty)
    await expect(page.locator(PG.GENERATE_BTN)).toBeVisible()
  })

  test('generates plate from simple layout and shows SVG preview', async ({ page }) => {
    const editor = new KeyboardEditorPage(page)
    await editor.goto()

    // Load a minimal 3-key layout
    const canvas = new CanvasTestHelper(page)
    await canvas.loadJsonLayout(JSON.stringify([['A', 'B', 'C']]))

    const helper = new PlateGeneratorHelper(page)
    await helper.expandSection()
    await helper.generateAndWait()

    // SVG preview must be present
    await expect(page.locator(PG.SVG_PREVIEW)).toBeVisible()

    // Download buttons must appear after successful generation
    await expect(page.locator(PG.DOWNLOAD_SVG)).toBeVisible()
    await expect(page.locator(PG.DOWNLOAD_DXF)).toBeVisible()
  })

  test('generates 3D preview when outline is enabled', async ({ page }) => {
    const editor = new KeyboardEditorPage(page)
    await editor.goto()

    const canvas = new CanvasTestHelper(page)
    await canvas.loadJsonLayout(JSON.stringify([['A', 'B', 'C']]))

    const helper = new PlateGeneratorHelper(page)
    await helper.expandSection()
    await helper.enableOutline('rectangular')
    await helper.generateAndWait()

    // Switch to 3D tab in the results panel
    await page.locator(PG.RESULTS_TAB_3D).click()

    // Three.js canvas must be visible (shown once STL data is ready and threeReady=true)
    await expect(page.locator(PG.THREE_CANVAS)).toBeVisible({ timeout: 15000 })
  })

  test('shows a warning in 3D preview when WebGL is unavailable', async ({ page }) => {
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        type: string,
        ...args: unknown[]
      ) {
        if (type.startsWith('webgl') || type === 'experimental-webgl') return null
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (original as any).call(this, type, ...args)
      } as typeof original
    })

    const editor = new KeyboardEditorPage(page)
    await editor.goto()

    const canvas = new CanvasTestHelper(page)
    await canvas.loadJsonLayout(JSON.stringify([['A', 'B', 'C']]))

    const helper = new PlateGeneratorHelper(page)
    await helper.expandSection()
    await helper.enableOutline('rectangular')
    await helper.generateAndWait()

    await page.locator(PG.RESULTS_TAB_3D).click()

    await expect(page.locator(PG.WEBGL_WARNING)).toBeVisible({ timeout: 15000 })
    await expect(page.locator(PG.THREE_CANVAS)).toBeHidden()
  })

  test('loads the defaults from the JSON tab, and Apply resets the settings', async ({ page }) => {
    const editor = new KeyboardEditorPage(page)
    await editor.goto()

    const helper = new PlateGeneratorHelper(page)
    await helper.expandSection()
    await helper.enableOutline('tight')

    await page.locator(PG.TAB_JSON).click()
    const status = page.locator(PG.JSON_STATUS)
    await page.locator(PG.JSON_DEFAULTS_BTN).click()
    await expect(status).toHaveText('Defaults loaded — press Apply to use them')

    // Nothing changes until Apply
    await page.locator(PG.TAB_OUTLINE).click()
    await expect(page.locator(PG.OUTLINE_TYPE_SELECT)).toHaveValue('tight')
    await page.locator(PG.TAB_JSON).click()
    await expect(status).toHaveText('Defaults loaded — press Apply to use them')

    await page.locator(PG.JSON_APPLY_BTN).click()
    await expect(status).toHaveText('In sync')
    await page.locator(PG.JSON_DEFAULTS_BTN).click()
    await expect(status).toHaveText('In sync — settings already use the defaults')

    // Wait for the debounced save, then check the defaults survive a reload
    await expect
      .poll(() =>
        page.evaluate(() => JSON.parse(localStorage.getItem('kle-ng-plate-settings') ?? '{}')),
      )
      .toMatchObject({ outline: { outlineType: 'rectangular' } })
    await page.reload()
    await helper.expandSection()
    await page.locator(PG.TAB_OUTLINE).click()
    await expect(page.locator(PG.OUTLINE_TYPE_SELECT)).toHaveValue('rectangular')
  })

  test('downloads a separate outline with the cutouts as one zip', async ({ page }) => {
    const editor = new KeyboardEditorPage(page)
    await editor.goto()
    const canvas = new CanvasTestHelper(page)
    await canvas.loadJsonLayout(JSON.stringify([['A', 'B', 'C']]))

    const helper = new PlateGeneratorHelper(page)
    await helper.expandSection()
    await helper.enableOutline('rectangular')
    await page.locator(PG.MERGE_WITH_CUTOUTS).uncheck()
    await helper.generateAndWait()

    // Browsers block or drop a second download started by the same click
    const downloads: string[] = []
    page.on('download', (d) => downloads.push(d.suggestedFilename()))

    const [svg] = await Promise.all([
      page.waitForEvent('download'),
      page.locator(PG.DOWNLOAD_SVG).click(),
    ])
    expect(svg.suggestedFilename()).toBe('keyboard-plate-svg.zip')
    // Stored (uncompressed) entries, so the names are plain bytes in the archive
    const archive = readFileSync((await svg.path())!).toString('latin1')
    expect(archive.startsWith('PK')).toBe(true)
    expect(archive).toContain('keyboard-plate.svg')
    expect(archive).toContain('keyboard-plate-outline.svg')

    const [dxf] = await Promise.all([
      page.waitForEvent('download'),
      page.locator(PG.DOWNLOAD_DXF).click(),
    ])
    expect(dxf.suggestedFilename()).toBe('keyboard-plate-dxf.zip')

    // With the outline merged, one plain file again
    await page.locator(PG.MERGE_WITH_CUTOUTS).check()
    // The plate regenerates after a debounce; the tooltip follows the new result
    await expect(page.locator(PG.DOWNLOAD_SVG)).toHaveAttribute('title', /^Download SVG/)
    const [merged] = await Promise.all([
      page.waitForEvent('download'),
      page.locator(PG.DOWNLOAD_SVG).click(),
    ])
    expect(merged.suggestedFilename()).toBe('keyboard-plate.svg')

    expect(downloads).toEqual([
      'keyboard-plate-svg.zip',
      'keyboard-plate-dxf.zip',
      'keyboard-plate.svg',
    ])
  })
})
