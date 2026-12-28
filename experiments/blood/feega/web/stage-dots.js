const DOT_SURFACE = 100
const DOT_INK = '#3a3a3a'
const DOT_RADIUS = 1
const STAGE_CORNER = 22
const SAME_PX = 0.5
let armed = null
let tile = { key: '', canvas: null }

function dotTile(step, scale) {
  const key = `${step}@${scale}`
  if (tile.key === key) { return tile.canvas }
  const side = Math.max(1, Math.round(step * scale))
  const canvas = new OffscreenCanvas(side, side)
  const pen = canvas.getContext('2d')
  pen.fillStyle = DOT_INK
  pen.beginPath()
  pen.arc(side / 2, side / 2, DOT_RADIUS * scale, 0, Math.PI * 2)
  pen.fill()
  tile = { key, canvas }
  return canvas
}

export function armStageDots(surfaces) {
  const dots = surfaces?.find(s => s.slotId === DOT_SURFACE && s.visible)
  armed = dots ? { at: dots.rect, stage: dots.clip } : null
}

export function paintStageDots(ctx, rect, alpha, scale) {
  if (!armed || !(alpha > 0)) { return }
  if (armed.stage.some((edge, i) => Math.abs(edge - rect[i]) > SAME_PX)) { return }
  const [x, y, step] = armed.at
  armed = null
  const side = Math.max(1, Math.round(step * scale))
  const pattern = ctx.createPattern(dotTile(step, scale), 'repeat')
  pattern.setTransform(new DOMMatrix().translate(x - step / 2, y - step / 2).scale(step / side))
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(...rect, STAGE_CORNER)
  ctx.clip()
  ctx.fillStyle = pattern
  ctx.fill()
  ctx.restore()
}

globalThis.armStageDots = armStageDots
globalThis.paintStageDots = paintStageDots
