const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const raw = (s) => String(s ?? '').replace(/[\t\r]+/g, ' ').trim()
const esc = (s) => raw(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n')
const num = (n) => (Number.isFinite(Number(n)) ? Number(n) : 0)
const LIMITS = { phoneWidth: 480, elements: 5, links: 200, linkConcurrency: 3 }
const CHECK = 'feega:check'
const CHECKED = 'feega:checked'
const CHECK_LINKS = 'feega:check-links'
const LINKS_CHECKED = 'feega:links-checked'
const HEAD = 'feega:head'
const HEAD_RESULT = 'feega:head:result'
const OUTLINE = 'feega:outline'
const OUTLINED = 'feega:outlined'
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
const SEVERITY_RANK = { error: 2, warning: 1, info: 0, suggestion: -1 }
const rank = (s) => SEVERITY_RANK[s] ?? 0
const issueKey = (i) => `${i.kind}|${i.message}|${i.src}`
const toneOf = (severity) => (rank(severity) >= rank('error') ? 'error' : rank(severity) <= rank('info') && severity === 'info' ? 'info' : 'warning')
const ORIGIN_LABEL = { check: 'Checks', persona: 'Personas', design: 'Impeccable', copy: 'Copy', drift: 'Design system' }
const ORIGIN_BIT = { check: 1, persona: 2, design: 4, copy: 8, drift: 16 }
const SOURCE_ORDER = ['check', 'persona', 'design', 'copy', 'drift']
const SOURCE_PREF = 'feega.checkgaps.sources'
const BADGES_PREF = 'feega.checkgaps.badges'
const ignoredKey = 'feega.alerts.left'
const loadList = (key, fallback) => { try { const v = JSON.parse(localStorage.getItem(key) ?? 'null'); return Array.isArray(v) ? v : fallback } catch { return fallback } }
const legacyIgnored = loadList(ignoredKey, []).filter((x) => typeof x === 'string')
const persistLegacy = () => { try { localStorage.setItem(ignoredKey, JSON.stringify(legacyIgnored.slice(-500))) } catch { return } }
const savedSources = loadList(SOURCE_PREF, null)
let sources = Array.isArray(savedSources) ? savedSources.filter((x) => SOURCE_ORDER.includes(x)) : [...SOURCE_ORDER]
let badgesOn = (() => { try { return localStorage.getItem(BADGES_PREF) !== '0' } catch { return true } })()
const sourceMask = () => sources.reduce((n, one) => n | (ORIGIN_BIT[one] ?? 0), 0)
let engineIgnored = []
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
const DEVICE_WIDTH = { 0: 1440, 1: 390, 2: 768, 3: 1920 }
const DEVICE_HEIGHT = { 0: 900, 1: 844, 2: 1024, 3: 1080 }
const CLASSIC_HEIGHT = { 0: 810, 1: 693, 2: 1024, 3: 1080 }
const site = new Map()
const probes = new Map()
const probeDone = new Set()
let probeQueue = []
let pickedSource = null
let panelOpen = false
let pinSig = ''
let pinLayer = null
let pinned = null
const PIN_HALF = 9
const PIN_FOLLOW_MS = 100
let openPinId = ''
let pickedInfo = null
let impactSeq = 0
let sheetTick = 0
let outline = []
let outlineAt = 0
let design = { state: 'ready', running: false, checked: false, score: null, notice: '', by: '', route: '' }
let designSource = []
let designBrowser = null
let drift = null
let textDrift = null
let buttons = null
let personas = []
let reviews = []
let seo = { rev: 0, status: 'idle', route: '', framework: '', data: null }
let lastSeoReq = 0

const toEngine = (obj) => { const fn = rawSend ?? globalThis.feegaSend; if (typeof fn === 'function') fn(JSON.stringify(obj)) }
const frames = () => [...document.querySelectorAll('iframe[title="Live page"]')]
const slotOf = (source) => { const f = frames().find((f) => f.contentWindow === source); return f && f.dataset.slot !== undefined ? Number(f.dataset.slot) : -1 }
const slotState = (slot) => { let one = slots.get(slot); if (!one) { one = { report: null, head: null, src: '', askedAt: 0 }; slots.set(slot, one) } return one }
const frameOf = (slot) => frames().find((f) => Number(f.dataset.slot) === slot) ?? null
const post = (slot, message) => { try { frameOf(slot)?.contentWindow?.postMessage(message, '*') } catch { return } }
const postWin = (win, message) => { try { win?.postMessage(message, '*') } catch { return } }
const routeNow = () => { const one = slots.get(0)?.report?.path; return one ?? globalThis.feegaEngine?.route ?? '/' }
const engineUrl = () => globalThis.feegaEngine?.linked ? globalThis.feegaEngine.url : ''

const issueOf = (kind, message, src = null, count = 1) => ({ kind, severity: RULES[kind].severity, message, src, count })

function errorIssues(items) {
  return (items ?? []).flatMap((item) => {
    const kind = item.kind === 'exception' ? 'exception' : item.kind === 'console' ? 'console' : item.kind === 'resource' ? 'resource' : item.kind === 'request' ? (item.status === undefined ? 'request-failed' : item.status >= 500 ? 'request-server' : 'request-client') : null
    return kind ? [issueOf(kind, item.message, item.src ?? null, item.count ?? 1)] : []
  })
}

function linkIssue(siteLink) {
  const name = siteLink.text === '' || siteLink.text == null ? 'Link' : siteLink.text
  const goes = `${name} goes to ${siteLink.path}`
  const status = statuses[siteLink.path]
  if (status !== undefined && status !== null && status >= 400) return issueOf('link-broken', `${goes}: ${status}`, siteLink.src ?? null)
  return status === null ? issueOf('link-unreachable', `${goes}: no answer`, siteLink.src ?? null) : null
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
  const all = [...errorIssues(report.errors), ...(report.links ?? []).flatMap((siteLink) => linkIssue(siteLink) ?? []), ...mobileIssues(report), ...designIssues(report.design)]
  for (const issue of all) {
    const key = issueKey(issue)
    const known = found.get(key)
    found.set(key, known ? { ...known, count: Math.max(known.count, issue.count) } : issue)
  }
  return [...found.values()].sort((a, b) => rank(b.severity) - rank(a.severity))
}

function mergeIssues(lists) {
  const found = new Map()
  for (const issue of lists.flat()) {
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

const copyRules = {
  'em-dash': { label: 'Em dash', severity: 'warning', message: 'An em dash in the copy. Use a comma or a full stop.', flags: (item, page) => item.text.includes('—') && (['a', 'button', 'label'].includes(item.tag) || page.dashes > 1), fix: (text) => text.replace(/\s?—\s?/g, ', ') },
  'mixed-quotes': { label: 'Mixed quotes', severity: 'info', message: 'Curly and straight quotes are mixed in the project. Match the majority style.', flags: (item, page) => (page.quotes === 'straight' ? /[‘’“”]/.test(item.text) : page.quotes === 'curly' ? /['"]/.test(item.text) : false), fix: (text, page) => page.quotes === 'straight' ? text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"') : text.replace(/(\p{L})'(\p{L})/gu, '$1’$2') },
  ellipsis: { label: 'Ellipsis character', severity: 'info', message: 'The ellipsis character outside a loading state. Use three dots.', flags: (item) => item.text.includes('…') && !/^(loading|saving|sending|please wait|working)/i.test(item.text.trim()), fix: (text) => text.replace(/…/g, '...') },
  glyph: { label: 'Decorative glyph', severity: 'info', message: 'An arrow or emoji decorating a heading or button.', flags: (item, page) => page.decorated.includes(item.at) && /\s?[→↗✓✨]|\s?\p{Extended_Pictographic}/u.test(item.text) && page.glyphs > 2, fix: (text) => text.replace(/\s?[→↗✓✨]|\s?\p{Extended_Pictographic}/gu, '').trim() },
  'stock-word': { label: 'Stock AI word', severity: 'warning', message: 'Stock AI vocabulary. Say the plain thing.', flags: (item, page) => /\b(seamless(ly)?|effortless(ly)?|elevate[sd]?|unlock(s|ed|ing)?|empower(s|ed|ing)?|delve[sd]?|robust|leverage[sd]?|supercharge[sd]?|game-changer|cutting-edge|tapestry)\b/i.test(item.text) && page.stock > 2, fix: null },
  whitespace: { label: 'Odd whitespace', severity: 'info', message: 'A non-breaking or zero-width space in the copy.', flags: (item) => { const odd = [...item.text.matchAll(/[\u00A0\u202F\u200B]/g)].filter((m) => !/\d[\u00A0\u202F]\S/.test(item.text.slice(Math.max(0, m.index - 1), m.index + 2))).length; return odd > 0 }, fix: (text) => text.replace(/\u200B/g, '').replace(/[\u00A0\u202F]/g, ' ') }
}

function tagOfRole(role) {
  if (role === 'heading') return 'h1'
  if (role === 'link') return 'a'
  if (role === 'button') return 'button'
  if (role === 'item') return 'li'
  if (role === 'field') return 'label'
  return 'p'
}

function copyFindingsOf(elements) {
  const items = (elements ?? []).filter((e) => e && typeof e.src === 'string' && typeof e.text === 'string' && e.text !== '').map((e) => ({ at: e.src, tag: tagOfRole(e.role), text: e.text, box: e.box }))
  if (items.length === 0) return []
  const curly = items.filter((i) => /[‘’“”]/.test(i.text)).length
  const straight = items.filter((i) => /['"]/.test(i.text)).length
  const page = {
    quotes: curly > 0 && straight > 0 ? (curly > straight ? 'curly' : 'straight') : null,
    dashes: items.reduce((n, i) => n + (i.text.match(/—/g)?.length ?? 0), 0),
    decorated: items.filter((i) => ['a', 'button', 'label', 'h1'].includes(i.tag)).map((i) => i.at),
    glyphs: items.filter((i) => ['a', 'button', 'label', 'h1'].includes(i.tag)).reduce((n, i) => n + (i.text.match(/\s?[→↗✓✨]|\s?\p{Extended_Pictographic}/gu)?.length ?? 0), 0),
    stock: items.reduce((n, i) => n + (i.text.match(/\b(seamless(ly)?|effortless(ly)?|elevate[sd]?|unlock(s|ed|ing)?|empower(s|ed|ing)?|delve[sd]?|robust|leverage[sd]?|supercharge[sd]?|game-changer|cutting-edge|tapestry)\b/gi)?.length ?? 0), 0)
  }
  const out = []
  for (const item of items) {
    for (const [rule, spec] of Object.entries(copyRules)) {
      if (!spec.flags(item, page)) continue
      const fixed = spec.fix ? spec.fix(item.text, page) : null
      out.push({ rule, at: item.at, was: item.text, fixed: fixed !== null && fixed !== item.text ? fixed : null, label: spec.label, message: spec.message, severity: spec.severity, tag: item.tag })
    }
  }
  return out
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
  const driftCount = drift ? drift.styles.reduce((n, s) => n + (s.occurrences?.length ?? 0), 0) : 0
  const textCount = textDrift ? textDrift.styles.reduce((n, s) => n + (s.occurrences?.length ?? 0), 0) : 0
  const detached = buttons?.detached?.length ?? 0
  if (driftCount > 0) add('style-drift', 'warning', `Style drift: ${driftCount} unlinked ${driftCount === 1 ? 'colour' : 'colours'}`)
  if (textCount > 0) add('text-drift', 'warning', `Style drift: ${textCount} text ${textCount === 1 ? 'style' : 'styles'} written by hand`)
  if (detached > 0) add('detached-buttons', 'warning', `${detached} ${detached === 1 ? 'button does' : 'buttons do'} not use the shared Button`)
  const order = { error: 0, warning: 1, suggestion: 2 }
  return list.sort((a, b) => order[a.severity] - order[b.severity])
}

function fileOfRoute(route) {
  const one = [...site.values()].flatMap((m) => [...m.values()]).find((r) => r.path === route)
  return one?.file ?? null
}

function sourceParts(text) {
  const m = String(text ?? '').match(/^(.+?):(\d+)(?::(\d+))?$/)
  return m ? { file: m[1], line: Number(m[2]), col: m[3] ? Number(m[3]) : 0 } : null
}

function boxesFor(route) {
  const rows = [...(site.get(route)?.values() ?? [])]
  const ordered = [...rows].sort((a, b) => num(b.viewport?.w) - num(a.viewport?.w))
  const boxes = {}
  for (const row of [...ordered].reverse()) for (const [key, box] of Object.entries(row.boxes ?? {})) boxes[key] = box
  for (const el of outline) if (el?.src && el.box) boxes[el.src] = el.box
  return boxes
}

function driftProblemsOf(view, scope) {
  if (!view?.styles) return []
  const label = scope === 'colour' ? 'Unlinked colour' : 'Hand-set text style'
  return view.styles.flatMap((style) => (style.occurrences ?? []).map((one) => ({
    id: `drift|${scope}|${one.file}|${one.line}|${one.col}`,
    origin: 'drift',
    severity: 'warning',
    from: ORIGIN_LABEL.drift,
    label,
    text: `${one.literal} should be ${one.replacement}`,
    src: `${one.file}:${one.line}:${one.col}`,
    drift: { scope, token: style.token, at: { file: one.file, line: one.line, col: one.col } }
  })))
}

function buttonProblemsOf(report) {
  return (report?.detached ?? []).map((one) => ({
    id: `button|${one.file}|${one.line}|${one.col}`,
    origin: 'drift',
    severity: 'warning',
    from: ORIGIN_LABEL.drift,
    label: 'Detached button',
    text: `<${one.tag}> "${one.label}" does not use the shared Button`,
    src: `${one.file}:${one.line}:${one.col}`,
    button: one
  }))
}

function designProblemsOf(findings) {
  return (findings ?? []).map((finding) => ({
    id: `design|${finding.rule}|${finding.file}|${finding.line}|${finding.selector}`,
    origin: 'design',
    severity: finding.severity === 'error' ? 'error' : 'warning',
    from: ORIGIN_LABEL.design,
    label: finding.name,
    text: finding.description,
    src: finding.file && finding.line ? `${finding.file}:${finding.line}` : null,
    finding
  }))
}

function personaProblemsOf(route) {
  return reviews.filter((note) => note.route === route && note.status !== 'resolved').map((note) => ({
    id: note.id,
    origin: 'persona',
    severity: note.severity === 'blocker' ? 'error' : 'warning',
    from: `Persona ${note.persona}`,
    label: 'Review note',
    text: note.text,
    src: note.source ?? null,
    note
  }))
}

function originOf(problem) {
  if (problem.origin === 'check') return [problem.issue]
  return []
}

function isIgnored(problem) {
  if (engineIgnored.some((entry) => (typeof entry === 'string' ? entry : entry?.id) === problem.id)) return true
  return problem.origin === 'check' && legacyIgnored.includes(problem.id)
}

function levelOf(problem) {
  if (problem.origin === 'drift') return 1
  return problem.severity === 'error' ? 3 : problem.severity === 'warning' ? 2 : 1
}

function labelOfProblem(p) {
  if (p.origin === 'copy') return p.copy.label
  return p.label
}

function fixPromptFor(page, file, issue) {
  const where = file === null ? '' : ` (${file})`
  const onPhone = RULES[issue.kind]?.group === 'mobile'
  return [
    `Fix a problem on the page ${page.route}${where}.`,
    `Problem: ${RULES[issue.kind].label}. ${issue.message}`,
    ...(issue.src === null ? [] : [`Where: ${issue.src}`]),
    ...(issue.count > 1 ? [`Seen ${issue.count} times.`] : []),
    ...(onPhone ? ['Seen on a phone screen.'] : []),
    'Find the cause in the code and fix it.'
  ].join('\n')
}

function copyFixPrompt(found, route) {
  return [`Fix a copy problem on the page ${route}.`, `${found.label}: ${found.message}`, `Where: ${found.at}`, `Text: ${found.was}`, 'Rewrite the text in plain words and edit it in the source.'].join('\n')
}

function noteFixPrompt(note, file) {
  const device = note.device ?? 'desktop'
  return [
    `Fix a problem on the page ${note.route}${file ? ` (${file})` : ''}${note.source ? `, at ${note.source}` : ''}.`,
    `Problem, from the persona ${note.persona} (${note.severity}): ${note.text}`,
    'Find the cause in the code and fix it.',
    `Then check it again: call feega_review screen with route ${note.route}, persona ${note.persona} and device ${device}. If the problem is gone, call feega_review note with id ${note.id} and status resolved. If it is still there, call it with id ${note.id} and the updated text.`
  ].join('\n')
}

function noteReviewPrompt(note) {
  const device = note.device ?? 'desktop'
  const mine = reviews.filter((one) => one.route === note.route && one.persona === note.persona && one.status !== 'resolved')
  return [
    `Review ${note.route} again as the persona ${note.persona} on ${device}: call feega_review screen with route ${note.route}, persona ${note.persona} and device ${device}.`,
    'Earlier notes, now maybe fixed. Look at the new screen and check each one:',
    ...mine.map((one) => `- ${one.id}: ${one.text}${one.source ? ` (${one.source})` : ''}`),
    'For each note that is fixed, call feega_review note with its id and status resolved. For each that is not, call it with its id and the updated text. Add new notes for new problems.'
  ].join('\n')
}

function driftPrompt(problem, route, file) {
  const where = file === null ? '' : ` (${file})`
  return [`Fix a design system problem on the page ${route}${where}.`, `${problem.label}: ${problem.text}`, ...(problem.src === null ? [] : [`Where: ${problem.src}`]), 'Use the shared tokens and components from the design system. Find the cause in the code and fix it.'].join('\n')
}

function designPrompt(problem, route, file) {
  const finding = problem.finding
  const where = file === null ? '' : ` (${file})`
  return [
    `Fix a design problem on the page ${route}${where}.`,
    `Impeccable rule ${finding.rule}: ${finding.name}. ${finding.description}`,
    ...(problem.src === null ? [] : [`Where: ${problem.src}`]),
    ...(finding.selector === null ? [] : [`Selector: ${finding.selector}`]),
    ...(finding.snippet === '' ? [] : [`Found: ${finding.snippet}`]),
    'Follow DESIGN.md. Find the cause in the code and fix it.'
  ].join('\n')
}

function actionsOf(problem) {
  if (problem.ignored) return { a1: 'restore', a2: '', a3: '' }
  const direct = problem.origin === 'copy' && problem.copy?.fixed ? 'text' : problem.origin === 'drift' && problem.drift ? 'link' : null
  const agent = problem.origin === 'persona' || problem.origin === 'copy' || problem.origin === 'drift' || problem.origin === 'design' || problem.origin === 'check' ? 'agent' : null
  return { a1: direct ?? agent ?? '', a2: direct ? agent ?? '' : '', a3: 'ignore' }
}

function buildProblems() {
  const route = routeNow()
  const merged = mergeIssues([...(site.get(route)?.values() ?? [])].map((report) => issuesOfReport(report)))
  const file = fileOfRoute(route)
  const list = []
  for (const issue of merged) {
    const ignored = legacyIgnored.includes(issueKey(issue))
    list.push({ id: issueKey(issue), origin: 'check', severity: issue.severity, from: ORIGIN_LABEL.check, label: RULES[issue.kind].label, text: issue.message, src: issue.src, issue, ignored })
  }
  for (const found of copyFindingsOf(outline)) {
    list.push({ id: `copy|${found.rule}|${found.at}`, origin: 'copy', severity: found.severity, from: ORIGIN_LABEL.copy, label: found.label, text: found.message, src: found.at, copy: found, ignored: false })
  }
  for (const problem of driftProblemsOf(drift, 'colour')) list.push({ ...problem, ignored: false })
  for (const problem of driftProblemsOf(textDrift, 'text')) list.push({ ...problem, ignored: false })
  for (const problem of buttonProblemsOf(buttons)) list.push({ ...problem, ignored: false })
  for (const problem of personaProblemsOf(route)) list.push({ ...problem, ignored: false })
  for (const problem of designProblemsOf([...designSource, ...(designBrowser?.route === route ? designBrowser.findings : [])])) list.push({ ...problem, ignored: false })
  return list.map((problem) => {
    problem.ignored = isIgnored(problem)
    const actions = actionsOf(problem)
    problem.a1 = actions.a1
    problem.a2 = actions.a2
    problem.a3 = actions.a3
    problem.level = levelOf(problem)
    problem.prompt = problem.origin === 'check' && problem.issue ? fixPromptFor({ route, path: route }, file, problem.issue)
      : problem.origin === 'persona' && problem.note ? noteFixPrompt(problem.note, file)
      : problem.origin === 'copy' && problem.copy ? copyFixPrompt(problem.copy, route)
      : problem.origin === 'drift' ? driftPrompt(problem, route, file)
      : problem.origin === 'design' && problem.finding ? designPrompt(problem, route, file)
      : ''
    return problem
  })
}

function placesOf(problem) {
  if (problem.places?.length) return problem.places
  return problem.src ? [problem.src] : []
}

function pinsOf(problems, route) {
  if (!badgesOn) return []
  const wanted = problems.filter((p) => !p.ignored && p.origin !== 'persona' && (sourceMask() & (ORIGIN_BIT[p.origin] ?? 0)) !== 0)
  const boxes = boxesFor(route)
  const groups = new Map()
  for (const problem of wanted) {
    for (const place of placesOf(problem)) {
      const at = sourceParts(place)
      if (!at) continue
      const key = `${at.file}:${at.line}:${at.col}`
      const group = groups.get(key) ?? { id: key, slot: 0, problems: [], box: null, severity: problem.severity }
      group.problems.push(problem)
      group.box = group.box ?? boxes[place] ?? boxes[`${at.file}:${at.line}:${at.col}`] ?? outline.find((el) => sourceParts(el.src)?.file === at.file && sourceParts(el.src)?.line === at.line)?.box ?? null
      if (rank(problem.severity) > rank(group.severity)) group.severity = problem.severity
      groups.set(key, group)
    }
  }
  const unique = new Map()
  for (const group of groups.values()) {
    if (group.box === null) continue
    group.problems.sort((a, b) => rank(b.severity) - rank(a.severity))
    const key = `${group.box.x}|${group.box.y}|${group.box.w ?? group.box.width}|${group.box.h ?? group.box.height}`
    const known = unique.get(key)
    if (known) {
      for (const p of group.problems) if (!known.problems.includes(p)) known.problems.push(p)
      if (rank(group.severity) > rank(known.severity)) known.severity = group.severity
    } else unique.set(key, group)
  }
  return [...unique.values()]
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
    const issues = issuesOfReport(one.report).filter((i) => !legacyIgnored.includes(issueKey(i)) && !engineIgnored.some((e) => (typeof e === 'string' ? e : e?.id) === issueKey(i)))
    total += issues.length
    for (const issue of issues) if (worst === null || rank(issue.severity) > rank(worst)) worst = issue.severity
    marks.push({ slot, report: one.report, issues })
  }
  const allProblems = buildProblems()
  const liveProblems = allProblems.filter((p) => !p.ignored)
  const findings = computeFindings()
  const foundReady = Boolean(slot0?.head) && pathsLoaded
  list.push(['ui', sourceMask(), badgesOn ? 1 : 0].join('\t'))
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
  const designState = linked ? design.state : 'off'
  list.push(['design', clean(designState), design.running && linked ? 1 : 0, design.checked ? 1 : 0, design.score ? num(design.score.score) : 0, clean(design.score?.letter ?? ''), clean(design.by ?? ''), design.score ? num(design.score.desktop) : 0, design.score ? num(design.score.mobile) : 0, clean(design.notice ?? ''), design.score ? 1 : 0].join('\t'))
  for (const cat of design.score?.categories ?? []) list.push(['dcat', clean(cat.label), num(cat.score), num(cat.mobile), clean(cat.reason ?? '')].join('\t'))
  list.push('sitereset')
  const routes = [...(site.keys())]
  for (const routeKey of routes) {
    const reports = [...(site.get(routeKey)?.values() ?? [])]
    if (reports.length === 0) continue
    const issues = mergeIssues(reports.map((report) => issuesOfReport(report))).filter((issue) => !legacyIgnored.includes(issueKey(issue)))
    const worstSev = issues.reduce((top, issue) => (top === null || rank(issue.severity) > rank(top) ? issue.severity : top), null)
    const index = (globalThis.feegaEngine?.routes ?? []).indexOf(routeKey)
    list.push(['site', clean(routeKey), issues.length, worstSev ?? '', reports.some((r) => num(r.viewport?.w) <= LIMITS.phoneWidth) || probeDone.has(routeKey) ? 1 : 0, index < 0 ? 999 : index].join('\t'))
  }
  list.push('personasreset')
  for (const one of personas) list.push(['persona', clean(one.slug), clean(one.name), clean(one.seed ?? one.slug)].join('\t'))
  list.push('reviewsreset')
  for (const note of reviews.filter((n) => n.status !== 'resolved')) {
    list.push(['review', clean(note.id), clean(note.persona), clean(note.route), clean(note.device ?? 'desktop'), clean(note.severity), clean(note.status), clean(note.source ?? ''), clean(note.text), esc(noteFixPrompt(note, fileOfRoute(note.route))), esc(noteReviewPrompt(note))].join('\t'))
  }
  list.push('probreset')
  for (const p of allProblems) {
    list.push(['prob', clean(p.id), p.origin, p.severity, clean(p.from), clean(p.label), clean(p.text), clean(p.src ?? ''), p.level, p.ignored ? 1 : 0, p.a1, p.a2, p.a3, esc(p.prompt)].join('\t'))
  }
  list.push('pinreset')
  for (const pin of pinsOf(liveProblems, route)) {
    list.push(['ppin', clean(pin.id), pin.severity, pin.slot, pin.box.x, pin.box.y, pin.box.w, pin.box.h].join('\t'))
    for (const p of pin.problems) list.push(['pinprob', clean(pin.id), clean(p.id)].join('\t'))
  }
  return list
}

function pinLayerRoot() {
  if (pinLayer) return pinLayer
  const style = document.createElement('style')
  style.textContent = `
    .checkgaps-pins{position:fixed;inset:0;pointer-events:none;z-index:80;font-family:"Feega Layout",system-ui,sans-serif}
    .checkgaps-pin{position:absolute;pointer-events:auto}
    .checkgaps-dot{display:grid;place-items:center;width:18px;height:18px;padding:0;border:0;border-radius:9px;background:#ff5100;color:#fff;font:700 10px/1 "Feega Layout",system-ui,sans-serif;box-shadow:0 0 0 2px #fff,0 2px 6px rgb(0 0 0 / 35%);cursor:pointer}
    .checkgaps-dot[data-severity="error"]{background:#e5484d}
    .checkgaps-dot[data-severity="info"]{background:#1f5eff}
  `
  document.head.append(style)
  pinLayer = document.createElement('div')
  pinLayer.className = 'checkgaps-pins'
  const surface = document.getElementById('surface')
  const before = document.getElementById('overlay') ?? document.getElementById('overlay-labels') ?? document.getElementById('access-overlay') ?? null
  surface.insertBefore(pinLayer, before)
  return pinLayer
}

function renderPins(route, problems) {
  const root = pinLayerRoot()
  const frame = frameOf(0)
  const off = panelOpen || !badgesOn || !globalThis.feegaEngine?.linked || (frame && getComputedStyle(frame).visibility === 'hidden')
  root.style.display = off ? 'none' : ''
  if (off) return
  if (!frame || !frame.src) { root.innerHTML = ''; pinSig = ''; return }
  const rect = frame.getBoundingClientRect()
  const styleW = parseFloat(frame.style.width || '') || 1440
  const scale = rect.width / styleW
  const uncovered = globalThis.feegaUncovered ?? (() => true)
  const pins = pinsOf(problems, route).map((pin) => ({ ...pin, x: rect.left + (pin.box.x + pin.box.w) * scale, y: rect.top + (pin.box.y + pin.box.h) * scale })).filter((pin) => uncovered(pin.x, pin.y))
  const sig = `${Math.round(rect.left)},${Math.round(rect.top)},${Math.round(scale * 1000)},${pins.map((p) => `${p.id}:${p.box.x}:${p.box.y}:${p.problems.length}:${p.severity}`).join(';')}`
  if (sig === pinSig) return
  pinSig = sig
  root.innerHTML = ''
  for (const pin of pins) {
    if (openPinId && pin.id !== openPinId) continue
    const el = document.createElement('div')
    el.className = 'checkgaps-pin'
    el.dataset.id = pin.id
    el.style.left = `${Math.round(pin.x - PIN_HALF)}px`
    el.style.top = `${Math.round(pin.y - PIN_HALF)}px`
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'checkgaps-dot'
    button.dataset.severity = pin.severity
    button.setAttribute('aria-label', 'Show problems')
    button.textContent = pin.problems.length > 1 ? String(pin.problems.length) : '!'
    button.addEventListener('pointerdown', (event) => event.stopPropagation())
    button.addEventListener('pointerup', (event) => event.stopPropagation())
    button.addEventListener('click', (event) => {
      event.stopPropagation()
      openPinId = openPinId === pin.id ? '' : pin.id
      pinSig = ''
      globalThis.feegaSay?.('checks', [`openpin\t${pin.id}`])
      emit()
    })
    el.append(button)
    root.append(el)
  }
}

function emit() {
  if (typeof globalThis.feegaSay !== 'function') return
  if (globalThis.feegaCalm?.moving()) return
  const rows = buildRows()
  const sig = rows.join('\n')
  if (sig === lastEmit) return
  lastEmit = sig
  const routeNowForPins = slots.get(0)?.report?.path ?? globalThis.feegaEngine?.route ?? '/'
  pinned = [routeNowForPins, buildProblems().filter((p) => !p.ignored)]
  renderPins(...pinned)
  globalThis.feegaSay('checks', rows)
}

function emitSeo() {
  if (typeof globalThis.feegaSay !== 'function') return
  const status = !globalThis.feegaEngine?.linked ? 'off' : seo.data ? 'loaded' : seo.status
  const rows = [`seostate\t${seo.rev}\t${status}\t${clean(seo.route)}\t${clean(seo.framework)}`]
  for (const field of seo.data?.fields ?? []) rows.push(['seof', field.key, clean(field.value ?? ''), field.origin ?? '', clean(field.file ?? ''), field.line ?? '', clean(field.note ?? '')].join('\t'))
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

function askOutline(force = false) {
  if (globalThis.feegaCalm?.moving()) return
  const now = Date.now()
  if (!force && now - outlineAt < 800) return
  const frame = frameOf(0)
  if (!frame?.src) return
  outlineAt = now
  try { frame.contentWindow?.postMessage({ type: OUTLINE, cap: 3000 }, '*') } catch { return }
}

function askLinks(win, report) {
  if (globalThis.feegaCalm?.moving()) return
  const now = Date.now()
  const missing = [...new Set((report.links ?? []).map((link) => link.path))].filter((path) => !(path in statuses) && !(pendingLinks.has(path) && now - pendingLinks.get(path) < 10000))
  if (missing.length === 0) return
  for (const path of missing) pendingLinks.set(path, now)
  postWin(win, { type: CHECK_LINKS, paths: missing, concurrency: LIMITS.linkConcurrency })
}

function askAll(fresh = false) {
  for (const [slot, one] of slots) {
    const frame = frameOf(slot)
    if (!frame || !frame.src) continue
    if (fresh) { one.report = null; one.head = null; one.askedAt = 0 }
    askCheck(slot, fresh)
    askHead(slot)
  }
  if (fresh) askOutline(true)
}

function recordReport(route, key, report) {
  if (!report || typeof report !== 'object') return
  const path = report.path || route || '/'
  let map = site.get(path)
  if (!map) { map = new Map(); site.set(path, map) }
  map.set(key, report)
}

function onReport(slot, report) {
  if (!report || typeof report !== 'object') return
  const state = slotState(slot)
  const changed = state.report?.path !== report.path || state.report?.viewport?.w !== report.viewport?.w
  state.report = report
  recordReport(report.path, `slot${slot}:${Math.round(num(report.viewport?.w))}`, report)
  askLinks(frameOf(slot)?.contentWindow, report)
  if (slot === 0) { askOutline(); if (!state.head || changed) askHead(slot) }
  emit()
}

function onProbeReport(route, report) {
  if (!report || typeof report !== 'object') return
  if (report.path !== route) return
  recordReport(route, `probe:${Math.round(num(report.viewport?.w))}`, report)
  const info = probes.get(route)
  if (info) { info.report = report; askLinks(info.frame.contentWindow, report) }
  emit()
  setTimeout(() => stopProbe(route), 1200)
}

function makeProbe(route) {
  const base = engineUrl()
  if (!base) return
  let url
  try { url = new URL(route, base).href } catch { return }
  const frame = document.createElement('iframe')
  frame.title = 'Site checks'
  frame.tabIndex = -1
  frame.setAttribute('aria-hidden', 'true')
  frame.dataset.route = route
  frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:390px;height:844px;border:0;opacity:0;pointer-events:none'
  frame.addEventListener('load', () => {
    const info = probes.get(route)
    if (!info) return
    setTimeout(() => postWin(info.frame.contentWindow, { type: CHECK, rules: { tolerance: 2, maxElements: LIMITS.elements, linkCap: LIMITS.links }, fresh: true }), 300)
  })
  document.body.append(frame)
  const timer = setTimeout(() => stopProbe(route), 15000)
  probes.set(route, { route, frame, timer, at: Date.now() })
  frame.src = url
}

function stopProbe(route) {
  const info = probes.get(route)
  if (!info) return
  clearTimeout(info.timer)
  info.frame.remove()
  probes.delete(route)
  probeDone.add(route)
  pumpProbes()
}

function pumpProbes() {
  if (!globalThis.feegaEngine?.linked || !engineUrl()) return
  if (probes.size > 0) return
  while (probeQueue.length > 0) {
    const route = probeQueue.shift()
    if (!route || probes.has(route)) continue
    makeProbe(route)
    return
  }
}

function queueProbes(routes) {
  probeQueue = [...routes].filter((route) => typeof route === 'string' && route && !probeDone.has(route))
  pumpProbes()
}

function routeList() {
  const list = globalThis.feegaEngine?.routes
  if (Array.isArray(list) && list.length > 0) return list
  return [...new Set([...site.keys()])]
}

function watchRoutes() {
  const routes = routeList()
  if (routes.length === 0) return
  const fresh = routes.filter((route) => !probeDone.has(route) && !probes.has(route))
  if (fresh.length > 0) queueProbes(fresh)
}

function heightFor(slot) {
  if (heightMode === 'device') return DEVICE_HEIGHT[slot] ?? 900
  if (heightMode === 'classic') return CLASSIC_HEIGHT[slot] ?? 810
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

function requestSeo() {
  if (!globalThis.feegaEngine?.linked) { seo.status = 'off'; emitSeo(); return }
  const route = routeNow()
  lastSeoReq = Date.now()
  seo.route = route
  seo.status = 'idle'
  toEngine({ kind: 'seo-read', route, locale: {} })
}

function seoWrite(key, value) {
  if (!globalThis.feegaEngine?.linked) return
  const route = seo.route || routeNow()
  toEngine({ kind: 'seo-write', route, changes: { [key]: value }, locale: {} })
}

function problemAct(id, act) {
  const problem = buildProblems().find((one) => one.id === id)
  if (!problem) return
  if (act === 'ignore') {
    if (problem.drift) toEngine({ kind: 'drift-except', ...problem.drift })
    else if (problem.button) toEngine({ kind: 'button-except', at: { file: problem.button.file, line: problem.button.line, col: problem.button.col } })
    else {
      engineIgnored = [...new Set([...engineIgnored.map((e) => (typeof e === 'string' ? e : e?.id)), id])]
      toEngine({ kind: 'ignore-problems', op: 'add', entries: [{ id, text: problem.text }] })
    }
  } else if (act === 'restore') {
    if (problem.drift) toEngine({ kind: 'drift-restore', ...problem.drift })
    else {
      engineIgnored = engineIgnored.filter((e) => (typeof e === 'string' ? e : e?.id) !== id)
      toEngine({ kind: 'ignore-problems', op: 'restore', entries: [{ id, text: problem.text }] })
    }
  } else if (act === 'link') {
    if (problem.drift) toEngine({ kind: 'drift-link', ...problem.drift })
  } else if (act === 'text') {
    if (problem.copy?.fixed) toEngine({ kind: 'edit', ask: { at: problem.copy.at, prop: 'text', value: problem.copy.fixed, was: problem.copy.was, route: routeNow(), locale: {} } })
  }
  emit()
}

function localOp(m) {
  if (m.op === 'ignore' && typeof m.key === 'string') {
    if (!legacyIgnored.includes(m.key)) legacyIgnored.push(m.key)
    persistLegacy()
    emit()
  } else if (m.op === 'height') {
    heightMode = m.mode === 'classic' || m.mode === 'device' ? m.mode : 'full'
    applyHeight(true)
    emit()
  } else if (m.op === 'close') {
    panelOpen = false
    openPinId = ''
    lastEmit = ''
    emit()
  } else if (m.op === 'open' || m.op === 'refresh') {
    panelOpen = true
    openPinId = ''
    const fresh = m.op === 'refresh'
    toEngine({ kind: 'audit-paths' })
    toEngine({ kind: 'design-read' })
    design.running = true
    toEngine({ kind: 'design-audit', scope: 'source' })
    askAll(fresh)
    for (const route of probeDone) if (fresh) probeDone.delete(route)
    queueProbes(routeList())
    emit()
  } else if (m.op === 'audit') {
    design.running = true
    const route = m.route || routeNow()
    const base = engineUrl()
    let url
    try { url = base ? new URL(route, base).href : undefined } catch { url = undefined }
    toEngine({ kind: 'design-audit', scope: 'browser', ...(url ? { url } : {}) })
    emit()
  } else if (m.op === 'install') {
    design.running = true
    toEngine({ kind: 'design-audit-install' })
    emit()
  } else if (m.op === 'seo-open') {
    requestSeo()
  } else if (m.op === 'seo-write' && typeof m.key === 'string') {
    seoWrite(m.key, String(m.value ?? ''))
  } else if (m.op === 'problem-act' && typeof m.id === 'string' && typeof m.act === 'string') {
    problemAct(m.id, m.act)
  } else if (m.op === 'sources') {
    sources = SOURCE_ORDER.filter((one) => (num(m.mask) & ORIGIN_BIT[one]) !== 0)
    try { localStorage.setItem(SOURCE_PREF, JSON.stringify(sources)) } catch {}
    emit()
  } else if (m.op === 'badges') {
    badgesOn = Boolean(m.on)
    try { localStorage.setItem(BADGES_PREF, badgesOn ? '1' : '0') } catch {}
    emit()
  } else if (m.op === 'open-at') {
    const at = sourceParts(m.src)
    if (at) toEngine({ kind: 'open', at })
  } else if (m.op === 'panel-note') {
    seo.status = seo.status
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
    if (message && message.kind === 'ignore-problems' && Array.isArray(message.entries)) {
      const problems = buildProblems()
      const left = []
      for (const entry of message.entries) {
        const found = problems.find((one) => one.id === entry.id)
        if (found?.drift) toEngine({ kind: message.op === 'restore' ? 'drift-restore' : 'drift-except', ...found.drift })
        else if (found?.button && message.op !== 'restore') toEngine({ kind: 'button-except', at: { file: found.button.file, line: found.button.line, col: found.button.col } })
        else {
          left.push(entry)
          const id = entry.id
          if (message.op === 'add' && !engineIgnored.some((e) => (typeof e === 'string' ? e : e?.id) === id)) engineIgnored.push(id)
          if (message.op === 'restore') engineIgnored = engineIgnored.filter((e) => (typeof e === 'string' ? e : e?.id) !== id)
        }
      }
      if (left.length > 0) previous(JSON.stringify({ ...message, entries: left }))
      emit()
      return
    }
    return previous(json)
  }
  rawSend = previous
  globalThis.feegaSend = wrapped
}


function impactLabelOf(impact, instances) {
  if (!impact) return { label: 'Checking where this lands', tone: 'pending', hint: '', files: [] }
  const count = (n, noun) => `${n} ${noun}${n === 1 ? '' : 's'}`
  if (impact.kind === 'local') return { label: instances > 1 ? `This file only · ×${instances} on this page` : 'This element only', tone: 'local', hint: '', files: [] }
  if (impact.kind === 'component') return { label: `${impact.name} component · used in ${count(impact.files?.length ?? 0, 'place')}${instances > 1 ? ` · ×${instances} here` : ''}`, tone: 'shared', hint: '', files: impact.files ?? [] }
  if (impact.kind === 'class') return { label: `.${impact.name} used in ${count(impact.elements ?? 0, 'place')} · ${count(impact.files?.length ?? 0, 'file')}`, tone: 'shared', hint: '', files: impact.files ?? [] }
  if (impact.kind === 'token') return { label: `${impact.name} used in ${count(impact.places ?? 0, 'place')}`, tone: 'shared', hint: '', files: impact.files ?? [] }
  return { label: `Impact unknown: ${impact.reason ?? ''}`, tone: 'unknown', hint: impact.reason ?? '', files: [] }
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
    site.clear()
    probeDone.clear()
    for (const route of [...probes.keys()]) stopProbe(route)
    outline = []
    lastEmit = ''
    statuses = {}
    seo = { rev: seo.rev + 1, status: 'off', route: '', framework: '', data: null }
    toEngine({ kind: 'audit-paths' })
    toEngine({ kind: 'design-read' })
    setTimeout(() => { queueProbes(routeList()); watchRoutes() }, 1200)
  } else if (message.kind === 'routes') {
    const routes = Array.isArray(message.routes) ? message.routes.filter((r) => r?.dynamic === false && typeof r.route === 'string').map((r) => r.route) : []
    queueProbes([...new Set([routeNow(), ...routes])])
  } else if (message.kind === 'ignored') {
    engineIgnored = Array.isArray(message.entries) ? message.entries.map((one) => one?.id).filter((id) => typeof id === 'string') : []
    emit()
  } else if (message.kind === 'design-findings') {
    design.state = message.state ?? 'ready'
    design.running = false
    design.checked = true
    design.notice = message.notice ?? ''
    design.by = message.by ?? ''
    design.score = message.score ?? null
    if (message.scope === 'source') designSource = message.findings ?? []
    else designBrowser = { route: message.route ?? routeNow(), findings: message.findings ?? [] }
    emit()
  } else if (message.kind === 'drift') {
    drift = message
    emit()
  } else if (message.kind === 'text-drift') {
    textDrift = message
    emit()
  } else if (message.kind === 'buttons') {
    buttons = message.report ?? null
    emit()
  } else if (message.kind === 'personas') {
    personas = Array.isArray(message.personas) ? message.personas : []
    emit()
  } else if (message.kind === 'reviews') {
    reviews = Array.isArray(message.notes) ? message.notes : []
    emit()
  } else if (message.kind === 'impact') {
    const label = impactLabelOf(message.impact, num(pickedInfo?.instances ?? 1))
    const rows = [['impact', clean(label.label), clean(label.tone), clean(label.hint), clean((label.files ?? []).map((f) => `${f.file}:${f.line}`).join('|'))].join('\t')]
    globalThis.feegaSay?.('sheet', rows)
  } else if (message.kind === 'seo') {
    seo.rev += 1
    seo.status = message.seo ? 'loaded' : 'none'
    seo.route = message.route ?? seo.route
    seo.framework = message.seo?.framework ?? ''
    seo.data = message.seo ?? null
    emitSeo()
  }
}

function sheetIssues() {
  if (!pickedSource) return
  const at = sourceParts(pickedSource)
  if (!at) return
  const rows = buildProblems().filter((problem) => problem.origin !== 'check' && !problem.ignored).filter((problem) => {
    const src = problem.src ?? problem.note?.source ?? ''
    const parts = sourceParts(src)
    return parts && parts.file === at.file && parts.line === at.line
  })
  if (rows.length === 0) return
  const list = rows.map((problem) => ['issue', clean(problem.id), problem.severity, clean(problem.from), clean(problem.label), clean(problem.text), clean(problem.src ?? '')].join('\t'))
  globalThis.feegaSay?.('sheet', list)
}

function onMessage(event) {
  const data = event.data
  if (!data || typeof data !== 'object') return
  if (data.type === 'feega:height' && num(data.documentHeight) > 0) {
    const slot = slotOf(event.source)
    if (slot !== 0) return
    lastMeasured = Math.round(num(data.documentHeight))
    if (heightMode !== 'full') {
      const h = heightFor(0)
      if (h !== null) sendHeight(0, h, true)
      event.stopImmediatePropagation()
    }
    return
  }
  const probe = [...probes.values()].find((one) => one.frame.contentWindow === event.source)
  if (probe) {
    if (data.type === CHECKED) onProbeReport(probe.route, data.report)
    else if (data.type === LINKS_CHECKED) {
      for (const result of data.results ?? []) if (typeof result?.path === 'string') { statuses[result.path] = result.status ?? null; pendingLinks.delete(result.path) }
      emit()
    }
    return
  }
  const slot = slotOf(event.source)
  if (data.type === BRIDGE_READY || data.type === LINKS) {
    if (slot >= 0) askCheck(slot)
  } else if (data.type === CHECKED) {
    if (slot >= 0) onReport(slot, data.report)
  } else if (data.type === LINKS_CHECKED) {
    for (const result of data.results ?? []) {
      if (typeof result?.path === 'string') statuses[result.path] = result.status ?? null
      pendingLinks.delete(result?.path)
    }
    emit()
  } else if (data.type === HEAD_RESULT) {
    if (slot >= 0) { slotState(slot).head = data.head ?? null; emit() }
  } else if (data.type === OUTLINED) {
    if (slot !== 0) return
    outline = Array.isArray(data.outline?.elements) ? data.outline.elements : []
    emit()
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
      if (frame.src) setTimeout(() => { askCheck(slot, true); askHead(slot); if (slot === 0) askOutline(true) }, 300)
    }
    if (frame.src && !state.report && Date.now() - state.askedAt > 1500) askCheck(slot)
  }
}

addEventListener('message', onMessage, true)
addEventListener('feega-message', onEngine)
addEventListener('feega-picked', (event) => {
  const detail = event.detail ?? null
  const source = detail?.source
  pickedInfo = detail
  pickedSource = source ? `${source.file}:${source.line}:${source.col ?? 0}` : null
  clearTimeout(sheetTick)
  if (pickedSource) {
    sheetTick = setTimeout(sheetIssues, 60)
    toEngine({ kind: 'impact', id: ++impactSeq, ask: { at: pickedSource, route: routeNow() } })
  }
})
let lastAudit = 0
let lastRoutes = 0
setInterval(() => {
  installSend()
  if (globalThis.feegaCalm?.moving()) return
  watchFrames()
  if (Date.now() - lastRoutes > 2000) { lastRoutes = Date.now(); watchRoutes() }
  const linked = Boolean(globalThis.feegaEngine?.linked)
  if (linked && Date.now() - lastAudit > 5000) {
    lastAudit = Date.now()
    toEngine({ kind: 'audit-paths' })
  }
  emit()
}, 500)
setTimeout(() => { installSend(); emit() }, 60)
setInterval(() => { if (pinned) renderPins(...pinned) }, PIN_FOLLOW_MS)
