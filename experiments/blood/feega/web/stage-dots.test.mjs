import assert from 'node:assert/strict'
import { test } from 'node:test'

globalThis.OffscreenCanvas = class {
  getContext() { return { beginPath() {}, arc() {}, fill() {} } }
}
globalThis.DOMMatrix = class {
  translate() { return this }
  scale() { return this }
}

function inkLog() {
  const log = []
  const ctx = {
    save() {}, restore() {}, beginPath() {}, roundRect() {}, clip() {},
    createPattern: () => ({ setTransform() {} }),
    fill: () => log.push('dots')
  }
  return { ctx, log }
}

const stage = [400, 80, 800, 600]
const surfaces = [{ slotId: 100, visible: true, rect: [412, 90, 24, 24], clip: stage }]

test('dots are painted once, right after the stage background, so what is drawn later covers them', async () => {
  const { armStageDots, paintStageDots } = await import('./stage-dots.js')
  const { ctx, log } = inkLog()
  armStageDots(surfaces)

  paintStageDots(ctx, [0, 0, 1280, 800], 1, 2)
  assert.deepEqual(log, [])
  paintStageDots(ctx, stage, 0, 2)
  assert.deepEqual(log, [])
  paintStageDots(ctx, stage, 1, 2)
  paintStageDots(ctx, stage, 1, 2)

  assert.deepEqual(log, ['dots'])
})

test('a screen without a stage gets no dots', async () => {
  const { armStageDots, paintStageDots } = await import('./stage-dots.js')
  const { ctx, log } = inkLog()
  armStageDots([])

  paintStageDots(ctx, stage, 1, 2)

  assert.deepEqual(log, [])
})
