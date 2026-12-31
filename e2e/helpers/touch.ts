import type { Page } from '@playwright/test'

export interface Finger {
  x: number
  y: number
}

/**
 * Drags one or more fingers at once, as the browser gets them from a touchscreen, so it
 * decides itself what scrolls. Chromium only.
 */
export async function touchDrag(page: Page, from: Finger[], to: Finger[], steps = 8) {
  const client = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: Finger[]) =>
    client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map((point, id) => ({ ...point, id })),
    })
  // fingers never land at the same time
  for (let count = 1; count <= from.length; count++) await send('touchStart', from.slice(0, count))
  for (let step = 1; step <= steps; step++) {
    await send(
      'touchMove',
      from.map((start, i) => ({
        x: start.x + ((to[i]!.x - start.x) * step) / steps,
        y: start.y + ((to[i]!.y - start.y) * step) / steps,
      })),
    )
  }
  await send('touchEnd', [])
  await client.detach()
}
