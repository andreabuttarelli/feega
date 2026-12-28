import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const url = process.argv[2] ?? 'http://localhost:4864'
const BOOT_MS = 9000
const HOVER_MS = 120
const STAGE_MIN = 400
const DIVIDER_MAX_W = 16
const COMPOSER = [230, 861]

const browser = await chromium.launch({ headless: true })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
await page.addInitScript(() => localStorage.setItem('feega.firstrun.done.sveltekit-css', '1'))
await page.goto(url)
for (let second = 0; second < BOOT_MS / 1000; second++) {
  await page.mouse.move(600 + second, 880)
  await page.waitForTimeout(1000)
}

const buttons = await page.$$eval('#access button, #access-overlay button', (list) => list.map((b) => {
  const r = b.getBoundingClientRect()
  return { name: b.getAttribute('aria-label') || b.textContent, x: r.x + r.width / 2, y: r.y + r.height / 2, shown: r.width > 2 && r.x >= 0 && r.x + r.width / 2 < innerWidth && r.y + r.height / 2 < innerHeight, w: r.width, h: r.height, off: b.disabled || b.getAttribute('aria-disabled') === 'true' }
}))

const wrong = []
for (const button of buttons.filter((b) => b.shown)) {
  await page.mouse.move(button.x, button.y)
  await page.waitForTimeout(HOVER_MS)
  const cursor = await page.evaluate(([x, y]) => getComputedStyle(document.elementFromPoint(x, y)).cursor, [button.x, button.y])
  const stage = button.w > STAGE_MIN && button.h > STAGE_MIN
  const divider = button.w <= DIVIDER_MAX_W && button.h > STAGE_MIN
  const want = stage ? 'grab' : divider ? 'ew-resize' : button.off ? 'auto' : 'pointer'
  if (cursor !== want) wrong.push(`${button.name} at ${Math.round(button.x)},${Math.round(button.y)}: ${cursor}, want ${want}`)
}
await page.mouse.move(...COMPOSER)
await page.waitForTimeout(HOVER_MS)
const typing = await page.evaluate(([x, y]) => getComputedStyle(document.elementFromPoint(x, y)).cursor, COMPOSER)
if (typing !== 'text') wrong.push(`composer field: ${typing}, want text`)
await browser.close()

assert.ok(buttons.some((b) => b.shown), 'no controls found')
assert.deepEqual(wrong, [])
console.log(`ok: ${buttons.length} controls`)
