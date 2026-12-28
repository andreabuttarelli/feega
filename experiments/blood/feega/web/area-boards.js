export {}

const enc = encodeURIComponent
const cleanId = (value) => String(value ?? '')
const say = (rows) => {
  if (rows.length > 0 && typeof globalThis.feegaSay === 'function') {
    globalThis.feegaSay('boards', rows)
  }
}
const errRow = (reason) => say([`err\t${enc(String(reason ?? 'The board request failed'))}`])

const nativeDefine = Object.defineProperty
Object.defineProperty = function (target, prop, desc) {
  if (target === globalThis && prop === 'feegaSend' && desc && typeof desc.get === 'function') {
    const text = Function.prototype.toString.call(desc.get)
    if (text.includes('dispatchSend')) {
      const originalGet = desc.get
      desc.get = function () {
        const fn = originalGet.call(this)
        if (typeof fn === 'function') {
          fn.__bloodChecks = true
        }
        return fn
      }
    }
    Object.defineProperty = nativeDefine
  }
  return nativeDefine(target, prop, desc)
}

const store = {
  boards: [],
  frames: null,
  openBoard: null,
  history: new Map(),
  restoring: false,
  pendingSelect: null,
  pendingSelectMany: null,
  pendingEdit: null
}

let base = null
let installed = false
let nextId = 0
const waiting = new Map()
let refreshChain = Promise.resolve()
let layer = null
let uiHoles = []
let stageRect = null
const ui = { board: null, selected: [] }
const overlays = new Map()
let surfaceEditorRect = null
let editTarget = null
let editor = null
let surfaceSeen = false
let wantsShow = false

const round = (value) => Math.round(Number(value) || 0)
const kindName = (kind) => String(kind ?? '')

function sendJson(value) {
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  if (typeof base === 'function') {
    base(text)
    return
  }
  const fn = globalThis.feegaSend
  if (typeof fn === 'function') {
    fn(text)
  }
}

function wrapSend(next) {
  return (json) => {
    let message = null
    try {
      message = JSON.parse(json)
    } catch {
      message = null
    }
    if (message && message.kind === 'boards-cmd') {
      runCommand(message)
      return
    }
    next(json)
  }
}

function installSend() {
  if (installed) {
    return
  }
  installed = true
  const current = globalThis.feegaSend
  base = typeof current === 'function' ? current : null
  Object.defineProperty(globalThis, 'feegaSend', {
    configurable: true,
    get() {
      if (!base) {
        return undefined
      }
      const wrapped = wrapSend(base)
      if (base.__bloodChecks) {
        wrapped.__bloodChecks = true
      }
      return wrapped
    },
    set(fn) {
      base = typeof fn === 'function' ? fn : null
    }
  })
}

function ask(request) {
  const id = ++nextId
  return new Promise((resolve) => {
    waiting.set(id, resolve)
    sendJson({ kind: 'boards', id, ask: request })
  })
}

function boardOf(id) {
  return store.boards.find((one) => one.id === id) ?? null
}

function historyOf(id) {
  let one = store.history.get(id)
  if (!one) {
    one = { past: [], future: [] }
    store.history.set(id, one)
  }
  return one
}

function snapshotItems(items) {
  return JSON.parse(JSON.stringify(items ?? []))
}

function sameItem(a, b) {
  return (
    a.id === b.id &&
    a.kind === b.kind &&
    a.x === b.x &&
    a.y === b.y &&
    a.w === b.w &&
    a.h === b.h &&
    (a.name ?? '') === (b.name ?? '') &&
    (a.author ?? '') === (b.author ?? '') &&
    (a.source ?? '') === (b.source ?? '') &&
    Boolean(a.hidden) === Boolean(b.hidden) &&
    Boolean(a.locked) === Boolean(b.locked) &&
    (a.content ?? '') === (b.content ?? '')
  )
}

function sameItems(a, b) {
  if (!a || !b || a.length !== b.length) {
    return false
  }
  for (let i = 0; i < a.length; i += 1) {
    if (!sameItem(a[i], b[i])) {
      return false
    }
  }
  return true
}

function recordHistory(previous, next) {
  if (store.restoring) {
    return
  }
  for (const board of next) {
    const before = previous.get(board.id)
    if (!before) {
      continue
    }
    if (sameItems(before.items, board.items)) {
      continue
    }
    const history = historyOf(board.id)
    history.past.push(snapshotItems(before.items))
    if (history.past.length > 40) {
      history.past.shift()
    }
    history.future = []
  }
}

function framesRow() {
  const frames = store.frames
  if (frames && frames.ok) {
    return `frames\t1\t${String(frames.ext ?? '')}\t`
  }
  const reason = frames && typeof frames.reason === 'string' && frames.reason.length > 0 ? frames.reason : ''
  return `frames\t0\t\t${enc(reason)}`
}

function boardRows(extra) {
  const rows = ['reset', framesRow()]
  const open = boardOf(store.openBoard)
  const history = open ? historyOf(open.id) : null
  rows.push(`undo\t${history && history.past.length > 0 ? 1 : 0}\t${history && history.future.length > 0 ? 1 : 0}`)
  for (const board of store.boards) {
    rows.push(`b\t${cleanId(board.id)}\t${enc(board.title ?? '')}\t${(board.items ?? []).length}`)
    for (const item of board.items ?? []) {
      rows.push(
        [
          'i',
          board.id,
          item.id,
          kindName(item.kind),
          round(item.x),
          round(item.y),
          round(item.w),
          round(item.h),
          enc(item.name ?? ''),
          item.hidden ? 1 : 0,
          item.locked ? 1 : 0,
          enc(item.source ?? ''),
          enc(item.author ?? '')
        ].join('\t')
      )
      if (item.kind !== 'image') {
        rows.push(['c', board.id, item.id, enc(item.content ?? '')].join('\t'))
      }
    }
  }
  if (store.openBoard) {
    rows.push(`open\t${store.openBoard}`)
  }
  const extraRows = extra ?? {}
  if (extraRows.show) {
    rows.push('show')
  }
  if (extraRows.focusItem) {
    rows.push(`focusitem\t${extraRows.focusItem}`)
  }
  if (extraRows.editId) {
    rows.push(`edit\t${extraRows.editId}`)
  }
  if (extraRows.selectMany && extraRows.selectMany.length > 0) {
    rows.push(`select\t${extraRows.selectMany.join(',')}`)
  }
  return rows
}

function takeList(reply, focus) {
  if (!reply || !reply.ok) {
    errRow(reply?.reason)
    return
  }
  const previous = new Map(store.boards.map((one) => [one.id, one]))
  const next = Array.isArray(reply.boards) ? reply.boards : []
  store.frames = reply.frames ?? null
  recordHistory(previous, next)
  store.boards = next
  if (focus) {
    store.openBoard = focus
  }
  if (store.openBoard && !boardOf(store.openBoard)) {
    store.openBoard = null
  }
  const currentBoard = boardOf(store.openBoard)
  const existing = new Set((currentBoard?.items ?? []).map((one) => one.id))
  ui.board = store.openBoard
  ui.selected = ui.selected.filter((id) => existing.has(id))
  const focusItem = store.pendingSelect
  const selectMany = store.pendingSelectMany
  const editId = store.pendingEdit
  store.pendingSelect = null
  store.pendingSelectMany = null
  store.pendingEdit = null
  if (focusItem) {
    ui.selected = [focusItem]
  }
  if (selectMany) {
    ui.selected = selectMany.slice()
  }
  if (editId) {
    ui.selected = [editId]
  }
  if (editId) {
    const board = boardOf(store.openBoard)
    const item = board?.items.find((one) => one.id === editId)
    if (item) {
      editTarget = { board: board.id, item: item.id, kind: item.kind, initial: item.content ?? '' }
    }
  }
  const show = wantsShow
  wantsShow = false
  say(boardRows({ show, focusItem, editId, selectMany }))
}

function refresh(focus) {
  refreshChain = refreshChain.then(async () => {
    const reply = await ask({ op: 'list' })
    takeList(reply, focus)
    return reply
  })
  return refreshChain
}

function nextFreeBoardId(title) {
  const baseId =
    String(title ?? '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'board'
  const taken = new Set(store.boards.map((one) => one.id))
  if (!taken.has(baseId)) {
    return baseId
  }
  for (let n = 2; ; n += 1) {
    const id = `${baseId}-${n}`
    if (!taken.has(id)) {
      return id
    }
  }
}

function itemExt(item) {
  const parts = String(item.source ?? '').split('.')
  return parts.length > 1 ? parts[parts.length - 1] : undefined
}

function addPayload(boardId, item) {
  const input = {
    kind: item.kind,
    content: item.content ?? '',
    id: item.id,
    x: item.x,
    y: item.y,
    w: item.w,
    h: item.h,
    author: item.author ?? null
  }
  if (item.name) {
    input.name = item.name
  }
  const ext = itemExt(item)
  if (ext) {
    input.ext = ext
  }
  return { op: 'add', board: boardId, item: input }
}

async function runOps(ops) {
  for (const op of ops) {
    const reply = await ask(op)
    if (!reply || !reply.ok) {
      errRow(reply?.reason)
      return false
    }
  }
  return true
}

function diffOps(boardId, fromItems, toItems) {
  const had = new Map((fromItems ?? []).map((one) => [one.id, one]))
  const has = new Map((toItems ?? []).map((one) => [one.id, one]))
  const ops = []
  const gone = (fromItems ?? []).filter((one) => !has.has(one.id)).map((one) => one.id)
  if (gone.length > 0) {
    ops.push({ op: 'remove', board: boardId, ids: gone })
  }
  const made = (toItems ?? []).filter((one) => !had.has(one.id))
  for (const item of made) {
    ops.push(addPayload(boardId, item))
  }
  const moved = (toItems ?? []).filter((one) => {
    const before = had.get(one.id)
    return before && (before.x !== one.x || before.y !== one.y || before.w !== one.w || before.h !== one.h)
  })
  if (moved.length > 0) {
    ops.push({
      op: 'place',
      board: boardId,
      boxes: moved.map((one) => ({ id: one.id, x: one.x, y: one.y, w: one.w, h: one.h }))
    })
  }
  for (const item of toItems ?? []) {
    const before = had.get(item.id)
    if (!before) {
      continue
    }
    const patch = {}
    if ((before.content ?? '') !== (item.content ?? '')) {
      patch.content = item.content ?? ''
    }
    if ((before.name ?? '') !== (item.name ?? '')) {
      patch.name = item.name ?? ''
    }
    if (Boolean(before.hidden) !== Boolean(item.hidden)) {
      patch.hidden = Boolean(item.hidden)
    }
    if (Boolean(before.locked) !== Boolean(item.locked)) {
      patch.locked = Boolean(item.locked)
    }
    if (Object.keys(patch).length > 0) {
      ops.push({ op: 'update', board: boardId, id: item.id, patch })
    }
  }
  const wantOrder = (toItems ?? []).map((one) => one.id)
  const haveOrder = (fromItems ?? []).map((one) => one.id)
  const sortedHave = haveOrder.filter((id) => wantOrder.includes(id))
  const addedAfter = wantOrder.filter((id) => !haveOrder.includes(id))
  if (wantOrder.join('\u0000') !== [...sortedHave, ...addedAfter].join('\u0000')) {
    ops.push({ op: 'order', board: boardId, ids: wantOrder })
  }
  return ops
}

async function undoBoard(boardId) {
  const board = boardOf(boardId)
  const history = historyOf(boardId)
  if (!board || history.past.length === 0) {
    return
  }
  const target = history.past.pop()
  history.future.push(snapshotItems(board.items))
  store.restoring = true
  try {
    await runOps(diffOps(boardId, board.items, target))
    await refresh()
  } finally {
    store.restoring = false
  }
}

async function redoBoard(boardId) {
  const board = boardOf(boardId)
  const history = historyOf(boardId)
  if (!board || history.future.length === 0) {
    return
  }
  const target = history.future.pop()
  history.past.push(snapshotItems(board.items))
  store.restoring = true
  try {
    await runOps(diffOps(boardId, board.items, target))
    await refresh()
  } finally {
    store.restoring = false
  }
}

async function newBoard() {
  const reply = await ask({ op: 'create', title: 'Untitled board' })
  if (!reply || !reply.ok || !reply.board) {
    errRow(reply?.reason)
    return
  }
  store.openBoard = reply.board.id
  await refresh()
}

async function renameBoard(boardId, title) {
  const reply = await ask({ op: 'rename', board: boardId, title })
  if (!reply || !reply.ok || !reply.board) {
    errRow(reply?.reason)
    return
  }
  const focused = store.openBoard === boardId
  if (focused) {
    store.openBoard = reply.board.id
  }
  await refresh(focused ? reply.board.id : undefined)
}

async function deleteBoard(boardId) {
  const reply = await ask({ op: 'delete', board: boardId })
  if (!reply || !reply.ok) {
    errRow(reply?.reason)
    return
  }
  if (store.openBoard === boardId) {
    store.openBoard = null
  }
  store.history.delete(boardId)
  await refresh()
}

async function duplicateBoard(boardId) {
  const source = boardOf(boardId)
  if (!source) {
    return
  }
  const reply = await ask({ op: 'create', title: `${source.title} copy` })
  if (!reply || !reply.ok || !reply.board) {
    errRow(reply?.reason)
    return
  }
  for (const item of source.items ?? []) {
    const added = await ask(addPayload(reply.board.id, item))
    if (!added || !added.ok) {
      errRow(added?.reason)
      break
    }
  }
  store.openBoard = reply.board.id
  await refresh()
}

async function duplicateItems(boardId, ids) {
  const board = boardOf(boardId)
  if (!board || !Array.isArray(ids) || ids.length === 0) {
    return
  }
  const made = []
  for (const item of board.items ?? []) {
    if (!ids.includes(item.id)) {
      continue
    }
    const copy = {
      kind: item.kind,
      content: item.content ?? '',
      x: round(item.x) + 32,
      y: round(item.y) + 32,
      w: item.w,
      h: item.h,
      author: item.author ?? null,
      name: item.name ?? '',
      source: item.source ?? ''
    }
    const payload = addPayload(boardId, copy)
    delete payload.item.id
    const reply = await ask(payload)
    if (reply && reply.ok && reply.item) {
      made.push(reply.item.id)
    }
  }
  store.pendingSelectMany = made
  ui.selected = made.slice()
  await refresh()
}

const BASE = () => (globalThis.feegaEngine && globalThis.feegaEngine.url) || ''

function pageUrlOf(route, base) {
  const parsed = new URL(base)
  const prefix = parsed.pathname.replace(/\/$/, '')
  return new URL(prefix + route, base).toString()
}

function parseJsonText(text) {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

function overlayNote(text) {
  const note = document.createElement('div')
  note.textContent = text
  note.style.cssText = 'display:flex;align-items:center;justify-content:center;width:100%;height:100%;color:#b9b4aa;font:13px "Feega Layout",system-ui,sans-serif;text-align:center;padding:12px;box-sizing:border-box'
  return note
}

function componentSpecOf(content) {
  const spec = parseJsonText(content)
  if (!spec || typeof spec.file !== 'string' || !Array.isArray(spec.variants)) {
    return null
  }
  return spec
}

function frameUrlOf(board, item, base) {
  if (!base) {
    return null
  }
  const params = new URLSearchParams({
    file: `.feega/boards/${board.id}/${item.source}`,
    name: '',
    bare: '1',
    live: '1'
  })
  return pageUrlOf(`/__feega/mount?${params.toString()}`, base)
}

function viewUrlOf(item, base) {
  if (!base) {
    return null
  }
  const state = parseJsonText(item.content ?? '')
  if (!state || typeof state.route !== 'string') {
    return null
  }
  return pageUrlOf(state.route, base)
}

function componentUrlOf(item, base) {
  if (!base) {
    return null
  }
  const spec = componentSpecOf(item.content ?? '')
  if (!spec) {
    return null
  }
  const variants = JSON.stringify((spec.variants ?? []).map((one) => ({ name: one.name, props: one.props })))
  const params = new URLSearchParams({
    file: spec.file,
    name: typeof spec.export === 'string' ? spec.export : '',
    fit: '1',
    row: '1',
    variants,
    rev: '1',
    live: '1'
  })
  if (typeof spec.width === 'number' && spec.width > 0) {
    params.set('width', String(spec.width))
  }
  return pageUrlOf(`/__feega/mount?${params.toString()}`, base)
}

function makeOverlay(item, board) {
  const el = document.createElement('div')
  el.style.cssText = 'position:absolute;left:0;top:0;overflow:hidden;pointer-events:none'
  if (item.kind === 'image') {
    const img = document.createElement('img')
    img.src = item.content ?? ''
    img.alt = item.name || item.id
    img.draggable = false
    img.style.cssText = 'display:block;width:100%;height:100%;object-fit:contain;object-position:top left;pointer-events:none'
    el.append(img)
    return el
  }
  const base = BASE()
  let url = null
  if (item.kind === 'frame') {
    url = frameUrlOf(board, item, base)
  } else if (item.kind === 'view') {
    url = viewUrlOf(item, base)
  } else if (item.kind === 'component') {
    url = componentUrlOf(item, base)
  }
  if (!url) {
    if (item.kind === 'component' && !componentSpecOf(item.content ?? '')) {
      el.append(overlayNote('Component not found'))
    } else {
      el.append(overlayNote('Start the app to see this frame'))
    }
    return el
  }
  el.append(overlayNote('Rendering…'))
  const frame = document.createElement('iframe')
  frame.title = item.name || item.id
  frame.style.cssText = `display:block;border:0;background:#fff;transform-origin:0 0;pointer-events:none;width:${item.w}px;height:${item.h}px`
  frame.src = url
  frame.addEventListener('load', () => {
    const note = el.querySelector('div')
    if (note && note.textContent === 'Rendering…') {
      note.remove()
    }
  })
  el.append(frame)
  return el
}

function rectPolygon(outer, holes) {
  const [ox, oy, ow, oh] = outer
  let d = `M${ox} ${oy} H${ox + ow} V${oy + oh} H${ox} Z`
  for (const [hx, hy, hw, hh] of holes) {
    const x0 = Math.max(ox, hx)
    const y0 = Math.max(oy, hy)
    const x1 = Math.min(ox + ow, hx + hw)
    const y1 = Math.min(oy + oh, hy + hh)
    if (x1 - x0 < 0.5 || y1 - y0 < 0.5) {
      continue
    }
    d += ` M${x0} ${y0} H${x1} V${y1} H${x0} Z`
  }
  return `path(evenodd, "${d}")`
}

function placeOne(el, surface, item) {
  const [x, y, w, h] = surface.rect
  const clip = surface.clip ?? [0, 0, innerWidth, innerHeight]
  const [cx, cy, cw, ch] = clip
  const left = Math.max(x, cx)
  const top = Math.max(y, cy)
  const right = Math.min(x + w, cx + cw)
  const bottom = Math.min(y + h, cy + ch)
  if (right <= left || bottom <= top || w <= 0 || h <= 0) {
    el.style.display = 'none'
    return
  }
  el.style.display = ''
  el.style.left = `${x}px`
  el.style.top = `${y}px`
  el.style.width = `${w}px`
  el.style.height = `${h}px`
  const holes = uiHoles.map(([hx, hy, hw, hh]) => [hx - x, hy - y, hw, hh])
  el.style.clipPath = rectPolygon([left - x, top - y, right - left, bottom - top], holes)
  const frame = el.querySelector('iframe')
  if (frame && item && item.w > 0) {
    frame.style.transform = `scale(${w / item.w})`
  }
}

function ensureLayer() {
  if (layer && layer.isConnected) {
    return layer
  }
  const labels = document.getElementById('labels')
  const after = labels?.nextElementSibling ?? null
  layer = document.createElement('div')
  layer.id = 'boards-layer'
  layer.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden'
  if (after && after.parentElement) {
    after.after(layer)
  } else {
    document.getElementById('surface')?.append(layer)
  }
  return layer
}

function closeEditor(save) {
  const el = editor
  const target = editTarget
  editor = null
  editTarget = null
  surfaceEditorRect = null
  if (el) {
    if (save && target && el.tagName) {
      const value = el.value
      void saveEditor(target, value)
    }
    el.remove()
  }
  say(['editdone'])
}

async function saveEditor(target, value) {
  const board = boardOf(target.board)
  const item = board?.items.find((one) => one.id === target.item)
  if (!item) {
    return
  }
  let content = value
  if (target.kind === 'link') {
    const typed = String(value ?? '').trim()
    if (typed === '') {
      return
    }
    const url = /^https?:\/\//i.test(typed) ? typed : `https://${typed}`
    let domain = ''
    try {
      domain = new URL(url).hostname.replace(/^www\./, '')
    } catch {
      return
    }
    content = JSON.stringify({ url, title: '', domain, image: '' })
  }
  if (content === (target.initial ?? '') || content === (item.content ?? '')) {
    return
  }
  const reply = await ask({ op: 'update', board: target.board, id: target.item, patch: { content } })
  if (!reply || !reply.ok) {
    errRow(reply?.reason)
  }
  await refresh()
}

function editorStyle(kind, rect, item) {
  const zoom = item && item.w > 0 ? rect[2] / item.w : 1
  if (kind === 'doc') {
    return `position:absolute;left:${rect[0]}px;top:${rect[1]}px;width:${rect[2]}px;height:${rect[3]}px;box-sizing:border-box;resize:none;border:0;outline:${2 * zoom}px solid #1f5eff;border-radius:${10 * zoom}px;padding:${28 * zoom}px ${32 * zoom}px;background:#141414;color:#f1efe9;font:${16 * zoom}px/${1.5} ui-monospace,Menlo,monospace;pointer-events:auto`
  }
  if (kind === 'link') {
    const height = Math.max(24, 40 * zoom)
    return `position:absolute;left:${rect[0]}px;top:${rect[1]}px;width:${rect[2]}px;height:${height}px;box-sizing:border-box;resize:none;border:1px solid #1f5eff;outline:none;border-radius:${4 * zoom}px;padding:${6 * zoom}px ${8 * zoom}px;background:#1f1f1f;color:#f1efe9;font:${18 * zoom}px "Feega Layout",system-ui,sans-serif;pointer-events:auto`
  }
  return `position:absolute;left:${rect[0]}px;top:${rect[1]}px;width:${rect[2]}px;height:${Math.max(rect[3], 44)}px;box-sizing:border-box;resize:none;border:0;outline:${2 * zoom}px solid #1f5eff;outline-offset:${4 * zoom}px;padding:0;background:#1d1d1d;color:#f1efe9;font:${500} ${28 * zoom}px/${1.25} "Feega Layout",system-ui,sans-serif;white-space:pre-wrap;overflow:hidden;pointer-events:auto`
}

function placeEditor(surface) {
  if (!editTarget) {
    return
  }
  const board = boardOf(editTarget.board)
  const item = board?.items.find((one) => one.id === editTarget.item)
  if (!board || !item) {
    closeEditor(false)
    return
  }
  surfaceEditorRect = surface.rect
  if (!editor) {
    const kind = editTarget.kind
    const el = kind === 'link' ? document.createElement('input') : document.createElement('textarea')
    if (kind === 'link') {
      el.type = 'url'
      el.spellcheck = false
      el.value = item.content ? parseJsonText(item.content)?.url ?? '' : ''
    } else {
      el.spellcheck = false
      el.value = item.content ?? ''
    }
    el.setAttribute('aria-label', kind === 'doc' ? 'Markdown' : kind === 'link' ? 'Link address' : 'Text')
    el.addEventListener('blur', () => {
      if (editor === el) {
        closeEditor(true)
      }
    })
    el.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' || (event.key === 'Enter' && kind === 'link')) {
        event.preventDefault()
        event.stopPropagation()
        el.blur()
      }
    })
    el.style.cssText = editorStyle(kind, surface.rect, item)
    ensureLayer().append(el)
    editor = el
    el.focus()
    if (kind === 'text' && el.value === 'Text') {
      el.select()
    } else if (kind !== 'link' && el.setSelectionRange) {
      el.setSelectionRange(el.value.length, el.value.length)
    }
    return
  }
  editor.style.cssText = editorStyle(editTarget.kind, surface.rect, item)
}

const PANEL_EDIT = 239
const PANEL_ITEM_FIRST = 240
const PANEL_ITEM_LAST = 299

function placeBoardSurfaces(list) {
  const layerNow = ensureLayer()
  let hasStage = false
  for (const surface of list) {
    if (surface.visible && surface.slotId === 220) {
      stageRect = surface.rect
      hasStage = true
    }
  }
  if (!hasStage) {
    stageRect = null
  }
  const holes = []
  for (const surface of list) {
    if (!surface.visible) continue
    if (surface.slotId >= 225 && surface.slotId <= 229) {
      holes.push(surface.rect)
    }
  }
  uiHoles = holes
  let editorSeen = false
  const seen = new Set()
  for (const surface of list) {
    const slot = surface.slotId
    if (!surface.visible) {
      continue
    }
    if (slot === PANEL_EDIT) {
      editorSeen = true
      placeEditor(surface)
      continue
    }
    if (slot < PANEL_ITEM_FIRST || slot > PANEL_ITEM_LAST) {
      continue
    }
    const index = slot - PANEL_ITEM_FIRST
    if (!store.openBoard) {
      const card = store.boards[index]
      const picture = card && (card.items ?? []).find((one) => one.kind === 'image' && one.content)
      if (!picture) {
        continue
      }
      const key = `grid|${card.id}|${picture.id}|${picture.content.length}`
      let entry = overlays.get(slot)
      if (!entry || entry.key !== key) {
        if (entry) {
          entry.el.remove()
        }
        const el = document.createElement('div')
        el.style.cssText = 'position:absolute;left:0;top:0;overflow:hidden;pointer-events:none'
        const img = document.createElement('img')
        img.src = picture.content
        img.alt = ''
        img.draggable = false
        img.style.cssText = 'display:block;width:100%;height:100%;object-fit:cover;object-position:top left;border-radius:12px;pointer-events:none'
        el.append(img)
        layerNow.append(el)
        entry = { key, el, item: picture }
        overlays.set(slot, entry)
      }
      placeOne(entry.el, surface, picture)
      seen.add(slot)
      continue
    }
    const board = boardOf(store.openBoard)
    if (!board) {
      continue
    }
    const item = (board.items ?? [])[index]
    if (!item || !['image', 'frame', 'view', 'component'].includes(item.kind)) {
      continue
    }
    const key = `${board.id}|${item.id}|${item.kind}|${item.w}|${item.h}|${item.kind === 'image' ? '' : item.content ?? ''}`
    let entry = overlays.get(slot)
    if (!entry || entry.key !== key) {
      if (entry) {
        entry.el.remove()
      }
      const el = makeOverlay(item, board)
      layerNow.append(el)
      entry = { key, el, item }
      overlays.set(slot, entry)
    }
    placeOne(entry.el, surface, item)
    seen.add(slot)
  }
  for (const [slot, entry] of overlays) {
    if (!seen.has(slot)) {
      entry.el.remove()
      overlays.delete(slot)
    }
  }
  if (!editorSeen && editor) {
    closeEditor(false)
  }
}

let placeWrapped = false
function wrapPlaceSurfaces() {
  if (placeWrapped) {
    return
  }
  const previous = globalThis.placeSurfaces
  if (typeof previous !== 'function' || previous.__boardsPlace) {
    return
  }
  placeWrapped = true
  const wrapped = (list) => {
    previous(list)
    placeBoardSurfaces(list)
  }
  wrapped.__boardsPlace = true
  globalThis.placeSurfaces = wrapped
}

wrapPlaceSurfaces()

function startEdit(message) {
  const board = boardOf(message.board)
  const item = board?.items.find((one) => one.id === message.item)
  if (!board || !item || !['text', 'doc', 'link'].includes(item.kind)) {
    return
  }
  if (editor) {
    closeEditor(false)
  }
  ui.board = board.id
  ui.selected = [item.id]
  editTarget = { board: board.id, item: item.id, kind: message.itemKind || item.kind, initial: item.content ?? '' }
}

const exportable = new Set(['text', 'doc', 'link', 'image'])

function drawTextLines(context, text, x, y, width, height, px, ink) {
  context.font = `${px}px "Feega Layout",system-ui,sans-serif`
  context.fillStyle = ink
  context.textBaseline = 'top'
  const paragraphs = String(text ?? '').split('\n')
  let lineY = y
  for (const paragraph of paragraphs) {
    const words = paragraph.split(' ')
    let line = ''
    for (const word of words) {
      const next = line ? `${line} ${word}` : word
      if (line && context.measureText(next).width > width) {
        if (lineY + px * 1.35 > y + height) {
          return
        }
        context.fillText(line, x, lineY)
        lineY += px * 1.35
        line = word
      } else {
        line = next
      }
    }
    if (lineY + px * 1.35 > y + height) {
      return
    }
    context.fillText(line, x, lineY)
    lineY += px * 1.35
  }
}

const loadImage = (src) =>
  new Promise((resolve) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = src
  })

async function itemPicture(item, scale) {
  if (!exportable.has(item.kind)) {
    errRow('Exporting a live frame needs the host capture')
    return null
  }
  const width = Math.max(1, Math.round(item.w * scale))
  const height = Math.max(1, Math.round(item.h * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) {
    errRow('The picture could not be drawn')
    return null
  }
  if (item.kind === 'text') {
    context.fillStyle = '#1d1d1d'
    context.fillRect(0, 0, width, height)
    context.scale(scale, scale)
    drawTextLines(context, item.content, 0, 0, item.w, item.h, 28, '#f1efe9')
    return canvas.toDataURL('image/png').slice('data:image/png;base64,'.length)
  }
  if (item.kind === 'image') {
    const image = await loadImage(item.content ?? '')
    if (image) {
      context.drawImage(image, 0, 0, width, height)
    }
    return canvas.toDataURL('image/png').slice('data:image/png;base64,'.length)
  }
  if (item.kind === 'doc') {
    context.fillStyle = '#141414'
    context.fillRect(0, 0, width, height)
    const pad = 28 * scale
    context.fillStyle = '#f1efe9'
    context.scale(scale, scale)
    drawTextLines(context, String(item.content ?? '').replace(/^#+\s*/gm, ''), pad / scale, pad / scale, item.w - (pad / scale) * 2, item.h - (pad / scale) * 2, 18, '#f1efe9')
    return canvas.toDataURL('image/png').slice('data:image/png;base64,'.length)
  }
  const link = parseJsonText(item.content ?? '')
  context.fillStyle = '#1d1d1d'
  context.fillRect(0, 0, width, height)
  context.scale(scale, scale)
  drawTextLines(context, link?.title || link?.domain || 'Broken link', 0, 0, item.w, 40, 22, '#f1efe9')
  drawTextLines(context, link?.domain ?? '', 0, 28, item.w, 24, 16, '#9db9ff')
  return canvas.toDataURL('image/png').slice('data:image/png;base64,'.length)
}

async function exportItem(boardId, itemId, scale) {
  const board = boardOf(boardId)
  const item = board?.items.find((one) => one.id === itemId)
  if (!board || !item) {
    return
  }
  const png = await itemPicture(item, scale)
  if (!png) {
    return
  }
  const reply = await ask({ op: 'export', board: boardId, id: itemId, scale, png, downloads: true })
  if (!reply || !reply.ok) {
    errRow(reply?.reason)
    return
  }
  const file = reply.saved || reply.file || ''
  say([`saved\t${enc(file)}`])
}

async function runCommand(message) {
  switch (message.op) {
    case 'open':
      store.openBoard = message.board || null
      ui.board = store.openBoard
      ui.selected = []
      if (editor) {
        closeEditor(false)
      }
      break
    case 'sel':
      ui.board = message.board || null
      ui.selected = Array.isArray(message.ids) ? message.ids.slice() : []
      break
    case 'edit':
      startEdit(message)
      break
    case 'editcancel':
      if (editor) {
        closeEditor(false)
      } else {
        editTarget = null
      }
      break
    case 'new-board':
      await newBoard()
      break
    case 'rename-board':
      await renameBoard(message.board, String(message.title ?? ''))
      break
    case 'delete-board':
      await deleteBoard(message.board)
      break
    case 'duplicate-board':
      await duplicateBoard(message.board)
      break
    case 'duplicate-items':
      await duplicateItems(message.board, message.ids ?? [])
      break
    case 'undo':
      await undoBoard(message.board)
      break
    case 'redo':
      await redoBoard(message.board)
      break
    case 'export':
      await exportItem(message.board, message.item, Number(message.scale) || 1)
      break
    case 'image':
      pickImage(message)
      break
  }
}

function chooseImage() {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.style.display = 'none'
    input.addEventListener('change', () => {
      const file = input.files?.[0] ?? null
      input.remove()
      resolve(file)
    })
    document.body.append(input)
    input.click()
  })
}

function imageSize(src) {
  return new Promise((resolve) => {
    const image = new Image()
    image.onload = () => resolve({ w: image.naturalWidth, h: image.naturalHeight })
    image.onerror = () => resolve(null)
    image.src = src
  })
}

function firstSize(natural) {
  const scale = Math.min(1, 480 / Math.max(natural.w, natural.h))
  return { w: Math.max(1, Math.round(natural.w * scale)), h: Math.max(1, Math.round(natural.h * scale)) }
}

function readDataUrl(file) {
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.onerror = () => resolve('')
    reader.readAsDataURL(file)
  })
}

async function pickImage(message) {
  const file = await chooseImage()
  if (!file) {
    return
  }
  const content = await readDataUrl(file)
  if (!content) {
    return
  }
  const natural = await imageSize(content)
  const size = natural ? firstSize(natural) : { w: 360, h: 240 }
  const ext = (file.name.split('.').pop() ?? '').toLowerCase() || (file.type.replace('image/', '').replace('jpeg', 'jpg') || 'png')
  const center = { x: Number(message.x) || 0, y: Number(message.y) || 0 }
  const reply = await ask({
    op: 'add',
    board: message.board,
    item: {
      kind: 'image',
      content,
      x: Math.round(center.x - size.w / 2),
      y: Math.round(center.y - size.h / 2),
      w: size.w,
      h: size.h,
      author: null,
      ext
    }
  })
  if (!reply || !reply.ok) {
    errRow(reply?.reason)
    return
  }
  if (reply.item) {
    store.pendingSelect = reply.item.id
  }
  await refresh()
}

function handleReply(message) {
  const pending = waiting.get(message.id)
  if (pending) {
    waiting.delete(message.id)
    pending(message)
    return
  }
  if (message.id >= 1000000) {
    if (!message.ok) {
      errRow(message.reason)
      void refresh()
      return
    }
    if (message.item && message.item.id) {
      const board = boardOf(store.openBoard)
      const existed = board?.items.some((one) => one.id === message.item.id)
      if (!existed) {
        store.pendingSelect = message.item.id
        if (message.item.kind === 'text' || message.item.kind === 'doc') {
          store.pendingEdit = message.item.id
        }
      }
    }
    void refresh()
  }
}

function handleRoutes(message) {
  const rows = ['routesreset']
  const list = Array.isArray(message.routes) ? message.routes : []
  for (const entry of list) {
    const route = typeof entry === 'string' ? entry : entry?.route
    if (typeof route === 'string' && route.length > 0) {
      rows.push(`route\t${enc(route)}`)
    }
  }
  say(rows)
}

function handleComponents(message) {
  const rows = ['compsreset']
  const list = Array.isArray(message.components) ? message.components : []
  for (const row of list.slice(0, 80)) {
    rows.push(`comp\t${enc(row?.name ?? '')}\t${enc(row?.file ?? '')}`)
  }
  say(rows)
}


function selectedItems() {
  const board = boardOf(ui.board || store.openBoard)
  if (!board) {
    return []
  }
  return (board.items ?? []).filter((one) => ui.selected.includes(one.id) && !one.locked)
}

async function afterWrite(reply) {
  if (!reply || !reply.ok) {
    errRow(reply?.reason)
  }
  await refresh()
}

async function moveSelected(dx, dy) {
  const boardId = ui.board || store.openBoard
  const items = selectedItems()
  if (!boardId || items.length === 0) {
    return
  }
  await afterWrite(
    await ask({
      op: 'place',
      board: boardId,
      boxes: items.map((one) => ({ id: one.id, x: one.x + dx, y: one.y + dy, w: one.w, h: one.h }))
    })
  )
}

async function stackSelected(front) {
  const boardId = ui.board || store.openBoard
  const board = boardOf(boardId)
  const items = selectedItems()
  if (!board || items.length === 0) {
    return
  }
  const ids = new Set(items.map((one) => one.id))
  const chosen = (board.items ?? []).filter((one) => ids.has(one.id)).map((one) => one.id)
  const rest = (board.items ?? []).filter((one) => !ids.has(one.id)).map((one) => one.id)
  ui.selected = [...ui.selected, ...[]].filter((id) => ids.has(id))
  await afterWrite(await ask({ op: 'order', board: boardId, ids: front ? [...rest, ...chosen] : [...chosen, ...rest] }))
}

async function deleteSelected() {
  const boardId = ui.board || store.openBoard
  const ids = selectedItems().map((one) => one.id)
  if (!boardId || ids.length === 0) {
    return
  }
  ui.selected = []
  await afterWrite(await ask({ op: 'remove', board: boardId, ids }))
}

function onKeyDown(event) {
  if (!store.openBoard || !ui.board) {
    return
  }
  const target = event.target
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
    return
  }
  if (editTarget) {
    return
  }
  const key = event.key
  const lower = String(key).toLowerCase()
  const withCmd = event.metaKey || event.ctrlKey
  const board = boardOf(ui.board)
  if (!board) {
    return
  }
  if (key === 'Escape') {
    event.preventDefault()
    ui.selected = []
    say(['escape'])
    return
  }
  if (key === 'Delete' || key === 'Backspace') {
    if (selectedItems().length > 0) {
      event.preventDefault()
      void deleteSelected()
    }
    return
  }
  if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown') {
    if (selectedItems().length > 0) {
      event.preventDefault()
      const step = event.shiftKey ? 10 : 1
      const dx = key === 'ArrowLeft' ? -step : key === 'ArrowRight' ? step : 0
      const dy = key === 'ArrowUp' ? -step : key === 'ArrowDown' ? step : 0
      void moveSelected(dx, dy)
    }
    return
  }
  if (withCmd && lower === 'z') {
    event.preventDefault()
    if (event.shiftKey) {
      void redoBoard(ui.board)
    } else {
      void undoBoard(ui.board)
    }
    return
  }
  if (withCmd && lower === 'y') {
    event.preventDefault()
    void redoBoard(ui.board)
    return
  }
  if (withCmd && lower === 'd') {
    if (selectedItems().length > 0) {
      event.preventDefault()
      void duplicateItems(ui.board, selectedItems().map((one) => one.id))
    }
    return
  }
  if (withCmd && lower === 'a') {
    event.preventDefault()
    ui.selected = (board.items ?? []).filter((one) => !one.hidden).map((one) => one.id)
    say(['selectall'])
    return
  }
  if (withCmd && key === ']') {
    if (selectedItems().length > 0) {
      event.preventDefault()
      void stackSelected(true)
    }
    return
  }
  if (withCmd && key === '[') {
    if (selectedItems().length > 0) {
      event.preventDefault()
      void stackSelected(false)
    }
    return
  }
  if (key === '0') {
    event.preventDefault()
    say(['fit'])
  }
}

addEventListener('contextmenu', (event) => {
  if (!stageRect) {
    return
  }
  const [x0, y0, w, h] = stageRect
  if (event.clientX < x0 || event.clientX > x0 + w || event.clientY < y0 || event.clientY > y0 + h) {
    return
  }
  event.preventDefault()
  say([`context	${Math.round(event.clientX - x0)}	${Math.round(event.clientY - y0)}`])
})

addEventListener('keydown', onKeyDown)

let eventsTapped = false
function tapEvents() {
  if (eventsTapped) {
    return
  }
  eventsTapped = true
  const originalStop = Event.prototype.stopImmediatePropagation
  Event.prototype.stopImmediatePropagation = function () {
    if (!stageRect) {
      return originalStop.call(this)
    }
    if (this.type === 'wheel' && (this.ctrlKey || this.metaKey)) {
      return
    }
    if (this.type === 'keydown' && (this.metaKey || this.ctrlKey) && !this.altKey) {
      return
    }
    return originalStop.call(this)
  }
  addEventListener('wheel', (event) => {
    if (!stageRect || !(event.ctrlKey || event.metaKey)) {
      return
    }
    const [sx, sy, sw, sh] = stageRect
    if (event.clientX < sx || event.clientX > sx + sw || event.clientY < sy || event.clientY > sy + sh) {
      return
    }
    if (uiHoles.some(([hx, hy, hw, hh]) => event.clientX >= hx && event.clientX <= hx + hw && event.clientY >= hy && event.clientY <= hy + hh)) {
      return
    }
    event.preventDefault()
    const factor = Math.min(1.25, Math.max(0.8, Math.exp(-event.deltaY * 0.01)))
    say([`zoom\t${factor}\t${event.clientX - sx}\t${event.clientY - sy}`])
  }, { capture: true, passive: false })
  addEventListener('keydown', (event) => {
    if (!stageRect || !(event.metaKey || event.ctrlKey) || event.altKey) {
      return
    }
    const target = event.target
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
      return
    }
    const key = event.key
    const code = event.code || ''
    if (key === '0' || code === 'Digit0' || code === 'Numpad0') {
      event.preventDefault()
      say(['fit'])
    } else if (key === '+' || key === '=' || code === 'Equal' || code === 'NumpadAdd') {
      event.preventDefault()
      say([`zoom\t1.25\t${stageRect[2] / 2}\t${stageRect[3] / 2}`])
    } else if (key === '-' || key === '_' || code === 'Minus' || code === 'NumpadSubtract') {
      event.preventDefault()
      say([`zoom\t0.8\t${stageRect[2] / 2}\t${stageRect[3] / 2}`])
    }
  }, { capture: true })
}

let wasLinked = false

function onEngine() {
  const linked = Boolean(globalThis.feegaEngine?.linked)
  if (linked) {
    installSend()
    if (!wasLinked) {
      wasLinked = true
      sendJson({ kind: 'routes' })
      void refresh()
    }
    return
  }
  if (!wasLinked) {
    return
  }
  wasLinked = false
  store.boards = []
  store.openBoard = null
  store.history.clear()
  store.frames = null
  if (editor) {
    closeEditor(false)
  }
  for (const entry of overlays.values()) {
    entry.el.remove()
  }
  overlays.clear()
  uiHoles = []
  say(['reset', 'offline'])
}

tapEvents()

addEventListener('feega-message', (event) => {
  const message = event?.detail
  if (!message || typeof message !== 'object') {
    return
  }
  if (message.kind === 'boards-reply') {
    handleReply(message)
  } else if (message.kind === 'board-open') {
    store.openBoard = message.board || null
    store.pendingSelect = message.item || null
    wantsShow = true
    void refresh()
  } else if (message.kind === 'boards-changed') {
    void refresh()
  } else if (message.kind === 'components') {
    handleComponents(message)
  } else if (message.kind === 'routes') {
    handleRoutes(message)
  } else if (message.kind === 'app' && typeof message.route === 'string') {
    say([`approute\t${enc(message.route)}`])
  }
})

addEventListener('feega-engine', onEngine)

if (globalThis.feegaEngine?.linked) {
  onEngine()
}
