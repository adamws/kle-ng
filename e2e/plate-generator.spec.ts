import { touchDrag } from './helpers/touch'
import { readFileSync } from 'node:fs'
import { test, expect, type Page } from '@playwright/test'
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
    const preview = page.locator(PG.SVG_PREVIEW)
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
    const width = async () =>
      Number((await page.locator(PG.SIZE_2D).textContent())!.match(/([\d.]+) ×/)![1])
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
    await canvas.loadJsonLayout(JSON.stringify([['A', { w: 2 }, 'B', { w: 7 }, 'C']]))
    const helper = new PlateGeneratorHelper(page)
    await helper.expandSection()
    await helper.generateAndWait()

    const warning = page.locator(PG.STABILIZER_WARNING)
    await expect(warning).toBeHidden()
    await page.locator('#cutoutType').selectOption('kailh-choc-cpg1350')
    await expect(warning).toContainText('no common keycap')

    // minimized to its icon, it stays so with a new plate and in the other views
    await warning.getByRole('button', { name: 'Minimize warning' }).click()
    const icon = page.getByRole('button', { name: /^Show warning: .*no common keycap/ })
    await expect(icon).toBeVisible()
    await expect(page.locator(PG.STABILIZER_APPLY_BTN)).toBeHidden()
    await helper.generateAndWait()
    await page.locator(PG.RESULTS_TAB_3D).click()
    await expect(icon).toBeVisible()
    await icon.click()
    await expect(warning).toContainText('no common keycap')

    await page.locator(PG.STABILIZER_APPLY_BTN).click()
    await expect(warning).toBeHidden()
    await expect(page.locator('#stabilizerType')).toHaveValue('choc-v1-100')
    // they are not made for the 7U key, whose cutout is gone now
    await expect(page.locator(PG.MISSING_STABILIZER_WARNING)).toContainText('Keys of 7U')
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
    const threeCanvas = page.locator(PG.THREE_CANVAS)
    await expect(threeCanvas).toBeVisible({ timeout: 15000 })

    // Fullscreen fills the page up to its tabs and status bar, and Escape restores the size
    const before = (await threeCanvas.boundingBox())!
    await page.locator(PG.FULLSCREEN_BTN).click()
    const { width, height } = page.viewportSize()!
    const canvasSize = async () => (await threeCanvas.boundingBox())!
    await expect.poll(async () => (await canvasSize()).width).toBeGreaterThan(width * 0.9)
    await expect.poll(async () => (await canvasSize()).height).toBeGreaterThan(height * 0.7)
    await page.keyboard.press('Escape')
    await expect.poll(async () => (await canvasSize()).width).toBeCloseTo(before.width, 0)
    await expect.poll(async () => (await canvasSize()).height).toBeCloseTo(before.height, 0)
  })

  const drag = async (page: Page, selector: string, button: 'left' | 'middle') => {
    const box = (await page.locator(selector).boundingBox())!
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
    await page.mouse.move(x, y)
    await page.mouse.down({ button })
    await page.mouse.move(x + 60, y + 30, { steps: 4 })
    await page.mouse.up({ button })
  }

  const ctrlWheel = async (page: Page, selector: string) => {
    await page.locator(selector).hover()
    await page.keyboard.down('Control')
    await page.mouse.wheel(0, -200)
    await page.keyboard.up('Control')
  }

  /** Waits until the page has not scrolled for a while. */
  const scrollEnd = (page: Page) =>
    page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          const done = () => {
            window.removeEventListener('scroll', restart)
            resolve()
          }
          let timer = setTimeout(done, 500)
          const restart = () => {
            clearTimeout(timer)
            timer = setTimeout(done, 500)
          }
          window.addEventListener('scroll', restart)
        }),
    )

  test('zooms and pans the 2D preview, and leaves the wheel to the page', async ({ page }) => {
    const editor = new KeyboardEditorPage(page)
    await editor.goto()
    const canvas = new CanvasTestHelper(page)
    await canvas.loadJsonLayout(JSON.stringify([['A', 'B', 'C']]))
    const helper = new PlateGeneratorHelper(page)
    await helper.expandSection()
    await helper.enableOutline('rectangular')
    await helper.generateAndWait()

    const plate2d = `${PG.SVG_PREVIEW} svg.plate-svg`
    const viewBox = () => page.locator(plate2d).getAttribute('viewBox')
    // the view takes the canvas's proportions once that is measured
    const proportions = async () => {
      const box = (await page.locator(plate2d).boundingBox())!
      const [, , width, height] = (await viewBox())!.split(' ').map(Number)
      return width! / height! / (box.width / box.height)
    }
    await expect.poll(proportions).toBeCloseTo(1, 2)
    const fitted = await viewBox()
    await page.locator(PG.ZOOM_IN_2D).click()
    const zoomed = await viewBox()
    expect(zoomed).not.toBe(fitted)
    // as in the PCB preview: the middle button pans, the left one doesn't
    await drag(page, plate2d, 'left')
    expect(await viewBox()).toBe(zoomed)
    await drag(page, plate2d, 'middle')
    const panned = await viewBox()
    expect(panned).not.toBe(zoomed)
    const scrollBefore = await page.evaluate(() => window.scrollY)
    await page.mouse.wheel(0, -200)
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(scrollBefore)
    expect(await viewBox()).toBe(panned)
    // WebKit animates that scroll: until it ends, the canvas moves away from the mouse
    await scrollEnd(page)
    await ctrlWheel(page, plate2d)
    await expect.poll(viewBox).not.toBe(panned)
    await page.locator(PG.ZOOM_FIT_2D).click()
    expect(await viewBox()).toBe(fitted)
  })

  test('zooms and pans the 3D preview, and leaves the wheel to the page', async ({ page }) => {
    // every step compares screenshots, which are slow with software WebGL
    test.slow()
    const editor = new KeyboardEditorPage(page)
    await editor.goto()
    const canvas = new CanvasTestHelper(page)
    await canvas.loadJsonLayout(JSON.stringify([['A', 'B', 'C']]))
    const helper = new PlateGeneratorHelper(page)
    await helper.expandSection()
    await helper.enableOutline('rectangular')
    await helper.generateAndWait()

    // works without a click to activate it first
    await page.locator(PG.RESULTS_TAB_3D).click()
    const plate3d = page.locator(PG.THREE_CANVAS)
    await expect(page.locator(PG.ZOOM_IN_3D)).toBeEnabled({ timeout: 15000 })
    const changed = async (action: () => Promise<void>) => {
      const before = await plate3d.screenshot()
      await action()
      await expect
        .poll(async () => (await plate3d.screenshot()).equals(before), { timeout: 10000 })
        .toBe(false)
    }
    await expect(plate3d).toBeVisible()
    await page.waitForTimeout(500)
    await changed(() => drag(page, PG.THREE_CANVAS, 'left'))
    await changed(() => drag(page, PG.THREE_CANVAS, 'middle'))
    // Space makes the left button the middle one
    await page.keyboard.down('Space')
    await changed(() => drag(page, PG.THREE_CANVAS, 'left'))
    await page.keyboard.up('Space')
    await changed(() => page.locator(PG.RESET_3D).click())
    await changed(() => page.locator(PG.ZOOM_IN_3D).click())
    await changed(() => ctrlWheel(page, PG.THREE_CANVAS))
    // without Ctrl the wheel still scrolls the page
    const scroll3d = await page.evaluate(() => window.scrollY)
    await page.mouse.wheel(0, -100)
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(scroll3d)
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
    await expect(toggle).toHaveAttribute('aria-pressed', 'false')
    const without = await preview.screenshot()

    const loaded = Promise.all(
      ['switch-cherry-mx', 'stabilizer-cherry-mx'].map((name) =>
        page.waitForResponse((r) => r.url().endsWith(`/data/models/${name}.glb`) && r.ok()),
      ),
    )
    await toggle.click()
    await loaded
    await expect
      .poll(async () => (await preview.screenshot()).equals(without), { timeout: 15000 })
      .toBe(false)
    await expect(toggle).toHaveAttribute('aria-pressed', 'true')

    // In the wireframe view too, switching them on adds something to the plate
    await page.locator(PG.WIREFRAME_BTN).click()
    await toggle.click()
    await page.mouse.move(0, 0)
    const plateOnly = await preview.screenshot()
    await toggle.click()
    await page.mouse.move(0, 0)
    await expect
      .poll(async () => (await preview.screenshot()).equals(plateOnly), { timeout: 15000 })
      .toBe(false)

    // No Omron model, and no stabilizer cutouts
    await page.locator(PG.TAB_CUTOUTS).click()
    await page.locator('#stabilizerType').selectOption('none')
    await page.locator('#cutoutType').selectOption('omron-b3g')
    await expect(toggle).toBeDisabled({ timeout: 15000 })
    await expect(page.locator(PG.MODELS_EXPLANATION)).toHaveText(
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

test.describe('Plate preview on a touchscreen', () => {
  test.use({ hasTouch: true })
  test.skip(({ browserName }) => browserName !== 'chromium', 'touch input needs CDP')

  test('one finger scrolls the page, two move the view', async ({ page }) => {
    await new KeyboardEditorPage(page).goto()
    await new CanvasTestHelper(page).loadJsonLayout(JSON.stringify([['A', 'B', 'C']]))
    const helper = new PlateGeneratorHelper(page)
    await helper.expandSection()
    await helper.enableOutline('rectangular')
    await helper.generateAndWait()

    const centre = async (selector: string) => {
      // a page that a finger scrolled rolls on for a while
      let last = -1
      await expect
        .poll(async () => {
          const before = last
          last = await scrollY()
          return last === before
        })
        .toBe(true)
      await page
        .locator(selector)
        .evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      const box = (await page.locator(selector).boundingBox())!
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    }
    const scrollY = () => page.evaluate(() => window.scrollY)
    const beside = (p: { x: number; y: number }, dx: number, dy = 0) => ({
      x: p.x + dx,
      y: p.y + dy,
    })

    // 2D
    const plate2d = `${PG.SVG_PREVIEW} svg.plate-svg`
    const viewBox = () => page.locator(plate2d).getAttribute('viewBox')
    const width = async () => Number((await viewBox())!.split(' ')[2])
    let c = await centre(plate2d)
    const fitted = await viewBox()
    let scroll = await scrollY()
    await touchDrag(page, [c], [beside(c, 0, 80)])
    await expect.poll(scrollY).toBeLessThan(scroll)
    expect(await viewBox()).toBe(fitted)
    await expect(page.locator('[data-testid="preview-touch-note"]').first()).toBeVisible()

    c = await centre(plate2d)
    scroll = await scrollY()
    const before = await width()
    await touchDrag(page, [beside(c, -30), beside(c, 30)], [beside(c, -60, 40), beside(c, 60, 40)])
    expect(await width()).toBeCloseTo(before / 2, 0)
    expect(await scrollY()).toBe(scroll)

    // 3D
    await page.locator(PG.RESULTS_TAB_3D).click()
    const plate3d = page.locator(PG.THREE_CANVAS)
    await expect(page.locator(PG.ZOOM_IN_3D)).toBeEnabled({ timeout: 15000 })
    await expect(plate3d).toBeVisible()
    await page.waitForTimeout(500)
    c = await centre(PG.THREE_CANVAS)
    scroll = await scrollY()
    const shot = await plate3d.screenshot()
    await touchDrag(page, [beside(c, -30), beside(c, 30)], [beside(c, -70), beside(c, 70)])
    await expect.poll(async () => (await plate3d.screenshot()).equals(shot)).toBe(false)
    expect(await scrollY()).toBe(scroll)
    await touchDrag(page, [c], [beside(c, 0, 80)])
    await expect.poll(scrollY).toBeLessThan(scroll)
  })
})
