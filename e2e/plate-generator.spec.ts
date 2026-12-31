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

  test('warns about a spacing unusual for the switch, and applies the suggested one', async ({
    page,
  }) => {
    const editor = new KeyboardEditorPage(page)
    await editor.goto()
    const canvas = new CanvasTestHelper(page)
    await canvas.loadJsonLayout(JSON.stringify([['A', 'B', 'C']]))
    const helper = new PlateGeneratorHelper(page)
    await helper.expandSection()
    await helper.generateAndWait()

    const warning = page.locator(PG.SPACING_WARNING)
    await expect(warning).toBeHidden()
    const preview = page.locator('.svg-preview-container')
    const boxBefore = (await preview.boundingBox())!

    await page.locator('#cutoutType').selectOption('kailh-choc-cpg1350')
    await expect(warning).toContainText('19.05 × 19.05 mm')
    await expect(warning).toContainText('18 × 17 mm')

    // it lies over the bottom of the preview, which keeps its size
    const box = (await preview.boundingBox())!
    expect(box.height).toBe(boxBefore.height)
    const warningBox = (await warning.boundingBox())!
    expect(warningBox.y).toBeGreaterThan(box.y + box.height / 2)
    expect(warningBox.y + warningBox.height).toBeLessThan(box.y + box.height)

    // 3 keys: two spacings and a 14 mm cutout, plus the 5 mm margins
    const width = () =>
      page
        .locator(`${PG.SVG_PREVIEW} svg`)
        .evaluate((svg) => (svg as SVGSVGElement).viewBox.baseVal.width)
    const widthBefore = await width()
    await page.locator(PG.SPACING_APPLY_BTN).click()
    await expect(warning).toBeHidden()
    await expect.poll(async () => widthBefore - (await width())).toBeCloseTo(2 * 1.05, 2)

    await page.locator('[data-testid="toolbar-undo"]:visible').click()
    await expect(warning).toBeVisible()
  })

  test('warns about a thick plate without stabilizer pockets, and cuts them', async ({ page }) => {
    const editor = new KeyboardEditorPage(page)
    await editor.goto()
    const canvas = new CanvasTestHelper(page)
    await canvas.loadJsonLayout(JSON.stringify([['A', { w: 2 }, 'B']]))
    const helper = new PlateGeneratorHelper(page)
    await helper.expandSection()
    await helper.enableOutline('rectangular')
    await helper.generateAndWait()

    const warning = page.locator(PG.CUT_DEPTH_WARNING)
    await expect(warning).toBeHidden()

    await page.locator(PG.TAB_3D_SETTINGS).click()
    await page.locator('#plateThickness input').fill('5')
    await page.locator('#plateThickness input').blur()
    await expect(warning).toContainText('5 mm plate')

    // both warnings fit over the preview, one below the other
    await page.locator(PG.TAB_CUTOUTS).click()
    await page.locator('#cutoutType').selectOption('kailh-choc-cpg1350')
    const spacing = (await page.locator(PG.SPACING_WARNING).boundingBox())!
    const depth = (await warning.boundingBox())!
    expect(spacing.y + spacing.height).toBeLessThanOrEqual(depth.y)

    await page.locator(PG.CUT_DEPTH_APPLY_BTN).click()
    await expect(warning).toBeHidden()
    await page.locator(PG.TAB_3D_SETTINGS).click()
    await expect(page.locator('#backsideDepth input')).toHaveValue('3.5')
  })

  test('warns about stabilizers unusual for the switch, and selects the right ones', async ({
    page,
  }) => {
    const editor = new KeyboardEditorPage(page)
    await editor.goto()
    const canvas = new CanvasTestHelper(page)
    await canvas.loadJsonLayout(JSON.stringify([['A', { w: 2 }, 'B']]))
    const helper = new PlateGeneratorHelper(page)
    await helper.expandSection()
    await helper.generateAndWait()

    const warning = page.locator(PG.STABILIZER_WARNING)
    await expect(warning).toBeHidden()
    await page.locator('#cutoutType').selectOption('kailh-choc-cpg1350')
    await expect(warning).toContainText('no common keycap')

    await page.locator(PG.STABILIZER_APPLY_BTN).click()
    await expect(warning).toBeHidden()
    await expect(page.locator('#stabilizerType')).toHaveValue('choc-v1-100')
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

  test('shows switch and stabilizer models in the 3D preview', async ({ page }) => {
    const editor = new KeyboardEditorPage(page)
    await editor.goto()

    const canvas = new CanvasTestHelper(page)
    await canvas.loadJsonLayout(JSON.stringify([['A', { w: 2 }, 'B']]))

    const helper = new PlateGeneratorHelper(page)
    await helper.expandSection()
    await helper.enableOutline('rectangular')
    await helper.generateAndWait()
    await page.locator(PG.RESULTS_TAB_3D).click()

    const preview = page.locator(PG.THREE_CANVAS)
    const toggle = page.locator(PG.MODELS_TOGGLE)
    await expect(toggle).toBeEnabled({ timeout: 15000 })
    await expect(toggle).not.toBeChecked()
    const without = await preview.screenshot()

    const loaded = Promise.all(
      ['switch-cherry-mx', 'stabilizer-cherry-mx'].map((name) =>
        page.waitForResponse((r) => r.url().endsWith(`/data/models/${name}.glb`) && r.ok()),
      ),
    )
    await toggle.check()
    await loaded
    await expect
      .poll(async () => (await preview.screenshot()).equals(without), { timeout: 15000 })
      .toBe(false)
    await expect(toggle).toBeChecked()

    // In the wireframe view too, ticking the box adds something to the plate
    await page.locator('label[for="view-wireframe"]').click()
    await toggle.uncheck()
    await page.mouse.move(0, 0)
    const plateOnly = await preview.screenshot()
    await toggle.check()
    await page.mouse.move(0, 0)
    await expect
      .poll(async () => (await preview.screenshot()).equals(plateOnly), { timeout: 15000 })
      .toBe(false)

    // No Omron model, and no stabilizer cutouts
    await page.locator(PG.TAB_CUTOUTS).click()
    await page.locator('#stabilizerType').selectOption('none')
    await page.locator('#cutoutType').selectOption('omron-b3g')
    await expect(toggle).toBeDisabled({ timeout: 15000 })
    await expect(page.locator(PG.MODELS_CONTROL)).toHaveAttribute(
      'title',
      'No 3D model available for Omron B3G/B3G-S switches',
    )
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
