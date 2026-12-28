const FAILED_STATUS = 400
const SERVER_STATUS = 500
const ASK_DELAY_MS = 250
const LINK_ASK_TTL_MS = 10000
const PHONE_WIDTH = 480
const PROBE = { width: 390, height: 844 }
const RULES = {
  'link-broken': { severity: 'error', label: 'Broken link', threshold: null },
  'link-unreachable': { severity: 'warning', label: 'Link that did not answer', threshold: null },
  exception: { severity: 'error', label: 'Uncaught error', threshold: null },
  console: { severity: 'warning', label: 'Console error', threshold: null },
  resource: { severity: 'warning', label: 'File that failed to load', threshold: null },
  'request-server': { severity: 'error', label: 'Request failed on the server', threshold: null },
  'request-client': { severity: 'warning', label: 'Request refused', threshold: null },
  'request-failed': { severity: 'warning', label: 'Request without an answer', threshold: null },
  'page-overflow': { severity: 'error', label: 'Page scrolls sideways on a phone', threshold: 2 },
  'element-overflow': { severity: 'warning', label: 'Element sticks out on a phone', threshold: 2 },
  'text-clipped': { severity: 'warning', label: 'Text cut off on a phone', threshold: 2 },
  'title-long': { severity: 'warning', label: 'Main title too long', threshold: 10 },
  'primary-crowd': { severity: 'warning', label: 'Several main buttons side by side', threshold: 1 },
  'fonts-many': { severity: 'info', label: 'Too many fonts', threshold: 2 },
  'sizes-many': { severity: 'info', label: 'Too many text sizes', threshold: 8 },
  'copy-slop': { severity: 'info', label: 'Filler words', threshold: null },
  'image-no-alt': { severity: 'warning', label: 'Image without a description', threshold: null },
  'tap-small': { severity: 'warning', label: 'Tap target smaller than a finger', threshold: 44 },
  'viewport-tied': { severity: 'error', label: 'Height tied to the screen height', threshold: null }
}
const SEVERITY_RANK = { error: 2, warning: 1, info: 0 }
const SOURCE = /^(.+?):(\d+)(?::(\d+))?$/

const sheetStyle = document.createElement('style')
sheetStyle.textContent = 'input[placeholder^="ask Feego about this"]{padding:0 !important}'
document.head.append(sheetStyle)

const bridge = {
  picked: null,
  instances: 0,
  classCount: 0,
  issues: [],
  reports: new Map(),
  statuses: {},
  askedLinks: new Map(),
  probe: null
}

const clean = (v) => String(v ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const f = (v) => { const s = clean(v); return s === '' ? '~' : s }
const say = (rows) => globalThis.feegaSay?.('sheet', rows)

const rules = () => ({ tolerance: 2, maxElements: 5, linkCap: 200 })

function sourceOf(text) {
  const found = String(text ?? '').match(SOURCE)
  return found ? { file: found[1], line: Number(found[2]), col: found[3] ? Number(found[3]) : 0 } : null
}

function issueOf(kind, message, src, count = 1) {
  return { kind, severity: RULES[kind].severity, message, src, count }
}

function requestKind(item) {
  if (item.status === undefined) return 'request-failed'
  return item.status >= SERVER_STATUS ? 'request-server' : 'request-client'
}

const ERROR_KINDS = {
  exception: () => 'exception',
  console: () => 'console',
  resource: () => 'resource',
  request: requestKind
}

function errorIssues(items) {
  return (items ?? []).flatMap((item) => {
    const pick = ERROR_KINDS[item.kind]
    return pick ? [issueOf(pick(item), item.message, item.src, item.count)] : []
  })
}

function linkIssues(sites) {
  return (sites ?? []).flatMap((site) => {
    const name = site.text === '' ? 'Link' : site.text
    const status = bridge.statuses[site.path]
    if (status !== undefined && status !== null && status >= FAILED_STATUS) return [issueOf('link-broken', `${name} goes to ${site.path}: ${status}`, site.src)]
    if (status === null) return [issueOf('link-unreachable', `${name} goes to ${site.path}: no answer`, site.src)]
    return []
  })
}

function mobileIssues(report) {
  if ((report.viewport?.w ?? 0) > PHONE_WIDTH) return []
  const page = report.overflow?.page ?? null
  const wide = page !== null && page.scrollWidth - page.width > (RULES['page-overflow'].threshold ?? 0)
  return [
    ...(wide ? [issueOf('page-overflow', `The page scrolls sideways: ${page.scrollWidth}px wide on a ${page.width}px screen`, null)] : []),
    ...(report.overflow?.elements ?? []).filter((e) => e.overflow > (RULES['element-overflow'].threshold ?? 0)).map((e) => issueOf('element-overflow', `<${e.tag}> sticks out ${e.overflow}px past the screen`, e.src)),
    ...(report.clipped ?? []).filter((c) => c.overflow > (RULES['text-clipped'].threshold ?? 0)).map((c) => issueOf('text-clipped', `<${c.tag}> cuts off its text: "${c.text}"`, c.src))
  ]
}

function designIssues(facts) {
  if (!facts) return []
  const limit = (kind) => RULES[kind].threshold ?? 0
  return [
    ...(facts.titles ?? []).filter((t) => t.words > limit('title-long')).map((t) => issueOf('title-long', `The main title has ${t.words} words: a visitor reads it in a glance only under ${limit('title-long')}. Keep the promise, move the detail below.`, t.src)),
    ...(facts.crowded ?? []).filter((g) => g.count > limit('primary-crowd')).map((g) => issueOf('primary-crowd', `${g.count} buttons share the main colour in one section: the visitor can't tell which one matters. Keep one primary, make the rest secondary.`, g.src)),
    ...((facts.fonts ?? []).length > limit('fonts-many') ? [issueOf('fonts-many', `${facts.fonts.length} fonts in use (${facts.fonts.join(', ')}): more than ${limit('fonts-many')} reads as noise. Pick one for text, at most one for titles.`, null)] : []),
    ...((facts.sizes ?? []).length > limit('sizes-many') ? [issueOf('sizes-many', `${facts.sizes.length} text sizes (${facts.sizes.join(', ')}px): a clear hierarchy needs about 5. Snap them to a scale.`, null)] : []),
    ...(facts.slop ?? []).map((c) => issueOf('copy-slop', `Filler words: ${c.words.join(', ')}. They say nothing a visitor can check. Say what it does, with a number or an example.`, c.src)),
    ...(facts.noAlt ?? []).map((src) => issueOf('image-no-alt', 'This image has no description: screen readers skip it and search engines can\'t read it. Add an alt, or alt="" if it is decoration.', src)),
    ...(facts.smallTargets ?? []).map((t) => issueOf('tap-small', `${t.w}×${t.h}px is hard to tap: a finger needs ${limit('tap-small')}×${limit('tap-small')}px. Grow the padding.`, t.src)),
    ...(facts.viewportTied ?? []).map((t) => issueOf('viewport-tied', `<${t.tag}> grows with the screen height. The canvas shows the page in a frame as tall as the page, so it fills the frame and pushes the rest out of sight. Size it by its content, cap it with height plus max-height, or use a fixed min-height instead of vh/svh/dvh.`, t.src))
  ]
}

function mergeIssues(lists) {
  const found = new Map()
  for (const issue of lists.flat()) {
    const key = `${issue.kind}|${issue.message}|${issue.src}`
    const known = found.get(key)
    found.set(key, known ? { ...known, count: Math.max(known.count, issue.count) } : issue)
  }
  return [...found.values()].sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity])
}

function issuesOfReport(report) {
  return mergeIssues([[...errorIssues(report.errors), ...linkIssues(report.links), ...mobileIssues(report), ...designIssues(report.design)]])
}

function atPicked(issue) {
  if (!bridge.picked?.file || !issue.src) return false
  const at = sourceOf(issue.src)
  return at !== null && at.file === bridge.picked.file && at.line === bridge.picked.line
}

function sendRows() {
  const rows = ['issuesreset', `info\t${bridge.instances}\t${bridge.classCount}`]
  for (const issue of bridge.issues) {
    const id = `${issue.kind}|${issue.message}|${issue.src}`
    rows.push(['issue', f(id), f(issue.severity), 'Checks', f(RULES[issue.kind].label), f(issue.message), f(issue.src)].join('\t'))
  }
  say(rows)
}

function recompute() {
  const merged = mergeIssues([...bridge.reports.values()].map((report) => issuesOfReport(report)))
  bridge.issues = bridge.picked ? merged.filter(atPicked) : []
  sendRows()
}

function missingLinks(report) {
  const now = Date.now()
  const paths = [...new Set((report.links ?? []).map((link) => link.path))]
  return paths.filter((path) => !(path in bridge.statuses) && (bridge.askedLinks.get(path) ?? 0) + LINK_ASK_TTL_MS < now)
}

function askLinks(source, report) {
  const paths = missingLinks(report)
  if (paths.length === 0) return
  for (const path of paths) bridge.askedLinks.set(path, Date.now())
  try { source?.postMessage({ type: 'feega:check-links', paths, concurrency: 3 }, '*') } catch {}
}

function heardChecked(source, report) {
  if (!report || typeof report !== 'object' || !report.viewport) return
  const key = `${report.path}::${Math.round(report.viewport.w)}`
  bridge.reports.set(key, report)
  askLinks(source, report)
  recompute()
}

function heardLinks(data) {
  for (const result of data.results ?? []) bridge.statuses[result.path] = result.status
  recompute()
}

function liveFrames() {
  return [...document.querySelectorAll('.page iframe')].filter((frame) => {
    const width = parseFloat(frame.style.width || '')
    return width > PHONE_WIDTH && frame.src
  })
}

function askFrame(frame) {
  clearTimeout(frame.__sheetAsk)
  frame.__sheetAsk = setTimeout(() => {
    try { frame.contentWindow?.postMessage({ type: 'feega:check', rules: rules() }, '*') } catch {}
  }, ASK_DELAY_MS)
}

function ensureProbe(src) {
  if (!src) return
  if (!bridge.probe) {
    const frame = document.createElement('iframe')
    frame.title = 'Page checks'
    frame.tabIndex = -1
    frame.setAttribute('aria-hidden', 'true')
    frame.style.cssText = `position:fixed;left:-9999px;top:0;width:${PROBE.width}px;height:${PROBE.height}px;border:0;pointer-events:none`
    frame.addEventListener('load', () => askFrame(frame))
    document.body.append(frame)
    bridge.probe = frame
  }
  if (bridge.probe.getAttribute('src') !== src) bridge.probe.src = src
  askFrame(bridge.probe)
}

function requestChecks() {
  const frames = liveFrames()
  for (const frame of frames) askFrame(frame)
  const src = frames[0]?.src ?? ''
  ensureProbe(src)
}

window.addEventListener('message', (event) => {
  const data = event.data
  if (!data || typeof data !== 'object') return
  if (data.type === 'feega:ready' || data.type === 'feega:links') {
    const source = event.source
    if (bridge.picked && source) {
      try { source.postMessage({ type: 'feega:check', rules: rules() }, '*') } catch {}
    }
    return
  }
  if (data.type === 'feega:checked') return heardChecked(event.source, data.report)
  if (data.type === 'feega:links-checked') return heardLinks(data)
})

window.addEventListener('feega-picked', (event) => {
  const raw = event.detail ?? null
  const source = raw?.source ?? {}
  bridge.picked = raw ? { file: source.file ?? '', line: source.line ?? 0, col: source.col ?? 0, instances: raw.instances ?? 0, classCount: raw.classCount ?? 0 } : null
  bridge.instances = raw?.instances ?? 0
  bridge.classCount = raw?.classCount ?? 0
  syncChatField()
  requestChecks()
  recompute()
})

addEventListener('feega-engine', () => {
  if (!bridge.picked) return
  setTimeout(requestChecks, 300)
})

function syncChatField() {
  const sheetOpen = Boolean(document.querySelector('input[placeholder^="ask Feego about this"]'))
  for (const field of document.querySelectorAll('input[placeholder="ask Feego"],textarea[placeholder="ask Feego"]')) {
    field.style.visibility = sheetOpen ? 'hidden' : ''
    field.style.pointerEvents = sheetOpen ? 'none' : ''
  }
}

setInterval(() => {
  if (globalThis.feegaCalm?.moving()) return
  syncChatField()
  if (!bridge.picked) return
  for (const frame of liveFrames()) {
    if (!frame.dataset.sheetWatch) {
      frame.dataset.sheetWatch = '1'
      frame.addEventListener('load', () => { if (bridge.picked) askFrame(frame) })
    }
  }
}, 300)
