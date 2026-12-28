import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'

const source = fs.readFileSync(new URL('./embeds.js', import.meta.url), 'utf8')
const body = source.match(/const ARC_STEPS[\s\S]*?function panelHoles[\s\S]*?\n}\n/)[0]
const holesIn = (panels) => new Function('panels', `${body}; return panelHoles`)(panels)

function shown(path, x, y) {
  const pts = path.slice('polygon(evenodd, '.length, -1).split(', ').map((p) => p.split(' ').map(parseFloat))
  let inside = false
  pts.forEach(([ax, ay], i) => {
    const [bx, by] = pts[(i + 1) % pts.length]
    if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) inside = !inside
  })
  return inside
}

test('a page is hidden only under the panels above it', () => {
  const panels = [[20, 20, 100, 40], [200, 150, 60, 90]]
  const path = holesIn(panels)(0, 0, 500, 400)

  for (let x = 1; x < 500; x += 7) {
    for (let y = 1; y < 400; y += 7) {
      const covered = panels.some(([px, py, pw, ph]) => x > px && x < px + pw && y > py && y < py + ph)
      assert.equal(shown(path, x, y), !covered, `at ${x},${y}`)
    }
  }
})

test('a pill shaped hole leaves the page visible at its corners', () => {
  const path = holesIn([[100, 100, 200, 40, 20]])(0, 0, 500, 400)
  assert.equal(shown(path, 102, 102), true)
  assert.equal(shown(path, 297, 138), true)
  assert.equal(shown(path, 103, 120), false)
  assert.equal(shown(path, 200, 102), false)
})

test('selection marks never punch the web page, which draws them on top', () => {
  const rule = source.match(/const MARK_FIRST[\s\S]*?const cutsPage[^\n]*\n/)[0]
  const cutsPage = new Function(`const PANEL_FIRST = 200, PANEL_LAST = 299; ${rule}; return cutsPage`)()

  assert.equal(cutsPage({ slotId: 297, visible: true }), true)
  assert.equal(cutsPage({ slotId: 226, visible: true }), false)
  assert.equal(cutsPage({ slotId: 238, visible: true }), false)
})
