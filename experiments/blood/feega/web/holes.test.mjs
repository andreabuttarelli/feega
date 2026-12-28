import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'

const source = fs.readFileSync(new URL('./embeds.js', import.meta.url), 'utf8')
const body = source.match(/function panelHoles[\s\S]*?\n}\n/)[0]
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
