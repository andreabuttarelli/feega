const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const numOr = (n) => (typeof n === 'number' && Number.isFinite(n) ? n : 0)
const flag = (b) => (b ? '1' : '0')
const csv = (list) => (Array.isArray(list) ? list.map(clean).filter((x) => x !== '').join(',') : '')
const splitCsv = (s) => String(s ?? '').split(',').map((x) => x.trim()).filter(Boolean)

let rawSend = null
let forwardToEngine = null
let booted = false
let wasLinked = false
let seq = 0
let activeLang = null
let lastRoute = '/'
let lastResult = null
let lastDash = null
let lastResultAt = 0
let lastCollections = []
let lastContent = null
let book = {}
let lastRemoved = null
let pendingContentRefresh = false
let uploadInput = null
let overlayOn = false

function syncOverlay() {
  const ov = document.getElementById('access-overlay')
  const need = overlayOn || Boolean(ov && ov.querySelector('input, textarea, select'))
  const kept = document.getElementById('data-base-block')
  if (need && !kept) {
    const style = document.createElement('style')
    style.id = 'data-base-block'
    style.textContent = '#access input, #access textarea, #access select { pointer-events: none !important; }'
    document.head.appendChild(style)
  } else if (!need && kept) {
    kept.remove()
  }
}

function setOverlay(on) {
  overlayOn = on
  syncOverlay()
}

const pendingAsks = new Map()
const entryTexts = new Map()
const entryColls = new Map()
const writeTimers = new Map()
const seoTimers = new Map()
const transTimers = new Map()
const entryTimers = new Map()

function toEngine(obj) {
  const fn = forwardToEngine ?? rawSend
  if (typeof fn === 'function') fn(JSON.stringify(obj))
}

function emit(rows) {
  if (typeof globalThis.feegaSay === 'function' && rows.length > 0) globalThis.feegaSay('data', rows)
}

function note(text) {
  emit([`note\t${clean(text)}`])
}

const ISO_DATETIME = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/

function textOf(value) {
  if (value === null || value === undefined) return ''
  if (typeof value === 'number') return value.toLocaleString('en-US')
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  const iso = typeof value === 'string' ? ISO_DATETIME.exec(value) : null
  return iso ? `${iso[1]} ${iso[2]}` : String(value)
}

function rawTextOf(value) {
  if (value === null || value === undefined) return ''
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  return String(value)
}

function columnTypeOf(types, rows, column) {
  if (types && types[column]) return types[column]
  for (const row of rows) {
    const v = row?.[column]
    if (v === null || v === undefined) continue
    if (typeof v === 'number') return 'number'
    if (typeof v === 'boolean') return 'boolean'
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}([T ]|$)/.test(v)) return 'date'
    return 'text'
  }
  return 'text'
}

function labelOf(key) {
  return String(key).replaceAll('_', ' ')
}

function localeLabel(code) {
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? code
  } catch {
    return code
  }
}

function flattenResult(result) {
  lastResult = result
  const rows = ['dres']
  const show = result?.show ?? {}
  const write = result?.mode === 'write' && result?.write ? result.write : null
  const data = Array.isArray(result?.rows) ? result.rows : []
  lastResultAt = numOr(result?.at)
  const columns = Array.isArray(show.columns) ? show.columns : Object.keys(data[0] ?? {})
  const types = columns.map((c) => columnTypeOf(write?.types, data, c))
  const head = [
    'dreshead',
    clean(result?.id),
    clean(result?.title),
    clean(result?.description),
    clean(result?.shape),
    clean(result?.mode),
    clean(result?.audience),
    clean(result?.source),
    String(numOr(result?.total)),
    String(numOr(result?.at)),
    clean(result?.error ?? ''),
    clean(write?.table ?? ''),
    clean(write?.key ?? ''),
    write ? csv(write.columns) : '',
    write ? columns.map((c) => `${c}:${types[columns.indexOf(c)]}`).join(',') : '',
    clean(show.title ?? ''),
    clean(show.subtitle ?? ''),
    clean(show.body ?? ''),
    clean(show.badge ?? ''),
    clean(show.value ?? ''),
    clean(show.label ?? ''),
    clean(show.x ?? ''),
    clean(show.y ?? ''),
    clean(show.chart ?? ''),
    clean(show.sort ?? ''),
    clean(result?.highlight?.selector ?? ''),
    clean(result?.highlight?.column ?? ''),
  ]
  rows.push(head.join('\t'))
  columns.forEach((c, i) => rows.push(['drescol', clean(c), types[i]].join('\t')))
  data.forEach((row, idx) => {
    rows.push(['drow', String(idx), ...columns.map((c) => clean(textOf(row?.[c])))].join('\t'))
    rows.push(['draw', String(idx), ...columns.map((c) => clean(rawTextOf(row?.[c])))].join('\t'))
  })
  return rows
}

function displayValue(display, value) {
  if (value === null || value === undefined || value === '') return '–'
  if (!display || typeof display !== 'object') return textOf(value)
  const badge = (v) => clean(v)
  switch (display.kind) {
    case 'enum': {
      const found = display.values?.[String(value)]
      return badge(found?.label ?? value)
    }
    case 'badge':
      return badge(value)
    case 'boolean':
      return value === true ? 'Yes' : 'No'
    case 'number': {
      if (typeof value !== 'number') return textOf(value)
      const decimals = display.decimals
      const n = new Intl.NumberFormat('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals ?? 20 }).format(value)
      return display.unit ? `${n} ${display.unit}` : n
    }
    case 'currency': {
      if (typeof value !== 'number' || !display.code) return textOf(value)
      const decimals = display.decimals
      return new Intl.NumberFormat('en-US', { style: 'currency', currency: display.code, ...(decimals !== undefined ? { minimumFractionDigits: decimals, maximumFractionDigits: decimals } : {}) }).format(value)
    }
    case 'percent':
      return typeof value === 'number' ? `${new Intl.NumberFormat('en-US', { minimumFractionDigits: display.decimals ?? 0, maximumFractionDigits: display.decimals ?? 0 }).format(value * 100)}%` : textOf(value)
    case 'date': {
      const t = Date.parse(String(value))
      return Number.isNaN(t) ? textOf(value) : new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(t)
    }
    case 'relative':
      return textOf(value)
    case 'link':
      return clean(display.label ?? value)
    case 'avatar': {
      const parts = String(value).split(/\s+/).filter(Boolean).slice(0, 2)
      return parts.map((p) => (p.match(/\p{L}/u)?.[0] ?? '').toUpperCase()).join('')
    }
    case 'progress': {
      const share = Math.min(1, Math.max(0, typeof value === 'number' ? value : 0))
      return `${Math.round(share * 100)}%`
    }
    case 'code':
      return clean(value)
    case 'longText': {
      const full = String(value)
      return full.length > 120 ? `${full.slice(0, 120)}…` : clean(full)
    }
    default:
      return textOf(value)
  }
}

const escHtml = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

function dashBlockHtml(block) {
  const kind = String(block?.kind ?? '')
  const title = block?.title ? `<h2>${escHtml(block.title)}</h2>` : ''
  if (kind === 'metric') return `<section>${title}<p class="metric">${escHtml(textOf(block.value))}</p>${block.delta === null || block.delta === undefined ? '' : `<p>${escHtml(block.delta)}%</p>`}</section>`
  if (kind === 'table') {
    const cols = Array.isArray(block.columns) ? block.columns : Object.keys(block.rows?.[0] ?? {})
    const head = cols.map((c) => `<th>${escHtml(labelOf(c))}</th>`).join('')
    const body = (block.rows ?? []).map((row) => `<tr>${cols.map((c) => `<td>${escHtml(displayValue(block.display?.[c], row?.[c]))}</td>`).join('')}</tr>`).join('')
    return `<section>${title}<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></section>`
  }
  if (kind === 'markdown') return `<section>${title}<p>${escHtml(block.text ?? '')}</p></section>`
  if (kind === 'button') return `<section>${title}<p>${escHtml(block.label ?? '')}</p></section>`
  if (kind === 'list') {
    const items = (block.items ?? []).map((it) => `<li>${escHtml(it.label)} <span>${escHtml(it.subtitle ?? '')}</span></li>`).join('')
    return `<section>${title}<ul>${items}</ul></section>`
  }
  if (kind === 'top') {
    const items = (block.items ?? []).map((it) => `<li>${escHtml(it.label)} <span>${escHtml(textOf(it.value))}</span></li>`).join('')
    return `<section>${title}<ul>${items}</ul></section>`
  }
  if (kind === 'donut') {
    const items = (block.slices ?? []).map((s) => `<li>${escHtml(s.label)} <span>${escHtml(textOf(s.value))}</span></li>`).join('')
    return `<section>${title}<ul>${items}</ul></section>`
  }
  if (kind === 'funnel') {
    const items = (block.steps ?? []).map((s) => `<li>${escHtml(s.label)} <span>${escHtml(textOf(s.count))}</span></li>`).join('')
    return `<section>${title}<ul>${items}</ul></section>`
  }
  if (kind === 'chart') {
    const legend = (block.series ?? []).map((s) => `<li>${escHtml(s.name)}: ${(s.values ?? []).map((v) => escHtml(textOf(v))).join(', ')}</li>`).join('')
    return `<section>${title}<ul>${legend}</ul></section>`
  }
  if (kind === 'cohort') {
    const head = (block.periods ?? []).map((p) => `<th>${escHtml(p)}</th>`).join('')
    const body = (block.rows ?? []).map((r) => `<tr><th>${escHtml(r.cohort)}</th>${(r.cells ?? []).map((v) => `<td>${escHtml(v === null || v === undefined ? '' : `${v}%`)}</td>`).join('')}</tr>`).join('')
    return `<section>${title}<table><thead><tr><th></th>${head}</tr></thead><tbody>${body}</tbody></table></section>`
  }
  if (kind === 'error') return `<section><p>${escHtml(block.problem ?? 'Error')}</p></section>`
  return title ? `<section>${title}</section>` : ''
}

function dashSnapshot(result) {
  const title = escHtml(result?.title ?? 'View')
  const desc = result?.description ? `<p>${escHtml(result.description)}</p>` : ''
  const sections = (result?.blocks ?? []).map(dashBlockHtml).join('')
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><style>body{margin:0;padding:24px 32px;background:#0b0b0b;color:#f1efe9;font:14px/1.5 system-ui,sans-serif}section{margin:0 0 20px;padding:14px;border:1px solid #2e2e2e;border-radius:10px;background:#1a1a1a}h1{margin:0 0 4px;font-size:22px}h2{margin:0 0 10px;font-size:13px;color:#b9b4aa;font-weight:500}p{margin:4px 0;color:#b9b4aa}.metric{margin:0;font-size:30px;font-weight:600;color:#f1efe9}table{width:100%;border-collapse:collapse;font-size:12px}th,td{padding:6px 8px;border-bottom:1px solid #2e2e2e;text-align:left}th{color:#8b877f;font-weight:500}ul{margin:0;padding:0;list-style:none}li{padding:5px 0;border-bottom:1px solid #2e2e2e;display:flex;justify-content:space-between;gap:12px}span{color:#8b877f}.note{margin-top:24px;font-size:11px;color:#8b877f}</style></head><body><h1>${title}</h1>${desc}${sections}<p class="note">Read-only snapshot. Made with Feega.</p></body></html>`
}

function flattenDash(result) {
  lastDash = result
  const rows = ['dashres']
  rows.push(
    [
      'dashhead',
      clean(result?.id),
      clean(result?.title),
      clean(result?.description),
      clean(result?.state?.range ?? ''),
      flag(result?.state?.compare),
      clean(result?.state?.from ?? ''),
      clean(result?.state?.to ?? ''),
      clean(result?.share?.url ?? ''),
      flag(result?.autoUpdate),
      flag(result?.page),
    ].join('\t')
  )
  for (const range of result?.controls?.ranges ?? []) rows.push(['dashrange', clean(range)].join('\t'))
  for (const f of result?.controls?.filters ?? []) {
    rows.push(['dashfilter', clean(f), clean(result?.state?.filters?.[f] ?? ''), csv(result?.options?.[f] ?? [])].join('\t'))
  }
  const fn = result?.functions
  if (fn) {
    rows.push(['dashfn', clean(fn.file), clean(fn.key), flag(fn.approved), flag(fn.writes), csv(fn.reads ?? []), csv(fn.names ?? []), clean(fn.problem ?? '')].join('\t'))
  }
  ;(result?.blocks ?? []).forEach((block, i) => {
    const kind = clean(block?.kind)
    rows.push(['dblock', String(i), kind, String(numOr(block?.span) || 12), clean(block?.section ?? ''), clean(block?.title ?? '')].join('\t'))
    if (kind === 'metric') {
      rows.push(['dmetric', String(i), block.value === null || block.value === undefined ? '' : textOf(block.value), block.delta === null || block.delta === undefined ? '' : String(block.delta)].join('\t'))
    } else if (kind === 'chart') {
      rows.push(['dchart', String(i), clean(block.chart ?? 'line'), ...(block.labels ?? []).map(clean)].join('\t'))
      ;(block.series ?? []).forEach((s) => rows.push(['dseries', String(i), clean(s.name), flag(s.dashed), ...(s.values ?? []).map((v) => String(numOr(v)))].join('\t')))
    } else if (kind === 'funnel') {
      ;(block.steps ?? []).forEach((s) => rows.push(['dstep', String(i), clean(s.label), String(numOr(s.count)), s.step === null || s.step === undefined ? '' : String(s.step), String(numOr(s.overall))].join('\t')))
    } else if (kind === 'table') {
      const cols = Array.isArray(block.columns) ? block.columns : Object.keys(block.rows?.[0] ?? {})
      const types = cols.map((c) => columnTypeOf(block.writable?.types, block.rows ?? [], c))
      cols.forEach((c, ci) => rows.push(['dtcol', String(i), clean(c), types[ci]].join('\t')))
      ;(block.rows ?? []).forEach((row, ri) => {
        rows.push(['dtrow', String(i), String(ri), ...cols.map((c) => clean(displayValue(block.display?.[c], row?.[c]))), ...cols.map((c) => clean(rawTextOf(row?.[c])))].join('\t'))
      })
      ;(block.rowActions ?? []).forEach((label, ai) => rows.push(['dtact', String(i), String(ai), clean(label)].join('\t')))
    } else if (kind === 'cohort') {
      rows.push(['dcohort', String(i), ...(block.periods ?? []).map(clean)].join('\t'))
      ;(block.rows ?? []).forEach((row) => rows.push(['dcohortrow', String(i), clean(row.cohort), ...(row.cells ?? []).map((v) => (v === null || v === undefined ? '' : String(v)))].join('\t')))
    } else if (kind === 'top') {
      ;(block.items ?? []).forEach((it) => rows.push(['dtop', String(i), clean(it.label), String(numOr(it.value)), it.delta === null || it.delta === undefined ? '' : String(it.delta)].join('\t')))
    } else if (kind === 'donut') {
      ;(block.slices ?? []).forEach((s) => rows.push(['dslice', String(i), clean(s.label), String(numOr(s.value))].join('\t')))
    } else if (kind === 'list') {
      ;(block.items ?? []).forEach((it) => rows.push(['dlistitem', String(i), clean(it.label), clean(it.subtitle ?? '')].join('\t')))
    } else if (kind === 'markdown') {
      rows.push(['dtext', String(i), clean(block.text ?? '')].join('\t'))
    } else if (kind === 'button') {
      rows.push(['dlabel', String(i), clean(block.label ?? '')].join('\t'))
    } else if (kind === 'form') {
      rows.push(['dlabel', String(i), clean(block.submit ?? '')].join('\t'))
      ;(block.fields ?? []).forEach((f) => rows.push(['dfield', String(i), clean(f.name), clean(f.label), clean(f.type ?? 'text')].join('\t')))
    } else if (kind === 'interactive') {
      rows.push(['dtext', String(i), 'interactive card: HTML and JS are not supported in Blood'].join('\t'))
    } else if (kind === 'error') {
      rows.push(['dtext', String(i), clean(block.problem ?? 'Error')].join('\t'))
    }
  })
  return rows
}

function flattenColls(message) {
  const collections = Array.isArray(message?.collections) ? message.collections : []
  lastCollections = collections
  const rows = ['colls']
  for (const c of collections) {
    rows.push(['coll', clean(c.id), clean(c.name), clean(c.tool), clean(c.dir), clean(c.route ?? ''), flag(c.schema), csv((c.locales ?? []).map((l) => l.code))].join('\t'))
    for (const f of c.fields ?? []) rows.push(['collf', clean(c.id), clean(f.key), clean(f.type), flag(f.required), csv(f.options ?? [])].join('\t'))
    for (const e of c.entries ?? []) rows.push(['colle', clean(c.id), clean(e.path), clean(e.slug), clean(e.title), clean(e.date ?? ''), e.draft === null || e.draft === undefined ? '-1' : flag(e.draft), clean(e.locale ?? '')].join('\t'))
  }
  return rows
}

function flattenContent(message) {
  const s = message.state
  lastContent = s
  const rows = ['cstate']
  rows.push(['chead', clean(s.branch ?? ''), clean(s.base ?? ''), clean(s.review ?? ''), clean(s.deploy ?? ''), clean(s.site ?? ''), flag(s.remote), flag(s.team)].join('\t'))
  for (const p of s.problems ?? []) rows.push(['cproblem', clean(p)].join('\t'))
  for (const f of s.fields ?? []) rows.push(['cfield', clean(f.id), clean(f.label), clean(f.group), clean(f.type), clean(f.input), clean(f.value), clean(f.at), String(numOr(f.max)), clean(f.problem ?? ''), csv(f.choices ?? [])].join('\t'))
  for (const c of s.changed ?? []) rows.push(['cchange', clean(c.id), clean(c.label), clean(c.group), clean(c.type), clean(c.file), clean(c.was), clean(c.now), clean(c.by ?? ''), String(numOr(c.time))].join('\t'))
  for (const e of s.entries ?? []) {
    rows.push(['centry', clean(e.id), clean(e.status), clean(e.text), String(numOr(e.time)), clean(e.by ?? ''), clean(e.branch ?? ''), clean(e.note ?? '')].join('\t'))
    for (const f of e.fields ?? []) rows.push(['ctrail', clean(f.id), clean(e.status ?? ''), clean(f.by ?? e.by ?? ''), String(numOr(f.time ?? e.time))].join('\t'))
  }
  for (const [k, v] of Object.entries(s.policy ?? {})) rows.push(['cpolicy', clean(k), clean(v)].join('\t'))
  return rows
}

function flattenSeo(message) {
  const rows = []
  if (!message.seo) {
    rows.push(['seonone', clean(message.route)].join('\t'))
    return rows
  }
  const seo = message.seo
  rows.push('seo')
  rows.push(['seohead', clean(message.route), clean(seo.framework), clean(seo.file)].join('\t'))
  for (const f of seo.fields ?? []) {
    rows.push(['seofield', clean(f.key), clean(f.value), clean(f.origin), clean(f.file ?? ''), f.line === null || f.line === undefined ? '' : String(f.line), clean(f.note ?? ''), flag(f.origin === 'locked')].join('\t'))
  }
  return rows
}

function flattenTranslations(message) {
  const table = message.table ?? { locales: [], rows: [] }
  const locales = Array.isArray(table.locales) ? table.locales : []
  const rows = ['trhead']
  const missingIn = (locale) => (table.rows ?? []).filter((r) => !String(r.cells?.[locale]?.value ?? '').trim()).length
  locales.forEach((code) => rows.push(['tlocale', clean(code), clean(localeLabel(code)), flag(activeLang === code), String(missingIn(code))].join('\t')))
  for (const row of table.rows ?? []) {
    rows.push(['trow', clean(row.id), clean(row.key), clean(row.group ?? '')].join('\t'))
    for (const locale of locales) {
      const cell = row.cells?.[locale] ?? {}
      rows.push(['tcell', clean(row.id), clean(locale), flag(Boolean(cell.file)), clean(cell.value ?? ''), flag(!String(cell.value ?? '').trim())].join('\t'))
    }
  }
  return rows
}

function parseRouteList(routes) {
  const rows = ['pagelist']
  const list = Array.isArray(routes) ? routes : []
  for (const r of list) {
    if (!r || typeof r.route !== 'string') continue
    rows.push(['page', clean(r.route), flag(r.dynamic), flag(r.route === lastRoute), clean(r.file ?? '')].join('\t'))
  }
  return rows
}

function localeAsk() {
  const route = lastRoute || globalThis.feegaEngine?.route || '/'
  const out = { route, origin: 'page' }
  if (activeLang) out.lang = activeLang
  return out
}

function requestAll(what = 'all') {
  if (!globalThis.feegaEngine?.linked) return
  if (what === 'all' || what === 'data') toEngine({ kind: 'data' })
  if (what === 'all' || what === 'dashboards') toEngine({ kind: 'dashboards' })
  if (what === 'all' || what === 'collections') toEngine({ kind: 'collections-list' })
  if (what === 'all' || what === 'routes') toEngine({ kind: 'routes' })
  if (what === 'all' || what === 'content') toEngine({ kind: 'content' })
  if (what === 'all' || what === 'translations') toEngine({ kind: 'translations-list', locale: localeAsk() })
  if (what === 'all' || what === 'locale') toEngine({ kind: 'locale-list', locale: localeAsk() })
  if (what === 'all' || what === 'seo') toEngine({ kind: 'seo-read', route: lastRoute || globalThis.feegaEngine?.route || '/', locale: localeAsk() })
}

function writeCellsOp(msg) {
  if (!lastResult || lastResult.id !== msg.id || !Array.isArray(msg.changes)) {
    note('The view is not loaded')
    return
  }
  const write = lastResult.write
  if (!write) {
    note('This view is read-only')
    return
  }
  for (const change of msg.changes) {
    const row = lastResult.rows?.[Number(change.row)]
    if (!row) {
      note('That row is no longer there. Refresh the view')
      continue
    }
    const column = String(change.column ?? '')
    const raw = String(change.value ?? '')
    const type = columnTypeOf(write.types, lastResult.rows ?? [], column)
    let value = raw
    if (type === 'number') value = raw.trim() === '' ? null : Number(raw)
    else if (type === 'boolean') value = raw === 'true' || raw === '1' ? true : raw === 'false' || raw === '0' ? false : raw
    else if (type === 'date') value = raw
    toEngine({ kind: 'data-write', id: lastResult.id, key: row[write.key], column, value, confirmed: true })
  }
}

function runDashOp(msg) {
  const message = { kind: 'dashboard-run', id: String(msg.id ?? '') }
  if (msg.controls && typeof msg.controls === 'object') {
    const c = msg.controls
    const state = { range: c.range || '30d', compare: Boolean(c.compare), filters: c.filters && typeof c.filters === 'object' ? c.filters : {} }
    if (c.range === 'custom') {
      if (c.from) state.from = c.from
      if (c.to) state.to = c.to
    }
    message.controls = state
  }
  toEngine(message)
}

function parseFrontmatter(text) {
  const source = String(text ?? '')
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(source)
  if (!match) return { data: {}, order: [], body: source, has: false }
  const data = {}
  const order = []
  const lines = match[1].split(/\r?\n/)
  for (let at = 0; at < lines.length; at++) {
    const m = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(lines[at])
    if (!m) continue
    const key = m[1]
    let raw = m[2].trim()
    let value = raw
    if (/^".*"$/.test(raw) || /^'.*'$/.test(raw)) value = raw.slice(1, -1)
    else if (raw === 'true') value = true
    else if (raw === 'false') value = false
    else if (raw === 'null' || raw === '~') value = null
    else if (raw === '') value = blockItems(lines, at + 1) ?? ''
    else if (/^-?\d+(\.\d+)?$/.test(raw)) value = Number(raw)
    else if (/^\[.*\]$/.test(raw)) value = raw.slice(1, -1).split(',').map((x) => x.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean)
    data[key] = value
    order.push(key)
  }
  return { data, order, body: source.slice(match[0].length), has: true }
}

const BLOCK_ITEM = /^\s*-\s+(.*)$/
const unquote = (x) => x.trim().replace(/^['"]|['"]$/g, '')

function blockItems(lines, from) {
  const items = []
  for (let at = from; at < lines.length; at++) {
    const item = BLOCK_ITEM.exec(lines[at])
    if (!item) break
    items.push(unquote(item[1]))
  }
  return items.length > 0 ? items : null
}

function keyRange(lines, key) {
  const start = lines.findIndex((line) => new RegExp(`^${key}\\s*:`).test(line))
  if (start < 0) return null
  let end = start + 1
  while (end < lines.length && /^(\s+\S|-\s)/.test(lines[end])) end++
  return { start, end }
}

function keyLines(key, value, asBlock) {
  if (!Array.isArray(value) || !asBlock) return [`${key}: ${yamlValue(value)}`]
  return [`${key}:`, ...value.map((item) => `  - ${yamlItem(item)}`)]
}

function rewriteKey(text, key, value) {
  const source = String(text ?? '')
  const match = /^(---\r?\n)([\s\S]*?)(\r?\n---\r?\n?)/.exec(source)
  if (!match) return source
  const eol = match[1].endsWith('\r\n') ? '\r\n' : '\n'
  const lines = match[2].split(/\r?\n/)
  const range = keyRange(lines, key)
  const wasBlock = range !== null && /^\S+:\s*$/.test(lines[range.start]) && range.end > range.start + 1
  const written = keyLines(key, value, wasBlock)
  if (range) lines.splice(range.start, range.end - range.start, ...written)
  else lines.push(...written)
  return match[1] + lines.join(eol) + match[3] + source.slice(match[0].length)
}

const BARE_ITEM = /^[A-Za-z0-9][A-Za-z0-9 ._-]*$/

function yamlValue(value) {
  if (typeof value === 'boolean' || typeof value === 'number') return String(value)
  if (value === null || value === undefined) return 'null'
  if (Array.isArray(value)) return `[${value.map(yamlItem).join(', ')}]`
  return JSON.stringify(String(value))
}

function yamlItem(item) {
  const text = String(item)
  return BARE_ITEM.test(text) && !/^(true|false|null)$/i.test(text) && !/^-?\d+(\.\d+)?$/.test(text) ? text : JSON.stringify(text)
}

function entryFieldsOf(parsed, collection) {
  const defs = new Map((collection?.fields ?? []).map((f) => [f.key, f]))
  const keys = [...parsed.order]
  for (const f of collection?.fields ?? []) if (!keys.includes(f.key)) keys.push(f.key)
  return keys.map((key) => {
    const def = defs.get(key)
    const value = parsed.data[key]
    const type = def?.type ?? (typeof value === 'boolean' ? 'boolean' : typeof value === 'number' ? 'number' : Array.isArray(value) ? 'tags' : 'text')
    let shown = ''
    if (value === true) shown = 'true'
    else if (value === false) shown = 'false'
    else if (Array.isArray(value)) shown = value.join(', ')
    else if (value !== null && value !== undefined && typeof value === 'object') shown = JSON.stringify(value)
    else shown = value === null || value === undefined ? '' : String(value)
    return { key, type, value: shown, options: def?.options ?? [], required: Boolean(def?.required) }
  })
}

function emitEntryOpen(path, collectionId, text) {
  const collection = lastCollections.find((c) => c.id === collectionId) ?? lastCollections.find((c) => path.startsWith(c.dir)) ?? null
  const collId = collection?.id ?? collectionId ?? ''
  const parsed = parseFrontmatter(text)
  entryTexts.set(path, text)
  entryColls.set(path, collId)
  const title = String(parsed.data.title ?? parsed.data.name ?? path.split('/').pop() ?? path)
  const rows = [['eopen', clean(collId), clean(path)].join('\t')]
  rows.push(['entry', clean(path), clean(title), clean(parsed.body)].join('\t'))
  for (const field of entryFieldsOf(parsed, collection)) {
    rows.push(['efield', clean(field.key), clean(field.type), clean(field.value), csv(field.options), flag(field.required)].join('\t'))
  }
  emit(rows)
}

function saveEntryField(msg) {
  const path = String(msg.path ?? '')
  const text = entryTexts.get(path)
  if (text === undefined) return
  const parsed = parseFrontmatter(text)
  const collection = lastCollections.find((c) => c.id === entryColls.get(path)) ?? null
  const key = String(msg.key ?? '')
  const def = collection?.fields?.find((f) => f.key === key)
  const rawValue = String(msg.value ?? '')
  const type = def?.type ?? (typeof parsed.data[key] === 'boolean' ? 'boolean' : typeof parsed.data[key] === 'number' ? 'number' : 'text')
  let value = rawValue
  if (type === 'boolean') value = rawValue === 'true' || rawValue === '1'
  else if (type === 'number') value = rawValue.trim() === '' ? '' : Number(rawValue)
  else if (type === 'tags') value = rawValue.split(',').map((x) => x.trim()).filter(Boolean)
  const next = rewriteKey(text, key, value)
  entryTexts.set(path, next)
  clearTimeout(entryTimers.get(path))
  entryTimers.set(
    path,
    setTimeout(() => {
      entryTimers.delete(path)
      enqueueAsk({ op: 'write', path, text: next }, { op: 'write', path })
    }, 350)
  )
}

function enqueueAsk(ask, meta) {
  const id = ++seq
  const collId = meta?.coll ?? entryColls.get(meta?.path ?? '') ?? ''
  pendingAsks.set(id, { ...meta, coll: collId })
  toEngine({ kind: 'entry', id, ask })
  return id
}

function handleEntryReply(message) {
  const meta = pendingAsks.get(message.id)
  pendingAsks.delete(message.id)
  if (!meta) return
  if (message.ok && meta.op === 'read') {
    emitEntryOpen(meta.path, meta.coll, message.text ?? entryTexts.get(meta.path) ?? '')
    return
  }
  if (message.ok && meta.op === 'create') {
    const path = message.path ?? ''
    if (!path) {
      emit([`enote\ta new entry had no path`])
      return
    }
    toEngine({ kind: 'collections-list' })
    if (message.text !== undefined) {
      emitEntryOpen(path, meta.coll, message.text)
    } else {
      enqueueAsk({ op: 'read', path }, { op: 'read', path, coll: meta.coll })
    }
    return
  }
  if (meta.op === 'write') {
    if (!message.ok) emit([`esave\t${clean(meta.path)}\t0\t${clean(message.reason ?? 'Not saved')}`])
    else emit([`esave\t${clean(meta.path)}\t1\t`])
    return
  }
  if (meta.op === 'remove') {
    if (message.ok) {
      entryTexts.delete(meta.path)
      entryColls.delete(meta.path)
      emit([`eclosed\t${clean(meta.path)}`])
      toEngine({ kind: 'collections-list' })
    } else {
      emit([`enote\t${clean(message.reason ?? 'Could not delete')}`])
    }
    return
  }
  if (message.ok) return
  const line = meta.op === 'read' ? ['enote', clean(message.reason ?? 'Could not open the entry')].join('\t') : ['enote', clean(message.reason ?? 'Could not save')].join('\t')
  emit([line])
}

function pickUpload(target, at) {
  if (!uploadInput) {
    uploadInput = document.createElement('input')
    uploadInput.type = 'file'
    uploadInput.accept = 'image/png,image/jpeg,image/webp,image/avif,image/gif,image/svg+xml'
    uploadInput.style.display = 'none'
    document.body.appendChild(uploadInput)
  }
  uploadInput.value = ''
  uploadInput.onchange = () => {
    const file = uploadInput.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const text = String(reader.result ?? '')
      const data = text.slice(text.indexOf(',') + 1)
      if (target === 'seo') toEngine({ kind: 'seo-upload', name: file.name, data })
      else {
        pendingContentRefresh = true
        toEngine({ kind: 'content-upload', at, name: file.name, data })
      }
    }
    reader.readAsDataURL(file)
  }
  uploadInput.click()
}

function handleOp(msg) {
  const op = String(msg.op ?? '')
  if (op === 'overlay-open') {
    setOverlay(true)
    return
  }
  if (op === 'overlay-close') {
    setOverlay(false)
    return
  }
  if (overlayOn) setOverlay(false)
  if (op === 'refresh') {
    requestAll(String(msg.what ?? 'all'))
  } else if (op === 'data-run') {
    const m = { kind: 'data-run', id: String(msg.id ?? '') }
    if (msg.limit) m.limit = Number(msg.limit)
    toEngine(m)
  } else if (op === 'data-refresh') {
    toEngine({ kind: 'data-run', id: String(msg.id ?? ''), ...(msg.limit ? { limit: Number(msg.limit) } : {}) })
  } else if (op === 'data-write') {
    writeCellsOp(msg)
  } else if (op === 'view-edit') {
    toEngine({ kind: 'view-edit', id: String(msg.id ?? ''), edit: msg.edit })
  } else if (op === 'view-versions') {
    toEngine({ kind: 'view-versions', id: String(msg.id ?? '') })
  } else if (op === 'view-revert') {
    toEngine({ kind: 'view-revert', id: String(msg.id ?? ''), version: Number(msg.version ?? 0) })
  } else if (op === 'view-remove') {
    toEngine({ kind: 'view-remove', id: String(msg.id ?? '') })
  } else if (op === 'view-state') {
    toEngine({ kind: 'view-state', id: String(msg.id ?? ''), key: String(msg.key ?? ''), value: msg.value })
  } else if (op === 'dashboard-run') {
    runDashOp(msg)
  } else if (op === 'dashboards') {
    toEngine({ kind: 'dashboards' })
  } else if (op === 'action-prepare') {
    const m = { kind: 'action-prepare', id: String(msg.id ?? ''), block: Number(msg.block ?? 0) }
    if (msg.row !== undefined && msg.row !== null) m.row = Number(msg.row)
    if (msg.rowAction !== undefined && msg.rowAction !== null) m.rowAction = Number(msg.rowAction)
    if (msg.input && typeof msg.input === 'object') m.input = msg.input
    toEngine(m)
  } else if (op === 'action-confirm') {
    toEngine({ kind: 'action-confirm', token: String(msg.token ?? ''), ...(msg.quiet ? { quiet: true } : {}) })
  } else if (op === 'action-enable') {
    toEngine({ kind: 'action-enable', id: String(msg.id ?? '') })
  } else if (op === 'fn-approve') {
    toEngine({ kind: 'fn-approve', id: String(msg.id ?? ''), key: String(msg.key ?? '') })
  } else if (op === 'page-auto') {
    toEngine({ kind: 'page-auto', id: String(msg.id ?? ''), on: Boolean(msg.on) })
  } else if (op === 'page-unshare') {
    toEngine({ kind: 'page-unshare', id: String(msg.id ?? '') })
  } else if (op === 'page-share') {
    const id = String(msg.id ?? '')
    let html = String(msg.html ?? '')
    if (!html && lastDash && lastDash.id === id) html = dashSnapshot(lastDash)
    toEngine({ kind: 'page-share', id, html })
  } else if (op === 'entry-open') {
    enqueueAsk({ op: 'read', path: String(msg.path ?? '') }, { op: 'read', path: String(msg.path ?? ''), coll: String(msg.coll ?? '') })
  } else if (op === 'entry-field') {
    saveEntryField(msg)
  } else if (op === 'entry-create') {
    const coll = String(msg.coll ?? '')
    const ask = { op: 'create', collection: coll, title: String(msg.title ?? '') }
    if (msg.locale) ask.locale = String(msg.locale)
    enqueueAsk(ask, { op: 'create', coll })
  } else if (op === 'entry-remove') {
    const path = String(msg.path ?? '')
    enqueueAsk({ op: 'remove', path }, { op: 'remove', path })
  } else if (op === 'content-set') {
    const id = String(msg.id ?? '')
    clearTimeout(writeTimers.get(id))
    writeTimers.set(
      id,
      setTimeout(() => {
        writeTimers.delete(id)
        toEngine({ kind: 'content-set', id, value: String(msg.value ?? '') })
      }, 250)
    )
  } else if (op === 'content-submit') {
    toEngine({ kind: 'content-submit', note: String(msg.note ?? '') })
  } else if (op === 'content-undo') {
    toEngine({ kind: 'content-undo', commit: String(msg.commit ?? '') })
  } else if (op === 'content-approve') {
    toEngine({ kind: 'content-approve', branch: String(msg.branch ?? '') })
  } else if (op === 'content-reject') {
    toEngine({ kind: 'content-reject', branch: String(msg.branch ?? '') })
  } else if (op === 'content-schedule') {
    const raw = String(msg.runAt ?? '').trim()
    const at = new Date(raw)
    if (!raw || Number.isNaN(at.getTime())) {
      emit([['note', 'Enter a date and time like 2026-12-31T09:00'].join('\t')])
      return
    }
    toEngine({ kind: 'content-schedule', runAt: at.toISOString() })
  } else if (op === 'content-policy') {
    const kind = String(msg.policyKind ?? msg.kind ?? '')
    const policy = { [kind]: String(msg.decision ?? '') }
    const m = { kind: 'content-policy', policy }
    if (msg.deploy !== undefined) m.deploy = String(msg.deploy)
    toEngine(m)
  } else if (op === 'content-deploy') {
    toEngine({ kind: 'content-policy', deploy: String(msg.deploy ?? '') })
  } else if (op === 'seo-read') {
    const route = String(msg.route ?? lastRoute ?? '/')
    toEngine({ kind: 'seo-read', route, locale: localeAsk() })
  } else if (op === 'seo-write') {
    const route = String(msg.route ?? lastRoute ?? '/')
    const key = `${route}|${String(msg.key ?? '')}`
    clearTimeout(seoTimers.get(key))
    seoTimers.set(
      key,
      setTimeout(() => {
        seoTimers.delete(key)
        toEngine({ kind: 'seo-write', route, changes: { [String(msg.key ?? '')]: String(msg.value ?? '') }, locale: localeAsk() })
      }, 300)
    )
  } else if (op === 'trans-write') {
    const row = String(msg.row ?? '')
    const locale = String(msg.locale ?? '')
    const key = `${row}#${locale}`
    clearTimeout(transTimers.get(key))
    transTimers.set(
      key,
      setTimeout(() => {
        transTimers.delete(key)
        toEngine({ kind: 'translation-write', cell: { row, locale, value: String(msg.value ?? '') }, locale: localeAsk() })
      }, 300)
    )
  } else if (op === 'locale-set') {
    activeLang = String(msg.lang ?? '') || null
    toEngine({ kind: 'translations-list', locale: localeAsk() })
    toEngine({ kind: 'seo-read', route: String(msg.route ?? lastRoute ?? '/'), locale: localeAsk() })
  } else if (op === 'view-edit-undo') {
    if (lastRemoved) {
      const m = { kind: 'view-edit', id: String(msg.id ?? lastRemoved.id ?? ''), edit: { op: 'add', card: lastRemoved.card, ...(lastRemoved.at !== null ? { at: lastRemoved.at } : {}) } }
      lastRemoved = null
      toEngine(m)
    }
  } else if (op === 'content-media') {
    pendingContentRefresh = true
    toEngine({ kind: 'content-media', at: String(msg.at ?? ''), attribute: String(msg.attribute ?? 'alt'), value: String(msg.value ?? '') })
  } else if (op === 'pick-upload') {
    pickUpload(String(msg.target ?? 'seo'), String(msg.at ?? ''))
  } else if (op === 'copy') {
    const text = String(msg.text ?? '')
    const clip = navigator.clipboard?.writeText ? navigator.clipboard.writeText(text) : Promise.reject(new Error('no clipboard'))
    clip.then(() => emit(['note\tCopied to clipboard'])).catch(() => emit(['note\tCopying to the clipboard is not available here']))
  } else if (op === 'open') {
    if (msg.url) emit(['note\tOpening links is not wired in this build'])
  }
}

function handleMessage(message) {
  if (!message || typeof message !== 'object') return
  switch (message.kind) {
    case 'app':
      if (typeof message.route === 'string' && message.route) lastRoute = message.route
      break
    case 'data-list':
      emit(['dlist', ...flattenResultList(message)])
      break
    case 'data-result':
      emit(flattenResult(message.result))
      break
    case 'dashboard-list':
      emit(['dashlist', ...flattenDashList(message)])
      break
    case 'dashboard-result':
      emit(flattenDash(message.result))
      break
    case 'data-written': {
      let at = -1
      if (lastResult && lastResult.id === message.id) {
        const key = lastResult.write?.key
        at = (lastResult.rows ?? []).findIndex((row) => row && (row[key] === message.key || String(row[key]) === String(message.key)))
      }
      emit([['dout', clean(message.id), String(at), clean(message.column), flag(message.ok), clean(message.reason ?? '')].join('\t')])
      break
    }
    case 'view-edited':
      emit([['vedited', clean(message.id), clean(message.edit?.op ?? ''), flag(message.ok), clean(message.problem ?? '')].join('\t')])
      if (message.ok && message.edit?.op === 'remove' && message.removed) {
        lastRemoved = { id: message.id, at: message.edit.at ?? null, card: message.removed }
        emit([['vremoved', clean(message.id), String(message.edit.at ?? 0), clean(message.removed?.title ?? message.removed?.kind ?? 'New card')].join('\t')])
      }
      break
    case 'view-version-list': {
      const rows = [['dversions', clean(message.id)].join('\t')]
      for (const v of message.versions ?? []) rows.push(['dversion', String(v.version), clean(v.title), String(numOr(v.cards)), String(numOr(v.at))].join('\t'))
      emit(rows)
      break
    }
    case 'view-gone':
      emit([['vgone', clean(message.id)].join('\t')])
      toEngine({ kind: 'dashboards' })
      break
    case 'action-preview':
      emit([
        [
          'apreview',
          clean(message.token),
          clean(message.id),
          String(numOr(message.block)),
          clean(message.label ?? ''),
          clean(message.target ?? ''),
          clean(message.payload ?? ''),
          flag(message.enabled),
          clean(message.muteFn ?? ''),
        ].join('\t'),
      ])
      break
    case 'action-done':
      emit([['adone', flag(message.ok), clean(message.message ?? '')].join('\t')])
      break
    case 'collections':
      emit(flattenColls(message))
      break
    case 'entry-reply':
      handleEntryReply(message)
      break
    case 'content-state':
      emit(flattenContent(message))
      break
    case 'content-saved':
      emit([['csaved', clean(message.id ?? ''), flag(message.ok), clean(message.reason ?? ''), clean(message.note ?? '')].join('\t')])
      break
    case 'translations':
      emit(flattenTranslations(message))
      break
    case 'seo':
      emit(flattenSeo(message))
      break
    case 'seo-image':
      emit([['seoimage', clean(message.src ?? '')].join('\t')])
      break
    case 'routes': {
      const rows = parseRouteList(message.routes)
      emit(rows)
      break
    }
    case 'locales': {
      const info = message.info
      if (info) {
        if (info.active && !activeLang) activeLang = info.active
        emit([['localeinfo', csv(info.locales ?? []), clean(info.active ?? ''), clean(info.defaultLocale ?? ''), clean(info.route?.routing ?? ''), clean(info.route?.param ?? '')].join('\t')])
      }
      break
    }
    case 'edited':
      if (!message.ok) emit([['note', clean(message.reason ?? 'Could not save')].join('\t')])
      else if (pendingContentRefresh) {
        pendingContentRefresh = false
        toEngine({ kind: 'content' })
      }
      break
    case 'files-changed':
      requestAll('all')
      break
  }
}

function flattenResultList(message) {
  const rows = []
  for (const v of message.views ?? []) {
    rows.push(['dview', clean(v.id), clean(v.title), clean(v.description ?? ''), clean(v.shape ?? ''), clean(v.source ?? ''), clean(v.mode ?? ''), clean(v.audience ?? ''), clean(v.problem ?? '')].join('\t'))
  }
  return rows
}

function flattenDashList(message) {
  const rows = []
  for (const d of message.dashboards ?? []) {
    rows.push(['dashrow', clean(d.id), clean(d.title), clean(d.description ?? ''), clean(d.icon ?? ''), String(numOr(d.blocks)), clean(d.problem ?? ''), flag(d.page), flag(d.autoUpdate)].join('\t'))
  }
  return rows
}

let installed = false

function installSend() {
  if (installed) return
  const prev = globalThis.feegaSend
  if (typeof prev !== 'function') return
  installed = true
  forwardToEngine = prev
  const wrapped = (json) => {
    let parsed = null
    try {
      parsed = typeof json === 'string' ? JSON.parse(json) : json
    } catch {
      parsed = null
    }
    if (parsed && typeof parsed === 'object' && parsed.kind === '__data') {
      handleOp(parsed)
      return
    }
    if (typeof json === 'string') prev(json)
  }
  globalThis.feegaSend = wrapped
}

setTimeout(installSend, 0)

addEventListener('feega-engine', () => {
  installSend()
  const linked = Boolean(globalThis.feegaEngine?.linked)
  if (linked && !wasLinked) requestAll('all')
  wasLinked = linked
})

addEventListener('feega-message', (event) => handleMessage(event.detail))

setInterval(() => {
  syncOverlay()
  if (!globalThis.feegaEngine?.linked || !lastResultAt) return
  const seconds = Math.max(0, Math.round((Date.now() - lastResultAt) / 1000))
  emit([`ago\t${seconds}`])
}, 1000)

setInterval(syncOverlay, 120)

export { handleOp, parseFrontmatter, rewriteKey }
