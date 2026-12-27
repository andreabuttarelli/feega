export default async (page) => {
  const shot = (name, clip) => page.screenshot({ path: `gallery/${name}.png`, ...(clip ? { clip } : {}) })
  const wait = (ms) => page.waitForTimeout(ms)
  const press = async (locator) => {
    const b = await locator.boundingBox()
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2)
    await wait(280)
  }

  await press(page.getByRole('button', { name: 'close menu' }))
  await wait(300)
  console.log('menu closed:', await page.getByRole('button', { name: 'open menu' }).count())
  await press(page.getByRole('button', { name: 'open menu' }))
  await wait(300)
  const search = page.locator('#access input[aria-label="Search everything"]')
  await search.click()
  await page.keyboard.type('board')
  await wait(300)
  console.log('search board:', await page.getByRole('button', { name: 'boards' }).count(), await page.getByRole('button', { name: 'add' }).count())
  await shot('act-menu')
  await search.click()
  await page.keyboard.press('Meta+A')
  await page.keyboard.press('Backspace')
  await wait(200)

  const field = page.locator('#access input[aria-label="My relay"]').first()
  await field.click()
  await page.keyboard.type('!')
  await wait(300)

  const sw = page.getByRole('button', { name: 'Anonymous usage counts' })
  const swBox = await sw.boundingBox()
  await press(sw)
  await wait(300)

  const sliderBox = await page.evaluate(() => {
    const b = [...document.querySelectorAll('#access button')].find((e) => Math.abs(e.getBoundingClientRect().width - 224) < 1 && Math.abs(e.getBoundingClientRect().height - 14) < 1)
    const r = b.getBoundingClientRect()
    return { x: r.x, y: r.y, w: r.width, h: r.height }
  })
  const y = sliderBox.y + sliderBox.h / 2
  await page.mouse.move(sliderBox.x + 0.4 * (sliderBox.w - 14) + 7, y)
  await page.mouse.down()
  await page.mouse.move(sliderBox.x + 0.8 * (sliderBox.w - 14) + 7, y, { steps: 8 })
  await page.mouse.up()
  await wait(400)
  await shot('act-slider', { x: 0, y: Math.max(0, sliderBox.y - 46), width: 1024, height: 90 })

  await press(page.getByRole('button', { name: 'Extra bold 800' }))
  await wait(400)
  const selName = await page.getByRole('button', { name: 'Extra bold 800 ⌄' }).count()
  console.log('select picked:', selName)

  const cells = await page.evaluate(() => [...document.querySelectorAll('#access button')].map((e) => {
    const r = e.getBoundingClientRect()
    return { x: r.x, y: r.y, w: r.width, h: r.height }
  }).filter((r) => r.w > 18 && r.w < 20 && r.h > 18 && r.h < 20).sort((a, b) => (Math.abs(a.y - b.y) > 1 ? a.y - b.y : a.x - b.x)))
  const hexBefore = await page.locator('#access input').evaluateAll((es) => es.map((e) => e.value).find((v) => v.startsWith('#')))
  const cell = cells[2 * 12 + 9]
  await page.mouse.click(cell.x + cell.w / 2, cell.y + cell.h / 2)
  await wait(300)
  const hueCells = await page.evaluate(() => [...document.querySelectorAll('#access button')].map((e) => {
    const r = e.getBoundingClientRect()
    return { x: r.x, y: r.y, w: r.width, h: r.height }
  }).filter((r) => r.w > 9 && r.w < 10 && Math.abs(r.h - 12) < 1).sort((a, b) => a.y - b.y || a.x - b.x))
  const hue = hueCells[4]
  await page.mouse.click(hue.x + hue.w / 2, hue.y + hue.h / 2)
  await wait(300)
  const hexAfter = await page.locator('#access input').evaluateAll((es) => es.map((e) => e.value).find((v) => v.startsWith('#')))
  console.log('colour:', hexBefore, '->', hexAfter)
  console.log('switch moved from', Math.round(swBox.x), 'cells', cells.length, 'hues', hueCells.length)

  await press(page.getByRole('button', { name: 'close dialog' }))
  await wait(400)
  console.log('dialog closed, open button:', await page.getByRole('button', { name: 'open dialog' }).count())
  await shot('act-dialog-closed')
  await press(page.getByRole('button', { name: 'open dialog' }))
  await wait(400)
  console.log('dialog reopened, close button:', await page.getByRole('button', { name: 'Close' }).count())
  await wait(300)
}
