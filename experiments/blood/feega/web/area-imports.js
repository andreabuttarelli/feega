const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const bit = (b) => (b ? '1' : '0')
const num = (n) => (typeof n === 'number' && Number.isFinite(n) ? String(n) : '0')
const row = (...cells) => cells.map(clean).join('\t')

let open = false
let source = 0
let linked = false
let figmaStep = ''
let loading = false
let figmaView = null
let polling = 0
let lastAccount = ''
let rawSend = null
let wrapped = false

const emit = (rows) => {
  if (rows.length > 0 && globalThis.feegaSay) globalThis.feegaSay('imports', rows)
}

function send(message) {
  if (rawSend) rawSend(typeof message === 'string' ? message : JSON.stringify(message))
}

function wrap() {
  if (wrapped || !globalThis.feegaSend) return
  rawSend = globalThis.feegaSend
  globalThis.feegaSend = (json) => {
    let message
    try { message = JSON.parse(json) } catch { return rawSend(json) }
    if (!message || typeof message !== 'object') return rawSend(json)
    if (message.kind === 'imports-open') {
      open = true
      loading = false
      source = Number(message.source) === 1 ? 1 : 0
      figmaStep = ''
      lastAccount = ''
      emit([row('penpot', '', '', '', '', '', '', '', '', '')])
      send({ kind: 'figma-status' })
      if (source === 1) send({ kind: 'penpot-open' })
      return
    }
    if (message.kind === 'imports-close') {
      open = false
      loading = false
      stopPoll()
      return
    }
    if (message.kind === 'imports-map') {
      const comp = figmaView?.components?.rows?.find((one) => one.id === message.id)
      const map = comp?.mapping?.find((one) => one.from === message.from)
      if (!comp || !map?.link) return
      const values = { ...(map.link.values ?? {}) }
      if (message.value) values[message.option] = message.value
      else delete values[message.option]
      const link = { from: map.link.from, to: map.link.to, ...(Object.keys(values).length ? { values } : {}) }
      rawSend(JSON.stringify({ kind: 'figma-pick', id: message.id, edit: { op: 'map', link } }))
      return
    }
    if (message.kind === 'imports-confirm') {
      rawSend(JSON.stringify({ kind: 'figma-pick', id: message.id, edit: { op: 'confirm' } }))
      return
    }
    if (message.kind === 'imports-batch') {
      for (const pick of message.picks ?? []) rawSend(JSON.stringify(pick))
      return
    }
    if (message.kind === 'figma-apply') {
      if (source === 1) rawSend(JSON.stringify({ kind: 'penpot-apply', keys: message.keys ?? [] }))
      else rawSend(json)
      return
    }
    if (message.kind === 'figma-diff') {
      loading = true
      return rawSend(json)
    }
    if (message.kind === 'figma-import-paste' || message.kind === 'figma-import-file' || message.kind === 'figma-import-pictures') {
      loading = true
      return rawSend(json)
    }
    if (message.kind === 'undo') {
      open = false
      loading = false
      stopPoll()
      return rawSend(json)
    }
    if (message.kind === 'figma-connect') {
      poll()
      return rawSend(json)
    }
    if (message.kind === 'figma-status' || message.kind === 'penpot-open') {
      open = true
      return rawSend(json)
    }
    return rawSend(json)
  }
  wrapped = true
}

function stopPoll() {
  if (polling) { clearInterval(polling); polling = 0 }
}

function poll() {
  if (polling) return
  polling = setInterval(() => {
    if (!open || figmaStep === 'connected' || figmaStep === 'diff' || figmaStep === 'applied') { stopPoll(); return }
    send({ kind: 'figma-status' })
  }, 3000)
}

function quietLine(r) {
  const warnings = Array.isArray(r.warnings) ? r.warnings : []
  const variantNote = /^variant "([^"]+)" (.+)$/
  const variants = warnings.filter((w) => variantNote.test(String(w))).length
  const others = warnings.length - variants
  const parts = []
  if (variants) parts.push(`${variants} of ${r.variants} variants were duplicates or incomplete`)
  if (others) parts.push(`${others === 1 ? '1 thing was' : `${others} things were`} simplified`)
  return parts.join('. ')
}

function questionsLabel(count) {
  return count === 1 ? '1 question' : `${count} questions`
}

const VARIANT_NOTE = /^variant "([^"]+)" (.+)$/
const PLAIN_PHRASES = [
  [/^repeats an earlier combination, dropped$/, (combo) => `${combo} repeated another variant and was left out`],
  [/^does not set (\w+), using (\w+)$/, (combo, found) => `${combo} does not set ${found[1]}, so ${found[2]} is used`],
  [/^names an axis "(\w+)" the set does not define$/, (combo, found) => `${combo} names "${found[1]}", which this component does not have`],
]

function plainNote(warning) {
  const found = VARIANT_NOTE.exec(String(warning))
  if (!found) return String(warning)
  const [, combo, rest] = found
  for (const [pattern, say] of PLAIN_PHRASES) {
    const matched = pattern.exec(rest)
    if (matched) return say(combo, matched)
  }
  return String(warning)
}

function chipOf(rowItem, targets) {
  const asked = rowItem.action === 'link' ? (rowItem.mapping ?? []).filter((map) => map.uncertain) : []
  const target = targets.find((one) => one.file === rowItem.target)
  if (asked.length && !rowItem.confirmed) return questionsLabel(asked.length)
  if (target) return rowItem.action === 'link' ? `Uses your ${target.name}` : `Your ${target.name} exists`
  return quietLine(rowItem)
}

function freshKeys(rows) {
  const list = rows.filter((r) => r.action === 'add' && (r.kind === 'color' || r.kind === 'font'))
  return list.map((r) => `${r.name ?? ''}|${r.mode ?? ''}`)
}

function figmaRows(view) {
  const parts = view.components
  const targets = Array.isArray(parts?.targets) ? parts.targets : []
  const screens = Array.isArray(parts?.screens) ? parts.screens : []
  const applied = view.applied
  const out = [row('figma', view.step ?? '', view.team ?? '', view.connectedBy ?? '', bit(view.canManage), num(view.stamp ?? 0), view.note ?? '', view.error ?? '', bit(Boolean(applied)), applied?.count ?? 0, bit(typeof applied?.components === 'number'), applied?.components ?? 0, applied?.created ?? '', bit(Boolean(parts)), parts?.unsupported ?? '', parts?.error ?? '')]
  for (const token of view.rows ?? []) {
    out.push(row('ftoken', `${token.name ?? ''}|${token.mode ?? ''}`, token.name ?? '', token.mode ?? '', token.kind ?? '', bit(token.figma !== null && token.figma !== undefined), token.figma ?? '', bit(token.code !== null && token.code !== undefined), token.code ?? '', token.action ?? ''))
  }
  for (const key of freshKeys(view.rows ?? [])) out.push(row('fask', key))
  for (const target of targets) {
    out.push(row('ftarget', target.file ?? '', target.name ?? ''))
    for (const prop of target.props ?? []) {
      out.push(row('ftargetprop', target.file ?? '', prop.key ?? ''))
      for (const option of prop.options ?? []) out.push(row('ftargetopt', target.file ?? '', prop.key ?? '', option ?? ''))
    }
  }
  for (const comp of parts?.rows ?? []) {
    const asks = comp.action === 'link' ? (comp.mapping ?? []).filter((map) => map.uncertain) : []
    const chip = chipOf(comp, targets)
    out.push(row('fcomp', comp.id ?? '', comp.name ?? '', comp.variants ?? 0, comp.action ?? '', comp.target ?? '', bit(comp.confirmed), asks.length, chip, bit(asks.length > 0 && !comp.confirmed)))
    for (const map of comp.mapping ?? []) {
      out.push(row('fmap', comp.id ?? '', map.from ?? '', map.label ?? '', map.link?.to ?? '', bit(Boolean(map.uncertain)), bit(map.link?.to !== null && map.link?.to !== undefined)))
      for (const option of map.options ?? []) out.push(row('fmapopt', comp.id ?? '', map.from ?? '', option ?? '', map.link?.values?.[option] ?? ''))
    }
    const note = quietLine(comp)
    if (note) out.push(row('fnote', comp.id ?? '', note))
    for (const variant of comp.shown ?? []) out.push(row('fvar', comp.id ?? '', variant.label ?? ''))
    if (Array.isArray(comp.states) && comp.states.length) out.push(row('fstate', comp.id ?? '', comp.states.join(', ')))
    for (const warning of comp.warnings ?? []) out.push(row('fwarn', comp.id ?? '', plainNote(warning)))
  }
  for (const screen of screens) {
    out.push(row('fscreen', screen.id ?? '', screen.name ?? '', (screen.sizes ?? []).join(' '), screen.mode ?? '', screen.route ?? '', screen.saved ?? '', bit(screen.clash), screen.why ?? '', (screen.warnings ?? []).join(' | ')))
    for (const shot of screen.previews ?? []) out.push(row('fshot', shot.size ?? '', shot.width ?? 0))
  }
  if (applied) {
    for (const miss of applied.skipped ?? []) out.push(row('fskip', miss.name ?? '', miss.mode ?? '', miss.reason ?? ''))
    for (const page of applied.pages ?? []) {
      out.push(row('fmade', page.name ?? '', page.route ?? ''))
      for (const shot of page.previews ?? []) out.push(row('fmshot', shot.size ?? '', shot.width ?? 0))
    }
    for (const board of applied.boards ?? []) {
      out.push(row('fmade', board.name ?? '', 'board'))
      for (const shot of board.previews ?? []) out.push(row('fmshot', shot.size ?? '', shot.width ?? 0))
    }
    for (const made of applied.arrived ?? []) out.push(row('farrived', made.name ?? ''))
  }
  if (parts?.images) {
    out.push(row('fimage', parts.images.saved ?? 0, parts.images.folder ?? ''))
    for (const fail of parts.images.failed ?? []) out.push(row('fimagefail', fail.layer ?? '', fail.reason ?? ''))
  }
  return out
}

function penpotRows(view) {
  const out = [row('penpot', view.step ?? '', view.instance ?? '', view.url ?? '', view.keyFrom ?? '', view.envFor ?? '', view.board ?? '', view.inserted ?? '', view.note ?? '', view.error ?? '')]
  for (const board of view.boards ?? []) out.push(row('pboard', board.id ?? '', board.name ?? '', board.page ?? ''))
  return out
}

function b64(bytes) {
  const chunk = 0x8000
  let out = ''
  for (let at = 0; at < bytes.length; at += chunk) out += String.fromCharCode(...bytes.subarray(at, at + chunk))
  return btoa(out)
}

const takesPaste = () => open && source === 0 && !loading && figmaStep !== 'diff' && figmaStep !== 'applied'
const takesDrop = () => open && source === 0 && !loading && figmaStep !== 'applied'

addEventListener('feega-message', (event) => {
  const message = event.detail
  if (!message || typeof message !== 'object') return
  if (message.kind === 'figma' && message.view) {
    figmaView = message.view
    figmaStep = clean(message.view.step)
    loading = false
    if (figmaStep === 'connected' || figmaStep === 'diff' || figmaStep === 'applied') stopPoll()
    emit(figmaRows(message.view))
  } else if (message.kind === 'penpot' && message.view) {
    emit(penpotRows(message.view))
  } else if (message.kind === 'account') {
    const state = clean(message.state)
    if (open && state === 'signed-in' && state !== lastAccount && figmaStep === 'signed-out') send({ kind: 'figma-status' })
    lastAccount = state
  }
})

function closeImport() {
  if (!open) return
  open = false
  loading = false
  stopPoll()
  emit([row('close', '1')])
}

addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeImport()
})

addEventListener('feega-engine', () => {
  wrap()
  const up = Boolean(globalThis.feegaEngine?.linked)
  if (up !== linked) {
    linked = up
    if (linked && open) {
      send({ kind: 'figma-status' })
      if (source === 1) send({ kind: 'penpot-open' })
    }
  }
})

addEventListener('paste', (event) => {
  if (!takesPaste()) return
  const html = event.clipboardData?.getData('text/html') ?? ''
  if (!html.includes('(figma)')) return
  event.preventDefault()
  loading = true
  emit([row('floading', '1')])
  send({ kind: 'figma-import-paste', html })
})

addEventListener('dragover', (event) => {
  if (open) event.preventDefault()
})

addEventListener('drop', async (event) => {
  if (!open) return
  event.preventDefault()
  if (!takesDrop()) return
  const files = [...(event.dataTransfer?.files ?? [])]
  const figFile = files.find((one) => /\.fig$/i.test(one.name ?? ''))
  if (figFile && takesPaste()) {
    loading = true
    emit([row('floading', '1')])
    const bytes = new Uint8Array(await figFile.arrayBuffer())
    send({ kind: 'figma-import-file', base64: b64(bytes) })
    return
  }
  const pictures = files.filter((one) => /\.(png|jpe?g|gif|webp)$/i.test(one.name ?? ''))
  if (!pictures.length) return
  const encoded = await Promise.all(pictures.map(async (one) => ({ name: one.name, base64: b64(new Uint8Array(await one.arrayBuffer())) })))
  send({ kind: 'figma-import-pictures', files: encoded })
})

export {}
