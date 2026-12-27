import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright')

const BASE = process.env.FEEGA_UI ?? 'http://127.0.0.1:4791'
const OUT = join(import.meta.dirname, 'controls')
const VIEW = { width: 1024, height: 720 }
const CSS = [
  'display', 'boxSizing', 'width', 'height', 'padding', 'margin', 'gap', 'backgroundColor',
  'backgroundImage', 'color', 'border', 'borderRadius', 'borderWidth', 'borderColor', 'borderStyle',
  'boxShadow', 'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'textTransform',
  'opacity', 'cursor', 'outline', 'appearance', 'gridTemplateColumns', 'alignItems', 'justifyContent'
]
const px = (n) => Math.round(n * 100) / 100

mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch({ headless: true })
const page = await browser.newPage({ viewport: VIEW, deviceScaleFactor: 2 })
const measures = { source: BASE, viewport: `${VIEW.width}x${VIEW.height}@2`, controls: {} }

function control(name) {
  if (!measures.controls[name]) measures.controls[name] = { reached: true, shots: [], measure: {} }
  return measures.controls[name]
}

async function stylesOf(locator, parts = []) {
  return locator.evaluate((root, { props, parts }) => {
    const EMPTY = 'rgba(0, 0, 0, 0)'
    const read = (el) => {
      if (!el) return null
      const cs = getComputedStyle(el)
      const box = el.getBoundingClientRect()
      const style = {}
      for (const key of props) {
        const value = cs[key]
        if (value !== undefined && value !== '' && value !== 'none' && value !== 'normal' && value !== EMPTY && value !== '0px') style[key] = value
      }
      return {
        tag: el.tagName.toLowerCase(),
        cls: (el.className?.baseVal ?? el.className ?? '').toString(),
        text: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 80),
        rect: { x: Math.round(box.x * 100) / 100, y: Math.round(box.y * 100) / 100, w: Math.round(box.width * 100) / 100, h: Math.round(box.height * 100) / 100 },
        style
      }
    }
    const out = { root: read(root), parts: {} }
    for (const { name, selector } of parts) out.parts[name] = read(root.querySelector(selector))
    return out
  }, { props: CSS, parts })
}

async function shot(name, locator, parts = [], pad = 12, nameOfShot = name) {
  const target = typeof locator === 'string' ? page.locator(locator).first() : locator
  await target.waitFor({ state: 'visible', timeout: 8000 })
  await target.scrollIntoViewIfNeeded()
  await page.waitForTimeout(120)
  const box = await target.boundingBox()
  const x = Math.max(0, Math.floor(box.x - pad))
  const y = Math.max(0, Math.floor(box.y - pad))
  const clip = {
    x, y,
    width: Math.min(VIEW.width - x, Math.ceil(box.width + pad * 2 + (box.x - pad < 0 ? box.x - pad : 0))),
    height: Math.min(VIEW.height - y, Math.ceil(box.height + pad * 2 + (box.y - pad < 0 ? box.y - pad : 0)))
  }
  await page.screenshot({ path: join(OUT, `${nameOfShot}.png`), clip })
  const measured = await stylesOf(target, parts)
  measured.shot = `${nameOfShot}.png`
  const entry = control(name)
  entry.shots.push(`${nameOfShot}.png`)
  entry.measure[nameOfShot] = measured
  console.log(`${nameOfShot}: ${Math.round(box.width)}x${Math.round(box.height)}`)
}

async function layoutNow() {
  return page.evaluate(() => (document.documentElement.dataset.layout || 'chat').toLowerCase())
}

async function closeLogoMenu() {
  for (let i = 0; i < 6 && (await page.locator('[data-testid=logo-menu]').count()); i += 1) {
    await page.keyboard.press('Escape')
    await page.waitForTimeout(200)
  }
}

async function pickWindowLayout(target) {
  if ((await layoutNow()) === 'chat') {
    await page.click('[data-testid=logo-button]')
    await page.waitForTimeout(250)
    await page.click('[data-testid=open-settings]')
    await page.waitForTimeout(250)
    await page.locator('button.fm-row', { hasText: /^general$/i }).click()
    await page.waitForTimeout(250)
    await page.locator('button.fm-row', { hasText: /^Window layout/i }).click()
    await page.waitForTimeout(250)
    await page.locator('button.fm-row', { hasText: new RegExp(`^${target}$`, 'i') }).click()
    await page.waitForTimeout(700)
    return
  }
  await openClassicSettings()
  const select = page.locator('.dropdown-menu select').filter({ has: page.locator('option', { hasText: 'Classic' }) }).first()
  await select.selectOption({ label: target })
  await page.waitForTimeout(700)
}

async function ensureLayout(target) {
  const want = target.toLowerCase()
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if ((await layoutNow()) === want) return
    try {
      await pickWindowLayout(target)
    } catch (error) {
      console.error('layout switch attempt:', String(error).slice(0, 120))
    }
    await page.reload({ waitUntil: 'load' })
    await page.waitForTimeout(3800)
    if ((await layoutNow()) === want) return
  }
  throw new Error(`layout ${target} not reached`)
}

async function openClassicSettings() {
  await page.click('[data-testid=feega-menu]')
  await page.waitForTimeout(400)
  await page.locator('.fm-item').filter({ hasText: 'Settings' }).first().hover()
  await page.waitForTimeout(500)
  await page.locator('.fm-item').filter({ hasText: 'General' }).first().hover()
  await page.waitForTimeout(600)
}

async function pickHeading() {
  for (const [x, y] of [[400, 325], [415, 322], [390, 330]]) {
    await page.mouse.click(x, y)
    await page.waitForTimeout(1800)
    if (await page.locator('[data-testid=properties]').count()) {
      await page.locator('[data-testid=properties]').waitFor({ state: 'visible', timeout: 4000 })
      return
    }
    console.error('pick miss', x, y, await page.evaluate(() => { const e = document.elementFromPoint(400, 325); return e ? `${e.tagName}.${e.className}` : 'none' }))
  }
  throw new Error('could not pick an element')
}

let originalLayout = 'Chat'
let openedDesignTab = false

try {
  await page.goto(BASE, { waitUntil: 'load', timeout: 30000 })
  await page.waitForTimeout(4500)
  const layout = await page.evaluate(() => (document.documentElement.dataset.layout || 'chat').toLowerCase())
  originalLayout = layout === 'classic' ? 'Classic' : 'Chat'

  await ensureLayout('Chat')

  await shot('button', '[data-testid=publish-button]', [], 10)
  control('button').measure.controls = {
    primary: await stylesOf(page.locator('[data-testid=publish-button]')),
    secondary: await stylesOf(page.locator('[data-testid=share-button]'))
  }

  await page.click('[data-testid=tab-plus]')
  await page.waitForTimeout(450)
  await shot('menu', page.locator('[data-testid=tab-menu]').first(), [
    { name: 'search', selector: 'input.fm-search' },
    { name: 'row', selector: 'button.fm-row' }
  ], 16)
  control('menu').measure.controls = {
    tab: await stylesOf(page.locator('[data-testid=tab-menu]').first()),
    search: await stylesOf(page.locator('[data-testid=tab-menu] input.fm-search').first()),
    row: await stylesOf(page.locator('[data-testid=tab-menu] button.fm-row').first())
  }
  await page.locator('[data-testid=tab-menu]').getByText('design system', { exact: true }).click()
  await page.waitForTimeout(2000)
  openedDesignTab = true
  await shot('card', page.locator('[data-testid=design-card]').first(), [
    { name: 'visual', selector: '.visual' },
    { name: 'sample', selector: '[data-testid=design-sample]' },
    { name: 'name', selector: '.name' },
    { name: 'uses', selector: '.uses' }
  ], 10)
  control('card').measure.controls = {
    card: await stylesOf(page.locator('[data-testid=design-card]').first()),
    notice: await stylesOf(page.locator('.card').filter({ hasText: 'is out' }).first()).catch(() => null)
  }
  await page.locator('[data-testid=tab]').filter({ hasText: 'design system' }).locator('[data-testid=tab-close]').dispatchEvent('click')
  await page.waitForTimeout(900)
  openedDesignTab = false

  await page.click('[data-testid=logo-button]')
  await page.waitForTimeout(300)
  await shot('menu', page.locator('[data-testid=logo-menu]').first(), [
    { name: 'row', selector: '.fm-row' }
  ], 14, 'menu-logo')
  control('menu').measure.controls.logo = await stylesOf(page.locator('[data-testid=logo-menu]').first())
  await page.click('[data-testid=open-settings]')
  await page.waitForTimeout(350)
  await page.locator('button.fm-row', { hasText: /^general$/i }).click()
  await page.waitForTimeout(350)
  const relay = page.locator('label.fm-row').filter({ has: page.locator('input.fm-field') }).first()
  await shot('field', relay, [
    { name: 'input', selector: 'input.fm-field' }
  ], 6, 'field-settings')
  control('field').measure.controls = {
    settingsRow: await stylesOf(relay),
    settingsInput: await stylesOf(relay.locator('input.fm-field').first()),
    tabSearch: await stylesOf(page.locator('[data-testid=tab-menu] input.fm-search').first()).catch(() => null)
  }
  for (let i = 0; i < 6 && (await page.locator('[data-testid=logo-menu]').count()); i += 1) {
    await page.keyboard.press('Escape')
    await page.waitForTimeout(250)
  }
  if (await page.locator('[data-testid=logo-menu]').count()) {
    await page.click('[data-testid=logo-button]')
    await page.waitForTimeout(300)
  }

  await ensureLayout('Classic')
  await page.locator('[data-testid=design-mode]').click()
  await page.waitForTimeout(600)
  await pickHeading()

  const widthField = page.locator('.right label.field').filter({ has: page.locator('input[aria-label="width"]') }).first()
  await shot('field', widthField, [
    { name: 'input', selector: 'input.value' },
    { name: 'unit', selector: 'select.unit' }
  ], 8, 'field-properties')
  control('field').measure.controls.properties = {
    wrapper: await stylesOf(widthField),
    input: await stylesOf(widthField.locator('input.value')),
    unit: await stylesOf(widthField.locator('select.unit'))
  }

  await page.locator('.right [role=combobox][aria-label="Weight"]').click()
  await page.waitForTimeout(450)
  await shot('select', page.locator('.dropdown-menu[role=listbox]').first(), [
    { name: 'option', selector: '[role=option]' }
  ], 8)
  control('select').measure.controls = {
    trigger: await stylesOf(page.locator('.right [role=combobox][aria-label="Weight"]')),
    native: await stylesOf(page.locator('.right select.unit').first())
  }
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  if (!(await page.locator('[data-testid=properties]').count())) await pickHeading()

  await page.locator('.right [aria-label="Edit fill"]').first().click()
  await page.waitForTimeout(500)
  await shot('colour', page.locator('.fill-popover').first(), [
    { name: 'picker', selector: '[data-testid=colour-picker]' },
    { name: 'square', selector: '.square' },
    { name: 'values', selector: '.values' },
    { name: 'format', selector: 'select.format' }
  ], 12)
  control('colour').measure.controls = {
    popover: await stylesOf(page.locator('.fill-popover').first()),
    picker: await stylesOf(page.locator('[data-testid=colour-picker]')),
    square: await stylesOf(page.locator('.fill-popover .square')),
    values: await stylesOf(page.locator('.fill-popover .values')),
    format: await stylesOf(page.locator('.fill-popover select.format'))
  }
  await shot('slider', page.locator('.fill-popover input.hue').first(), [], 8)
  control('slider').measure.controls = {
    hue: await stylesOf(page.locator('.fill-popover input.hue')),
    alpha: await stylesOf(page.locator('.fill-popover input.alpha'))
  }
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)

  await page.click('[data-testid=import-design]')
  await page.waitForTimeout(900)
  await page.screenshot({ path: join(OUT, 'dialog.png') })
  const dialog = await stylesOf(page.locator('[data-testid=figma-import]').first(), [
    { name: 'panel', selector: '.panel' },
    { name: 'title', selector: '.title' },
    { name: 'source', selector: '.source' },
    { name: 'close', selector: '.close' }
  ])
  dialog.shot = 'dialog.png'
  control('dialog').shots.push('dialog.png')
  control('dialog').measure.controls = dialog
  console.log('dialog: full viewport')
  await page.click('[data-testid=figma-close]')
  await page.waitForTimeout(500)

  await openClassicSettings()
  const onRow = page.locator('label.setting').filter({ has: page.locator('input[aria-label="Anonymous usage counts"]') }).first()
  await shot('switch', onRow, [
    { name: 'switch', selector: '.switch' },
    { name: 'input', selector: 'input[role=switch]' },
    { name: 'track', selector: '.track' }
  ], 6, 'switch-on')
  control('switch').measure.controls = {}
  const knobOf = (row) => row.locator('.track').evaluate((el) => {
    const cs = getComputedStyle(el, '::after')
    return { top: cs.top, left: cs.left, width: cs.width, height: cs.height, borderRadius: cs.borderRadius, backgroundColor: cs.backgroundColor, transform: cs.transform }
  })
  control('switch').measure.controls.on = {
    row: await stylesOf(onRow),
    check: await stylesOf(onRow.locator('input[role=switch]')),
    track: await stylesOf(onRow.locator('.track')),
    knob: await knobOf(onRow)
  }
  const offRow = page.locator('label.setting').filter({ has: page.locator('input[aria-label="Carry my work to Cloud and my other computers"]') }).first()
  await shot('switch', offRow, [
    { name: 'switch', selector: '.switch' },
    { name: 'track', selector: '.track' }
  ], 6, 'switch-off')
  control('switch').measure.controls.off = {
    row: await stylesOf(offRow),
    check: await stylesOf(offRow.locator('input[role=switch]')),
    track: await stylesOf(offRow.locator('.track')),
    knob: await knobOf(offRow)
  }

  const selectRow = page.locator('label.setting').filter({ has: page.locator('select') }).first()
  await shot('select', selectRow, [
    { name: 'select', selector: 'select' }
  ], 6, 'select-settings')
  control('select').measure.controls.settings = await stylesOf(selectRow.locator('select'))

  const fieldRow = page.locator('label.setting').filter({ has: page.locator('input[type=text]') }).first()
  await shot('field', fieldRow, [
    { name: 'input', selector: 'input[type=text]' }
  ], 6, 'field-settings-classic')
  control('field').measure.controls.settingsClassic = await stylesOf(fieldRow.locator('input[type=text]'))

  measures.unreached = {
    rich_text: {
      why: 'not reachable in the live UI without typing in chat or creating a board; read from source',
      source: 'inspect/src/webview/BoardText.svelte and AiPanel.svelte .agent markdown CSS',
      measured_from_source: {
        body: { fontSize: '13.5px', lineHeight: '1.5', color: 'var(--ui-text)' },
        heading: { fontSize: '15px', fontWeight: '600', lineHeight: '1.35' },
        quote: { paddingLeft: '10px', color: 'var(--ui-text-2)' },
        code: { fontFamily: 'var(--ui-mono)', fontSize: '12.5px', background: 'var(--ui-input)', borderRadius: '4px', padding: '8px' },
        listItem: { marginBottom: '6px' },
        boardText: { fontFamily: 'inherit', fontSize: '28px', fontWeight: '500', lineHeight: '1.25' }
      },
      note: 'Blood 0.0.23 text boxes take one font per box: inline bold, italic and inline code inside a sentence cannot be drawn'
    }
  }
} finally {
  try {
    await page.keyboard.press('Escape')
    if (openedDesignTab) {
      const tab = page.locator('[data-testid=tab]').filter({ hasText: 'design system' })
      if (await tab.count()) await tab.locator('[data-testid=tab-close]').dispatchEvent('click')
    }
    await ensureLayout(originalLayout)
    if (originalLayout === 'Chat') {
      const hand = page.locator('[data-testid=pill-hand]')
      if (await hand.count()) await hand.click()
    }
  } catch (error) {
    console.error('restore failed:', String(error).slice(0, 200))
  }
  writeFileSync(join(OUT, 'measures.json'), JSON.stringify(measures, null, 2))
  await browser.close()
  console.log('wrote', join(OUT, 'measures.json'))
}
