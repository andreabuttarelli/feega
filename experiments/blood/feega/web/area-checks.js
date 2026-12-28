const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const num = (n) => (Number.isFinite(Number(n)) ? Number(n) : 0)
const LIMITS = { phoneWidth: 480, elements: 5, links: 200, linkConcurrency: 3 }
const CHECK = 'feega:check'
const CHECKED = 'feega:checked'
const CHECK_LINKS = 'feega:check-links'
const LINKS_CHECKED = 'feega:links-checked'
const HEAD = 'feega:head'
const HEAD_RESULT = 'feega:head:result'
const BRIDGE_READY = 'feega:source-map:ready'
const LINKS = 'feega:links'
const RULES = {
  'link-broken': { severity: 'error', label: 'Broken link', group: 'links', threshold: null },
  'link-unreachable': { severity: 'warning', label: 'Link that did not answer', group: 'links', threshold: null },
  exception: { severity: 'error', label: 'Uncaught error', group: 'errors', threshold: null },
  console: { severity: 'warning', label: 'Console error', group: 'errors', threshold: null },
  resource: { severity: 'warning', label: 'File that failed to load', group: 'errors', threshold: null },
  'request-server': { severity: 'error', label: 'Request failed on the server', group: 'errors', threshold: null },
  'request-client': { severity: 'warning', label: 'Request refused', group: 'errors', threshold: null },
  'request-failed': { severity: 'warning', label: 'Request without an answer', group: 'errors', threshold: null },
  'page-overflow': { severity: 'error', label: 'Page scrolls sideways on a phone', group: 'mobile', threshold: 2 },
  'element-overflow': { severity: 'warning', label: 'Element sticks out on a phone', group: 'mobile', threshold: 2 },
  'text-clipped': { severity: 'warning', label: 'Text cut off on a phone', group: 'mobile', threshold: 2 },
  'title-long': { severity: 'warning', label: 'Main title too long', group: 'design', threshold: 10 },
  'primary-crowd': { severity: 'warning', label: 'Several main buttons side by side', group: 'design', threshold: 1 },
  'fonts-many': { severity: 'info', label: 'Too many fonts', group: 'design', threshold: 2 },
  'sizes-many': { severity: 'info', label: 'Too many text sizes', group: 'design', threshold: 8 },
  'copy-slop': { severity: 'info', label: 'Filler words', group: 'design', threshold: null },
  'image-no-alt': { severity: 'warning', label: 'Image without a description', group: 'design', threshold: null },
  'tap-small': { severity: 'warning', label: 'Tap target smaller than a finger', group: 'design', threshold: 44 },
  'viewport-tied': { severity: 'error', label: 'Height tied to the screen height', group: 'design', threshold: null }
}
const RANK = { error: 2, warning: 1, info: 0 }
const rank = (s) => RANK[s] ?? 0
const issueKey = (i) => `${i.kind}|${i.message}|${i.src}`
const toneOf = (severity) => (rank(severity) >= rank('error') ? 'error' : 'warning')
const ignoredKey = 'feega.alerts.left'
const ignored = (() => { try { const v = JSON.parse(localStorage.getItem(ignoredKey) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [] } catch { return [] } })()
const persistIgnored = () => { try { localStorage.setItem(ignoredKey, JSON.stringify(ignored.slice(-500))) } catch { return } }
const slots = new Map()
let statuses = {}
const pendingLinks = new Map()
let auditPaths = []
let pathsLoaded = false
let heightMode = 'full'
let lastMeasured = 0
let sentHeight = null
let rawSend = null
let lastEmit = ''
const DEVICE_WIDTH = { 0: 1440, 1: 393, 2: 820, 3: 1920 }
const DEVICE_HEIGHT = { 0: 900, 1: 844, 2: 1180, 3: 1080 }

const toEngine = (obj) => { const fn = rawSend ?? globalThis.feegaSend; if (typeof fn === 'function') fn(JSON.stringify(obj)) }
const frames = () => [...document.querySelectorAll('iframe[title="Live page"]')]
const slotOf = (source) => { const f = frames().find((f) => f.contentWindow === source); return f && f.dataset.slot !== undefined ? Number(f.dataset.slot) : -1 }
const slotState = (slot) => { let one = slots.get(slot); if (!one) { one = { report: null, head: null, src: '', askedAt: 0 }; slots.set(slot, one) } return one }
const frameOf = (slot) => frames().find((f) => Number(f.dataset.slot) === slot) ?? null
const post = (slot, message) => { try { frameOf(slot)?.contentWindow?.postMessage(message, '*') } catch { return } }

const issueOf = (kind, message, src = null, count = 1) => ({ kind, severity: RULES[kind].severity, message, src, count })

function errorIssues(items) {
  return (items ?? []).flatMap((item) => {
    const kind = item.kind === 'exception' ? 'exception' : item.kind === 'console' ? 'console' : item.kind === 'resource' ? 'resource' : item.kind === 'request' ? (item.status === undefined ? 'request-failed' : item.status >= 500 ? 'request-server' : 'request-client') : null
    return kind ? [issueOf(kind, item.message, item.src ?? null, item.count ?? 1)] : []
  })
}

function linkIssue(site) {
  const name = site.text === '' || site.text == null ? 'Link' : site.text
  const goes = `${name} goes to ${site.path}`
  const status = statuses[site.path]
  if (status !== undefined && status !== null && status >= 400) return issueOf('link-broken', `${goes}: ${status}`, site.src ?? null)
  return status === null ? issueOf('link-unreachable', `${goes}: no answer`, site.src ?? null) : null
}

function mobileIssues(report) {
  if (num(report.viewport?.w) > LIMITS.phoneWidth) return []
  const overflow = report.overflow ?? { page: null, elements: [] }
  const wide = overflow.page !== null && overflow.page.scrollWidth - overflow.page.width > (RULES['page-overflow'].threshold ?? 0)
  return [
    ...(wide ? [issueOf('page-overflow', `The page scrolls sideways: ${overflow.page.scrollWidth}px wide on a ${overflow.page.width}px screen`, null)] : []),
    ...(overflow.elements ?? []).filter((e) => e.overflow > (RULES['element-overflow'].threshold ?? 0)).map((e) => issueOf('element-overflow', `<${e.tag}> sticks out ${e.overflow}px past the screen`, e.src ?? null)),
    ...(report.clipped ?? []).filter((c) => c.overflow > (RULES['text-clipped'].threshold ?? 0)).map((c) => issueOf('text-clipped', `<${c.tag}> cuts off its text: "${c.text}"`, c.src ?? null))
  ]
}

function designIssues(facts) {
  if (!facts) return []
  const limit = (k) => RULES[k].threshold ?? 0
  return [
    ...(facts.titles ?? []).filter((t) => t.words > limit('title-long')).map((t) => issueOf('title-long', `The main title has ${t.words} words: a visitor reads it in a glance only under ${limit('title-long')}. Keep the promise, move the detail below.`, t.src ?? null)),
    ...(facts.crowded ?? []).filter((g) => g.count > limit('primary-crowd')).map((g) => issueOf('primary-crowd', `${g.count} buttons share the main colour in one section: the visitor can't tell which one matters. Keep one primary, make the rest secondary.`, g.src ?? null)),
    ...((facts.fonts ?? []).length > limit('fonts-many') ? [issueOf('fonts-many', `${facts.fonts.length} fonts in use (${facts.fonts.join(', ')}): more than ${limit('fonts-many')} reads as noise. Pick one for text, at most one for titles.`, null)] : []),
    ...((facts.sizes ?? []).length > limit('sizes-many') ? [issueOf('sizes-many', `${facts.sizes.length} text sizes (${facts.sizes.join(', ')}px): a clear hierarchy needs about 5. Snap them to a scale.`, null)] : []),
    ...(facts.slop ?? []).map((c) => issueOf('copy-slop', `Filler words: ${c.words.join(', ')}. They say nothing a visitor can check. Say what it does, with a number or an example.`, c.src ?? null)),
    ...(facts.noAlt ?? []).map((src) => issueOf('image-no-alt', 'This image has no description: screen readers skip it and search engines can\'t read it. Add an alt, or alt="" if it is decoration.', src ?? null)),
    ...(facts.smallTargets ?? []).map((t) => issueOf('tap-small', `${t.w}×${t.h}px is hard to tap: a finger needs ${limit('tap-small')}×${limit('tap-small')}px. Grow the padding.`, t.src ?? null)),
    ...(facts.viewportTied ?? []).map((t) => issueOf('viewport-tied', `<${t.tag}> grows with the screen height. The canvas shows the page in a frame as tall as the page, so it fills the frame and pushes the rest out of sight. Size it by its content, cap it with height plus max-height, or use a fixed min-height instead of vh/svh/dvh.`, t.src ?? null))
  ]
}

function issuesOfReport(report) {
  const found = new Map()
  const all = [...errorIssues(report.errors), ...(report.links ?? []).flatMap((site) => linkIssue(site) ?? []), ...mobileIssues(report), ...designIssues(report.design)]
  for (const issue of all) {
    const key = issueKey(issue)
    const known = found.get(key)
    found.set(key, known ? { ...known, count: Math.max(known.count, issue.count) } : issue)
  }
  return [...found.values()].sort((a, b) => rank(b.severity) - rank(a.severity))
}

function marksOf(report, issues) {
  const boxes = report.boxes ?? {}
  const placeable = issues.filter((i) => i.src !== null && i.src in boxes).sort((a, b) => rank(b.severity) - rank(a.severity))
  const placed = placeable.filter((issue, i) => placeable.findIndex((other) => other.src === issue.src) === i)
  const loose = issues.filter((issue) => !placed.includes(issue))
  const pins = placed.map((issue, i) => ({ n: i + 1, issue, box: boxes[issue.src] }))
  pins.sort((a, b) => rank(b.issue.severity) - rank(a.issue.severity))
  return { pins, loose }
}

function computeFindings() {
  const state0 = slots.get(0)
  const report0 = state0?.report
  const head = state0?.head
  const list = []
  const add = (check, severity, label, fix = false) => list.push({ check, severity, label, fix })
  if (head) {
    const title = String(head.title ?? '').trim()
    const description = String(head.description ?? '').trim()
    const image = String(head.image ?? '').trim()
    const video = String(head.video ?? '').trim()
    const h1 = report0?.design && Array.isArray(report0.design.titles) ? report0.design.titles.length : null
    if (title === '') add('title', 'error', 'Page has no title', true)
    if (description === '') add('description', 'error', 'Page has no meta description', true)
    if (h1 === 0) add('h1-missing', 'error', 'Page has no h1')
    if (title.length > 60) add('title-long', 'warning', 'Title longer than 60 characters', true)
    if (description.length > 160) add('description-long', 'warning', 'Description longer than 160 characters', true)
    if (image === '') add('image', 'warning', 'No share image (og:image)', true)
    if (h1 !== null && h1 > 1) add('h1-many', 'warning', 'More than one h1')
    if (video === '') add('video', 'suggestion', 'Add a share video (og:video)', true)
  }
  if (pathsLoaded) {
    const missing = (pattern) => !auditPaths.some((path) => pattern.test(path))
    if (missing(/^(?:AGENTS|CLAUDE)\.md$/)) add('agents-md', 'suggestion', 'Add AGENTS.md: how agents should work here')
    if (missing(/^DESIGN\.md$/)) add('design-md', 'suggestion', 'Add DESIGN.md: the design rules')
    if (missing(/^LESSONS\.md$/)) add('lessons-md', 'suggestion', 'Add LESSONS.md: lessons from past incidents')
    if (missing(/^CONTEXT\.md$/)) add('context-md', 'suggestion', 'Add CONTEXT.md: the domain glossary')
    if (missing(/^(?:static|public)\/llms\.txt$/)) add('llms-txt', 'suggestion', 'Add llms.txt for AI search')
    if (missing(/^(?:(?:static|public)\/robots\.txt|(?:src\/)?(?:app\/robots\.(?:ts|js)|routes\/robots\.txt\/\+server\.(?:ts|js)))$/)) add('robots', 'suggestion', 'Add robots.txt')
    if (missing(/^(?:(?:static|public)\/sitemap[^/]*\.xml|(?:src\/)?(?:app\/sitemap\.(?:ts|js)|routes\/sitemap\.xml\/\+server\.(?:ts|js)))$/)) add('sitemap', 'suggestion', 'Add a sitemap')
  }
  const order = { error: 0, warning: 1, suggestion: 2 }
  return list.sort((a, b) => order[a.severity] - order[b.severity])
}

function buildRows() {
  const linked = Boolean(globalThis.feegaEngine?.linked)
  const slot0 = slots.get(0)
  const route = slot0?.report?.path ?? globalThis.feegaEngine?.route ?? ''
  const list = []
  let total = 0
  let worst = null
  const marks = []
  for (const [slot, one] of slots) {
    if (!one.report) continue
    const issues = issuesOfReport(one.report).filter((i) => !ignored.includes(issueKey(i)))
    total += issues.length
    for (const issue of issues) {
      if (worst === null || rank(issue.severity) > rank(worst)) worst = issue.severity
    }
    marks.push({ slot, report: one.report, issues })
  }
  const findings = computeFindings()
  const foundReady = Boolean(slot0?.head) && pathsLoaded
  list.push(['snapshot', linked ? 1 : 0, marks.length > 0 ? 1 : 0, foundReady ? 1 : 0, clean(route), total, worst ?? ''].join('\t'))
  for (const { slot, report, issues } of marks) {
    const found = marksOf(report, issues)
    for (const pin of found.pins) {
      const issue = pin.issue
      list.push(['pin', slot, pin.n, toneOf(issue.severity), num(report.viewport?.w), pin.box.x, pin.box.y, pin.box.w, pin.box.h, clean(issue.kind), clean(RULES[issue.kind]?.label ?? ''), clean(issue.message), clean(issue.src ?? '')].join('\t'))
    }
    for (const issue of found.loose) {
      list.push(['loose', slot, clean(issue.severity), clean(issue.kind), clean(RULES[issue.kind]?.label ?? ''), clean(issue.message), clean(issue.src ?? '')].join('\t'))
    }
  }
  list.push(`findings\t${findings.length}`)
  for (const f of findings) list.push(['finding', f.severity, f.check, clean(f.label), f.fix ? 1 : 0].join('\t'))
  return list
}

function emit() {
  if (typeof globalThis.feegaSay !== 'function') return
  if (globalThis.feegaCalm?.moving()) return
  const rows = buildRows()
  const sig = rows.join('\n')
  if (sig === lastEmit) return
  lastEmit = sig
  globalThis.feegaSay('checks', rows)
}

function askCheck(slot, fresh = false) {
  if (globalThis.feegaCalm?.moving()) return
  const state = slotState(slot)
  state.askedAt = Date.now()
  post(slot, { type: CHECK, rules: { tolerance: 2, maxElements: LIMITS.elements, linkCap: LIMITS.links }, ...(fresh ? { fresh: true } : {}) })
}

function askHead(slot) {
  if (globalThis.feegaCalm?.moving()) return
  post(slot, { type: HEAD })
}

function askLinks(slot, report) {
  if (globalThis.feegaCalm?.moving()) return
  const now = Date.now()
  const missing = [...new Set((report.links ?? []).map((link) => link.path))].filter((path) => !(path in statuses) && !(pendingLinks.has(path) && now - pendingLinks.get(path) < 10000))
  if (missing.length === 0) return
  for (const path of missing) pendingLinks.set(path, now)
  post(slot, { type: CHECK_LINKS, paths: missing, concurrency: LIMITS.linkConcurrency })
}

function askAll(fresh = false) {
  for (const [slot, one] of slots) {
    const frame = frameOf(slot)
    if (!frame || !frame.src) continue
    if (fresh) { one.report = null; one.head = null; one.askedAt = 0 }
    askCheck(slot, fresh)
    askHead(slot)
  }
}

function onReport(slot, report) {
  if (!report || typeof report !== 'object') return
  const state = slotState(slot)
  const changed = state.report?.path !== report.path || state.report?.viewport?.w !== report.viewport?.w
  state.report = report
  askLinks(slot, report)
  if (!state.head || changed) askHead(slot)
  emit()
}

function onMessage(event) {
  const data = event.data
  if (!data || typeof data !== 'object') return
  const slot = slotOf(event.source)
  if (data.type === 'feega:height' && slot === 0 && num(data.documentHeight) > 0) {
    lastMeasured = Math.round(num(data.documentHeight))
    if (heightMode !== 'full') {
      const h = heightFor(0)
      if (h !== null) sendHeight(0, h, true)
      return
    }
  }
  if (slot < 0) return
  if (data.type === BRIDGE_READY || data.type === LINKS) {
    askCheck(slot)
  } else if (data.type === CHECKED) {
    onReport(slot, data.report)
  } else if (data.type === LINKS_CHECKED) {
    for (const result of data.results ?? []) {
      if (typeof result?.path === 'string') statuses[result.path] = result.status ?? null
      pendingLinks.delete(result?.path)
    }
    emit()
  } else if (data.type === HEAD_RESULT) {
    slotState(slot).head = data.head ?? null
    emit()
  }
}

function heightFor(slot) {
  if (heightMode === 'device') return DEVICE_HEIGHT[slot] ?? 900
  if (heightMode === 'classic') {
    const w = DEVICE_WIDTH[slot] ?? 1440
    return Math.round((w * 9) / 16)
  }
  return lastMeasured > 0 ? lastMeasured : null
}

function sendHeight(slot, height, force = false) {
  const h = Math.round(height)
  if (!force && sentHeight === h) return
  sentHeight = h
  if (typeof globalThis.feegaSay === 'function') globalThis.feegaSay('engine', [`height\t${slot}\t${h}`])
}

function applyHeight(force = false) {
  if (force) sentHeight = null
  if (heightMode === 'full') {
    if (lastMeasured > 0) sendHeight(0, lastMeasured, true)
    return
  }
  const h = heightFor(0)
  if (h !== null) sendHeight(0, h, true)
}

function localOp(m) {
  if (m.op === 'ignore' && typeof m.key === 'string') {
    if (!ignored.includes(m.key)) ignored.push(m.key)
    persistIgnored()
    emit()
  } else if (m.op === 'height') {
    heightMode = m.mode === 'classic' || m.mode === 'device' ? m.mode : 'full'
    applyHeight(true)
    emit()
  } else if (m.op === 'open' || m.op === 'refresh') {
    toEngine({ kind: 'audit-paths' })
    askAll(m.op === 'refresh')
    emit()
  }
}

let sendInstalled = false

function installSend() {
  const cur = globalThis.feegaSend
  if (sendInstalled || typeof cur !== 'function') return
  sendInstalled = true
  const previous = cur
  const wrapped = (json) => {
    let message
    try { message = JSON.parse(json) } catch { return previous(json) }
    if (message && message.kind === 'blood-checks') { localOp(message); return }
    return previous(json)
  }
  rawSend = previous
  globalThis.feegaSend = wrapped
}

function onEngine(event) {
  const message = event.detail
  if (!message || typeof message !== 'object') return
  if (message.kind === 'audit-paths') {
    auditPaths = Array.isArray(message.paths) ? message.paths.filter((p) => typeof p === 'string') : []
    pathsLoaded = true
    emit()
  } else if (message.kind === 'app') {
    slots.clear()
    lastEmit = ''
    statuses = {}
    toEngine({ kind: 'audit-paths' })
  }
}

function watchFrames() {
  for (const frame of frames()) {
    const slot = Number(frame.dataset.slot)
    if (!Number.isFinite(slot)) continue
    const state = slotState(slot)
    if (state.src !== frame.src) {
      state.src = frame.src
      state.report = null
      state.head = null
      state.askedAt = 0
      if (frame.src) setTimeout(() => { askCheck(slot, true); askHead(slot) }, 300)
    }
    if (frame.src && !state.report && Date.now() - state.askedAt > 1500) askCheck(slot)
  }
}

addEventListener('message', onMessage, true)
addEventListener('feega-message', onEngine)
let lastAudit = 0
setInterval(() => {
  installSend()
  if (globalThis.feegaCalm?.moving()) return
  watchFrames()
  const linked = Boolean(globalThis.feegaEngine?.linked)
  if (linked && Date.now() - lastAudit > 5000) {
    lastAudit = Date.now()
    toEngine({ kind: 'audit-paths' })
  }
  emit()
}, 500)
setTimeout(() => { installSend(); emit() }, 60)
