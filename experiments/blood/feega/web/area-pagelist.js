const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const flag = (v) => (v ? '1' : '0')
const num = (n) => (Number.isFinite(Number(n)) ? Number(n) : 0)
const NOT_FOUND_VALUE = 'feega-not-found'
const NOT_FOUND_PATH = `/${NOT_FOUND_VALUE}`
const LINKED_CAP = 500
const IGNORED_KEY = 'feega.alerts.left'
const IGNORED_KEPT = 500
const PHONE_WIDTH = 480
const LIMITS = { phoneWidth: PHONE_WIDTH, elements: 5, links: 200, linkConcurrency: 3 }
const CHECK = 'feega:check'
const CHECKED = 'feega:checked'
const CHECK_LINKS = 'feega:check-links'
const LINKS = 'feega:links'
const LINKS_CHECKED = 'feega:links-checked'
const BRIDGE_READY = 'feega:source-map:ready'
const PROBE_TIMEOUT_MS = 8000
const PROBE_LINKS_MS = 3000
const PROBE_GAP_MS = 120
const PROBE_WIDTH = 390
const PROBE_HEIGHT = 844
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
const rankOf = (s) => RANK[s] ?? 0
const issueKey = (i) => `${i.kind}|${i.message}|${i.src}`

const pageOf = (route) => String(route ?? '').replace(/[?#].*$/, '')
const isNotFound = (path) => String(path ?? '').split('?')[0].split('/').includes(NOT_FOUND_VALUE)

const GROUP_SEG = /^\([^)]*\)$/
const SEGMENT_SYNTAX = [
  { kind: 'optional-catch-all', pattern: /^\[\[\.\.\.([^\]]+)\]\]$/ },
  { kind: 'catch-all', pattern: /^\[\.\.\.([^\]]+)\]$/ },
  { kind: 'optional', pattern: /^\[\[([^\]=]+)(?:=[^\]]+)?\]\]$/ },
  { kind: 'param', pattern: /^\[([^\].=]+)(?:=[^\]]+)?\]$/ }
]
const SPECIFICITY = { static: 4, param: 3, optional: 2, 'catch-all': 1, 'optional-catch-all': 0 }
const REQUIRED = new Set(['param', 'catch-all'])
const MULTI = new Set(['catch-all', 'optional-catch-all'])
const SKIPPABLE = new Set(['optional', 'optional-catch-all'])

const partsOf = (path) => String(path ?? '').replace(/[?#].*$/, '').split('/').filter(Boolean)
const segmentOf = (part) => {
  for (const { kind, pattern } of SEGMENT_SYNTAX) {
    const found = part.match(pattern)
    if (found) return { kind, name: found[1] }
  }
  return { kind: 'static', name: part }
}
const segmentsOf = (pattern) => partsOf(pattern).filter((p) => !GROUP_SEG.test(p)).map(segmentOf)
const consume = (segments, parts, values) => {
  const [segment, ...rest] = segments
  if (!segment) return parts.length === 0 ? values : null
  if (segment.kind === 'static') return parts[0] === segment.name ? consume(rest, parts.slice(1), values) : null
  if (MULTI.has(segment.kind)) {
    if (parts.length === 0) return SKIPPABLE.has(segment.kind) ? consume(rest, parts, values) : null
    return consume(rest, [], { ...values, [segment.name]: parts.join('/') })
  }
  const withValue = parts.length > 0 ? consume(rest, parts.slice(1), { ...values, [segment.name]: parts[0] }) : null
  if (withValue || !SKIPPABLE.has(segment.kind)) return withValue
  return consume(rest, parts, values)
}
const matchRoute = (pattern, path) => consume(segmentsOf(pattern), partsOf(path), {})
const paramsOf = (pattern) => segmentsOf(pattern).filter((s) => s.kind !== 'static').map((s) => ({ name: s.name, required: REQUIRED.has(s.kind) }))
const fillRoute = (pattern, values) => {
  const parts = []
  for (const segment of segmentsOf(pattern)) {
    if (segment.kind === 'static') { parts.push(segment.name); continue }
    const value = String(values[segment.name] ?? '').trim().replace(/^\/+|\/+$/g, '')
    if (value === '' && SKIPPABLE.has(segment.kind)) continue
    if (value === '' || (!MULTI.has(segment.kind) && value.includes('/'))) return null
    parts.push(value)
  }
  return `/${parts.join('/')}`
}
const pathParts = (pattern, path) => {
  const values = matchRoute(pattern, path) ?? {}
  return segmentsOf(pattern).map((segment) => (segment.kind === 'static' ? { param: '', text: segment.name } : { param: segment.name, text: values[segment.name] ?? '' }))
}
const labelOf = (pattern, path) => {
  const values = Object.values(matchRoute(pattern, path) ?? {})
  return values.length === 0 ? path : values.join(' / ')
}
const moreSpecific = (a, b) => {
  const left = segmentsOf(a)
  const right = segmentsOf(b)
  for (let i = 0; i < Math.min(left.length, right.length); i += 1) {
    const diff = SPECIFICITY[left[i].kind] - SPECIFICITY[right[i].kind]
    if (diff !== 0) return diff > 0
  }
  return left.length > right.length
}
const bestOf = (patterns, path) => {
  let best = null
  for (const pattern of patterns) {
    if (matchRoute(pattern, path) !== null && (best === null || moreSpecific(pattern, best))) best = pattern
  }
  return best
}
const assignExamples = (patterns, paths) => {
  const examples = Object.fromEntries(patterns.map((pattern) => [pattern, []]))
  for (const raw of paths) {
    const path = `/${partsOf(raw).join('/')}`
    const pattern = bestOf(patterns, path)
    if (pattern && !examples[pattern].includes(path)) examples[pattern].push(path)
  }
  return examples
}
const pageTitle = (route) => {
  const segments = String(route ?? '').replace(/\.html$/, '').split('/').filter(Boolean)
  const last = segments.at(-1)
  if (!last) return 'Home'
  const words = (segment) => {
    const text = segment.replace(/[-_]+/g, ' ').trim()
    return text.charAt(0).toUpperCase() + text.slice(1)
  }
  if (!/^\[.*\]$/.test(last)) return words(last)
  const parent = segments.at(-2)
  return parent ? `${words(parent)} page` : 'Page'
}

const loadIgnored = () => {
  try {
    const list = JSON.parse(localStorage.getItem(IGNORED_KEY) ?? '[]')
    return new Set(Array.isArray(list) ? list.filter((x) => typeof x === 'string') : [])
  } catch { return new Set() }
}
let ignoredLocal = loadIgnored()
let ignoredHost = new Set()
const ignoredKeys = () => new Set([...ignoredLocal, ...ignoredHost])
const persistIgnored = () => {
  try { localStorage.setItem(IGNORED_KEY, JSON.stringify([...ignoredLocal].slice(-IGNORED_KEPT))) } catch { return }
}

const issueOf = (kind, message, src = null, count = 1) => ({ kind, severity: RULES[kind].severity, message, src, count })
const errorIssues = (items) => (items ?? []).flatMap((item) => {
  const kind = item.kind === 'exception' ? 'exception' : item.kind === 'console' ? 'console' : item.kind === 'resource' ? 'resource' : item.kind === 'request' ? (item.status === undefined ? 'request-failed' : item.status >= 500 ? 'request-server' : 'request-client') : null
  return kind ? [issueOf(kind, item.message, item.src ?? null, item.count ?? 1)] : []
})
const linkIssue = (site) => {
  const name = site.text === '' || site.text == null ? 'Link' : site.text
  const goes = `${name} goes to ${site.path}`
  const status = statuses[site.path]
  if (status !== undefined && status !== null && status >= 400) return issueOf('link-broken', `${goes}: ${status}`, site.src ?? null)
  return status === null ? issueOf('link-unreachable', `${goes}: no answer`, site.src ?? null) : null
}
const mobileIssues = (report) => {
  if (num(report.viewport?.w) > LIMITS.phoneWidth) return []
  const overflow = report.overflow ?? { page: null, elements: [] }
  const wide = overflow.page !== null && overflow.page.scrollWidth - overflow.page.width > (RULES['page-overflow'].threshold ?? 0)
  return [
    ...(wide ? [issueOf('page-overflow', `The page scrolls sideways: ${overflow.page.scrollWidth}px wide on a ${overflow.page.width}px screen`, null)] : []),
    ...(overflow.elements ?? []).filter((e) => e.overflow > (RULES['element-overflow'].threshold ?? 0)).map((e) => issueOf('element-overflow', `<${e.tag}> sticks out ${e.overflow}px past the screen`, e.src ?? null)),
    ...(report.clipped ?? []).filter((c) => c.overflow > (RULES['text-clipped'].threshold ?? 0)).map((c) => issueOf('text-clipped', `<${c.tag}> cuts off its text: "${c.text}"`, c.src ?? null))
  ]
}
const designIssues = (facts) => {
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
const rawIssuesOf = (report) => {
  const found = new Map()
  const all = [...errorIssues(report.errors), ...(report.links ?? []).flatMap((site) => linkIssue(site) ?? []), ...mobileIssues(report), ...designIssues(report.design)]
  for (const issue of all) {
    const key = issueKey(issue)
    const known = found.get(key)
    found.set(key, known ? { ...known, count: Math.max(known.count, issue.count) } : issue)
  }
  return [...found.values()].sort((a, b) => rankOf(b.severity) - rankOf(a.severity))
}
const mergeIssues = (lists) => {
  const found = new Map()
  for (const issue of lists.flat()) {
    const key = issueKey(issue)
    const known = found.get(key)
    found.set(key, known ? { ...known, count: Math.max(known.count, issue.count) } : issue)
  }
  return [...found.values()].sort((a, b) => rankOf(b.severity) - rankOf(a.severity))
}

const sampleSeedOf = (seed) => {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const WORDS = ['hello', 'world', 'quiet', 'river', 'bright', 'paper', 'cedar', 'signal', 'harbor', 'maple', 'orbit', 'lantern']
const URL_SAFE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-'
const HEX = '0123456789abcdef'
const pickOf = (list, rng) => list[Math.floor(rng() * list.length)]
const charsOf = (alphabet, count, rng) => Array.from({ length: count }, () => pickOf([...alphabet], rng)).join('')
const slugOf = (rng) => `${pickOf(WORDS, rng)}-${pickOf(WORDS, rng)}`
const uuidOf = (rng) => `${charsOf(HEX, 8, rng)}-${charsOf(HEX, 4, rng)}-4${charsOf(HEX, 3, rng)}-${pickOf(['8', '9', 'a', 'b'], rng)}${charsOf(HEX, 3, rng)}-${charsOf(HEX, 12, rng)}`
const samplesWith = (seed) => {
  const rng = sampleSeedOf(seed)
  const rng2 = sampleSeedOf(seed + 1)
  return [
    { id: 'uuid', label: 'UUID', value: uuidOf(rng) },
    { id: 'short-id', label: 'Short id', value: charsOf(URL_SAFE, 8, rng) },
    { id: 'slug', label: 'Slug', value: slugOf(rng) },
    { id: 'number', label: 'Number', value: String(1 + Math.floor(rng2() * 100)) },
    { id: 'not-found', label: 'Not found', value: NOT_FOUND_VALUE }
  ]
}

let linked = false
let appUrl = ''
let project = ''
let currentPath = '/'
let routes = []
let manual = {}
let chosen = {}
let nav = { order: [], groups: [] }
let seen = []
let linkedPaths = []
let reports = new Map()
let statuses = {}
let sampleSeed = 1
let lastSig = ''
let lastEmit = 0
let rawSend = null
let activeProbe = null
let tried = new Set()
let probeDoneAt = 0
let projectKey = ''
let probeSink = null

const toEngine = (obj) => {
  const fn = rawSend ?? globalThis.feegaSend
  if (typeof fn === 'function') fn(JSON.stringify(obj))
}
const sayRows = (rows) => { if (typeof globalThis.feegaSay === 'function') globalThis.feegaSay('pagelist', rows) }

const addSeen = (path) => {
  const p = pageOf(path)
  if (!p || isNotFound(p) || seen.includes(p)) return
  seen = [...seen, p]
}
const addLinked = (paths) => {
  const next = [...linkedPaths]
  for (const raw of paths) {
    const p = pageOf(raw)
    if (!p || isNotFound(p) || next.includes(p)) continue
    next.push(p)
  }
  linkedPaths = next.slice(0, LINKED_CAP)
}
const examplesFor = (route, sourced, assigned) => {
  const paths = [...new Set([...(assigned[route] ?? []), ...(sourced ?? []), ...((manual[route] ?? []).map(pageOf))])]
  const here = pageOf(currentPath)
  return paths.map((path) => ({ path, label: labelOf(route, path), current: path === here, kind: 'found', sourced: (sourced ?? []).includes(path) }))
}
const notFoundFor = (route, here) => {
  const values = Object.fromEntries(paramsOf(route).map(({ name }) => [name, NOT_FOUND_VALUE]))
  const path = fillRoute(route, values)
  return path === null ? null : { path, label: 'Not found (404)', current: path === here, kind: 'notfound', sourced: false }
}
const pageRows = () => {
  const here = pageOf(currentPath)
  const declared = new Set(routes.map((r) => r.route))
  const patterns = routes.filter((r) => r.dynamic).map((r) => r.route)
  const concrete = [...seen, ...linkedPaths].filter((p) => !declared.has(p) && !isNotFound(p))
  const assigned = assignExamples(patterns, concrete)
  const visitedOnly = seen
    .filter((route) => !declared.has(route) && !patterns.some((pattern) => matchRoute(pattern, route) !== null))
    .map((route) => ({ route, dynamic: false }))
  return [...routes, ...visitedOnly].map((page) => ({
    route: page.route,
    dynamic: Boolean(page.dynamic),
    sourced: page.sourced ?? [],
    finding: Boolean(page.finding),
    file: page.file ?? '',
    links: page.links ?? [],
    refs: page.refs ?? [],
    current: !page.dynamic && page.route === here,
    examples: page.dynamic ? examplesFor(page.route, page.sourced ?? [], assigned) : [],
    notFound: page.dynamic ? notFoundFor(page.route, here) : null
  }))
}
const rowProblems = (listed) => {
  const ignored = ignoredKeys()
  const out = new Map()
  for (const row of listed) {
    if (isNotFound(row.route)) continue
    if (row.dynamic && row.examples.length === 0) continue
    const list = []
    for (const one of reports.values()) {
      if (one.route !== row.route || isNotFound(one.report.path)) continue
      list.push(rawIssuesOf(one.report))
    }
    const issues = mergeIssues(list).filter((issue) => !ignored.has(issueKey(issue)))
    out.set(row.route, { issues, count: issues.length, worst: issues[0]?.severity ?? null, checked: list.length > 0 })
  }
  return out
}
const orderedBy = (pages, order, keyOf) => {
  if (!order || order.length === 0) return pages
  const index = new Map(order.map((route, i) => [route, i]))
  return [...pages].sort((a, b) => (index.get(keyOf(a)) ?? Number.MAX_SAFE_INTEGER) - (index.get(keyOf(b)) ?? Number.MAX_SAFE_INTEGER))
}
const pageSections = (pages) => {
  const grouped = new Set((nav.groups ?? []).flatMap((g) => g.routes))
  const loose = orderedBy(pages.filter((p) => !grouped.has(p.route)), nav.order ?? [], (p) => p.route)
  const named = (nav.groups ?? [])
    .map((g) => ({ title: g.title, pages: orderedBy(pages.filter((p) => g.routes.includes(p.route)), g.routes, (p) => p.route) }))
    .filter((s) => s.pages.length > 0)
  return [{ title: null, pages: loose }, ...named]
}
const branchOf = () => ({ row: null, branches: new Map() })
const placeRow = (root, row) => {
  let at = root
  for (const part of partsOf(row.route)) {
    if (!at.branches.has(part)) at.branches.set(part, branchOf())
    at = at.branches.get(part)
  }
  at.row = row
}
const routesUnder = (at) => [...(at.row ? [at.row.route] : []), ...[...at.branches.values()].flatMap(routesUnder)]
const nodeOf = (label, path, at, rank) => {
  const only = at.branches.size === 1 ? [...at.branches][0] : null
  if (at.row === null && only !== null && only[1].branches.size > 0) {
    const [part, inner] = only
    return nodeOf(`${label}/${part}`, `${path}/${part}`, inner, rank)
  }
  return { id: path, label, row: at.row, children: childrenOf(path, at, rank) }
}
const childrenOf = (path, at, rank) => [...at.branches]
  .sort(([a, x], [b, y]) => rank(x) - rank(y) || a.localeCompare(b))
  .map(([part, inner]) => nodeOf(part, `${path}/${part}`, inner, rank))
const buildTree = (rows, query, order) => {
  const needle = String(query ?? '').trim().toLowerCase()
  const ranked = new Map((order ?? []).map((route, i) => [route, i]))
  const rank = (inner) => Math.min(Number.POSITIVE_INFINITY, ...routesUnder(inner).map((route) => ranked.get(route) ?? Number.POSITIVE_INFINITY))
  const root = branchOf()
  for (const row of rows.filter((candidate) => candidate.route.toLowerCase().includes(needle))) placeRow(root, row)
  const top = childrenOf('', root, rank)
  return root.row ? [{ id: '/', label: '/', row: root.row, children: [] }, ...top] : top
}
const titleOfRoute = (route) => {
  let best = null
  for (const one of reports.values()) {
    if (one.route !== route) continue
    const first = one.report.design?.titles?.[0]
    if (!first || !first.text) continue
    if (!best || num(one.report.viewport?.w) > num(best.viewport?.w)) best = { viewport: one.report.viewport, text: String(first.text) }
  }
  return best && best.text.length <= 24 ? best.text : ''
}
const flattenNodes = (listed, problems) => {
  const rows = []
  const sections = pageSections(listed)
  const addNode = (node, depth, anc, section) => {
    const row = node.row
    const kind = row === null ? 0 : row.dynamic ? 2 : 1
    const kids = node.children.length > 0
    const prob = row ? problems.get(row.route) : null
    const examples = row ? row.examples : []
    const param = row && row.dynamic ? `${paramsOf(row.route)[0]?.name ?? ''}` : ''
    const title = row ? titleOfRoute(row.route) || pageTitle(row.route) : ''
    const id = node.id
    const childAnc = kids ? (anc ? `${anc}|${id}` : id) : anc
    rows.push({
      id, anc, kind, label: node.label, route: row ? row.route : '', depth,
      finding: row ? row.finding : false,
      problems: prob?.count ?? 0,
      worst: prob?.worst ?? '',
      checked: prob?.checked ?? false,
      hasEx: !row || !row.dynamic || examples.length > 0,
      goPath: row ? (row.dynamic ? '' : row.route) : '',
      param, title, kids, section,
      hay: `${node.label} ${row?.route ?? ''} ${title}`.toLowerCase(),
      pany: (prob?.count ?? 0) > 0
    })
    for (const child of node.children) addNode(child, depth + 1, childAnc, section)
  }
  for (const section of sections) {
    if (section.title !== null) {
      rows.push({ id: `group:${section.title}`, anc: '', kind: 3, label: section.title, route: '', depth: 0, finding: false, problems: 0, worst: '', checked: false, hasEx: true, goPath: '', param: '', title: '', kids: false, section: section.title, hay: section.title.toLowerCase(), pany: false })
    }
    const tree = buildTree(section.pages, '', section.title === null ? (nav.order ?? []) : section.pages.map((p) => p.route))
    for (const node of tree) addNode(node, 0, '', section.title)
  }
  const byId = new Map(rows.map((n) => [n.id, n]))
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    if (!rows[i].pany) continue
    for (const part of rows[i].anc ? rows[i].anc.split('|') : []) {
      const parent = byId.get(part)
      if (parent) parent.pany = true
    }
  }
  for (const node of rows) {
    if (node.kind === 3) node.pany = rows.some((one) => one.section === node.label && one.kind !== 3 && one.pany)
    const descendants = rows.filter((other) => !(other.kind === 3) && other.anc && other.anc.split('|').includes(node.id)).map((other) => other.hay)
    if (descendants.length > 0) node.hay = `${node.hay} ${descendants.join(' ')}`.toLowerCase()
  }
  return rows
}
const routeMappingOf = (reportPath) => {
  const path = pageOf(reportPath)
  if (!path || isNotFound(path)) return ''
  const staticRow = routes.find((r) => !r.dynamic && r.route === path)
  if (staticRow) return staticRow.route
  return bestOf(routes.filter((r) => r.dynamic).map((r) => r.route), path) ?? ''
}
const addReport = (key, route, report) => {
  if (!route || !report || typeof report !== 'object') return
  reports.set(key, { route, report })
  const links = (report.links ?? []).map((link) => link?.path).filter(Boolean)
  if (links.length > 0) addLinked(links)
}
const phoningRoutes = () => {
  const out = new Set()
  for (const one of reports.values()) if (num(one.report.viewport?.w) > 0 && num(one.report.viewport?.w) <= PHONE_WIDTH) out.add(one.route)
  return out
}
const probeTargets = (listed) => listed
  .filter((row) => !isNotFound(row.route) && (!row.dynamic || row.examples.length > 0))
  .map((row) => ({ route: row.route, target: row.dynamic ? row.examples[0]?.path ?? null : row.route }))
  .filter((one) => one.target !== null)
const pageUrl = (path) => {
  try { return new URL(path, appUrl).href } catch { return '' }
}
const finishProbe = (probe) => {
  if (!probe) return
  clearTimeout(probe.timer)
  clearTimeout(probe.retry)
  clearTimeout(probe.linksTimer)
  if (probe.iframe?.parentNode) probe.iframe.remove()
  if (activeProbe === probe) activeProbe = null
  probeDoneAt = Date.now()
}
const askProbe = (probe) => {
  if (!probe || probe.asked) return
  probe.asked = true
  try { probe.iframe?.contentWindow?.postMessage({ type: CHECK, rules: { tolerance: 2, maxElements: LIMITS.elements, linkCap: LIMITS.links } }, '*') } catch { return }
}
const startProbe = (target) => {
  if (!probeSink) {
    probeSink = document.createElement('div')
    probeSink.style.cssText = 'position:fixed;left:-10000px;top:0;width:390px;height:844px;opacity:0;pointer-events:none'
    document.body.append(probeSink)
  }
  const iframe = document.createElement('iframe')
  iframe.className = 'pagelist-probe'
  iframe.dataset.route = target.route
  iframe.dataset.src = target.target
  iframe.title = ''
  iframe.tabIndex = -1
  iframe.setAttribute('aria-hidden', 'true')
  iframe.style.cssText = `width:${PROBE_WIDTH}px;height:${PROBE_HEIGHT}px;border:0;opacity:0;pointer-events:none`
  const probe = { route: target.route, iframe, asked: false, timer: 0, retry: 0, linksTimer: 0, startedAt: Date.now() }
  probe.timer = setTimeout(() => {
    tried.add(probe.route)
    finishProbe(probe)
    emit(true)
  }, PROBE_TIMEOUT_MS)
  iframe.src = pageUrl(target.target)
  probeSink.append(iframe)
  activeProbe = probe
  probe.retry = setTimeout(() => askProbe(probe), 1400)
  iframe.addEventListener('load', () => { setTimeout(() => askProbe(probe), 400) }, { once: true })
}
const clearProbes = () => {
  if (activeProbe) finishProbe(activeProbe)
  if (probeSink) probeSink.textContent = ''
  tried = new Set()
  probeDoneAt = 0
}
const watchProbes = () => {
  if (!linked || !appUrl) return
  if (activeProbe && Date.now() - activeProbe.startedAt > PROBE_TIMEOUT_MS) {
    tried.add(activeProbe.route)
    finishProbe(activeProbe)
    emit(true)
    return
  }
  if (activeProbe || Date.now() - probeDoneAt < PROBE_GAP_MS) return
  const phoned = phoningRoutes()
  const next = probeTargets(pageRows()).find((one) => !tried.has(one.route) && !phoned.has(one.route))
  if (!next) return
  tried.add(next.route)
  startProbe(next)
}
const probeOfSource = (source) => (activeProbe && activeProbe.iframe.contentWindow === source ? activeProbe : null)
const cardFrameOfSource = (source) => [...document.querySelectorAll('.page:not(.play-page) iframe[title="Live page"]')].find((f) => f.contentWindow === source) ?? null
const askLinksFor = (source, report) => {
  if (!report) return []
  const missing = [...new Set((report.links ?? []).map((link) => link.path))].filter((path) => !(path in statuses))
  if (missing.length === 0) return []
  try { source?.postMessage({ type: CHECK_LINKS, paths: missing, concurrency: LIMITS.linkConcurrency }, '*') } catch { return missing }
  return missing
}
const learnLinks = (results) => {
  for (const result of results ?? []) {
    if (typeof result?.path === 'string') statuses[result.path] = result.status ?? null
  }
}
const onMessage = (event) => {
  const data = event.data
  if (!data || typeof data !== 'object') return
  const probe = probeOfSource(event.source)
  if (probe) {
    if (data.type === BRIDGE_READY || data.type === LINKS) { setTimeout(() => askProbe(probe), 200); return }
    if (data.type === CHECKED) {
      addReport(`${probe.route}|probe`, probe.route, data.report)
      const missing = askLinksFor(event.source, data.report)
      clearTimeout(probe.timer)
      if (missing.length === 0) finishProbe(probe)
      else probe.linksTimer = setTimeout(() => { finishProbe(probe); emit(true) }, PROBE_LINKS_MS)
      emit(true)
      return
    }
    if (data.type === LINKS_CHECKED) {
      learnLinks(data.results)
      finishProbe(probe)
      emit(true)
    }
    return
  }
  if (data.type === LINKS_CHECKED) {
    learnLinks(data.results)
    emit(true)
    return
  }
  const card = cardFrameOfSource(event.source)
  if (card && data.type === CHECKED) {
    const frameW = parseFloat(card.style.width || '')
    const viewportW = num(data.report?.viewport?.w)
    if (!(frameW > 0 && Math.abs(frameW - viewportW) <= 1)) return
    const route = routeMappingOf(data.report?.path)
    if (route) addReport(`${route}|card|${viewportW}`, route, data.report)
    askLinksFor(event.source, data.report)
    emit(true)
  }
}

const requestRoutes = () => {
  toEngine({ kind: 'routes' })
  toEngine({ kind: 'nav' })
}
const clearReports = () => {
  reports = new Map()
  statuses = {}
  clearProbes()
}
const parsePrefs = (prefs) => {
  if (!prefs || typeof prefs !== 'object') return
  if (prefs.examples && typeof prefs.examples === 'object') {
    manual = Object.fromEntries(Object.entries(prefs.examples).map(([key, list]) => [key, Array.isArray(list) ? list.map(clean).filter(Boolean) : []]))
  }
  if (prefs.chosenExamples && typeof prefs.chosenExamples === 'object') {
    chosen = Object.fromEntries(Object.entries(prefs.chosenExamples).map(([key, value]) => [key, clean(value)]))
  }
}
const onEngine = (event) => {
  const message = event.detail
  if (!message || typeof message !== 'object') return
  if (message.kind === 'routes') {
    routes = (Array.isArray(message.routes) ? message.routes : [])
      .filter((r) => r && typeof r.route === 'string')
      .map((r) => ({
        route: clean(r.route),
        dynamic: Boolean(r.dynamic),
        sourced: Array.isArray(r.sourced) ? r.sourced.map(clean).filter(Boolean) : [],
        finding: Boolean(r.finding),
        file: clean(r.file),
        links: Array.isArray(r.links) ? r.links.map(clean).filter(Boolean) : [],
        refs: Array.isArray(r.refs) ? r.refs.map((x) => clean(x?.to)).filter(Boolean) : []
      }))
      .filter((r) => r.route)
    addLinked(routes.flatMap((r) => [...r.links, ...r.refs]))
    tried = new Set()
    if (activeProbe) finishProbe(activeProbe)
    emit(true)
  } else if (message.kind === 'app') {
    appUrl = clean(message.url)
    project = clean(message.project)
    const key = `${appUrl}|${project}`
    if (key !== projectKey) {
      projectKey = key
      seen = []
      linkedPaths = []
      clearReports()
    }
    currentPath = pageOf(clean(message.route) || '/')
    addSeen(currentPath)
    emit(true)
    setTimeout(requestRoutes, 60)
  } else if (message.kind === 'prefs') {
    parsePrefs(message.prefs)
    emit(true)
  } else if (message.kind === 'ignored') {
    ignoredHost = new Set((message.entries ?? []).map((e) => clean(e?.id)).filter(Boolean))
    emit(true)
  } else if (message.kind === 'nav-state') {
    const pages = message.nav?.pages
    nav = {
      order: Array.isArray(pages?.order) ? pages.order.map(clean).filter(Boolean) : [],
      groups: Array.isArray(pages?.groups) ? pages.groups.map((g) => ({ title: clean(g?.title), routes: Array.isArray(g?.routes) ? g.routes.map(clean) : [] })) : []
    }
    emit(true)
  } else if (message.kind === 'page-created') {
    sayRows(['newok'])
    setTimeout(requestRoutes, 250)
  } else if (message.kind === 'edited' && message.ok === false) {
    sayRows([`newerr\t${clean(message.reason ?? 'Page not created')}`])
  }
}
const addManual = (pattern, path) => {
  const p = pageOf(path)
  manual = { ...manual, [pattern]: [...new Set([...(manual[pattern] ?? []), p])] }
}
const navigate = (path) => {
  const p = pageOf(path) || '/'
  currentPath = p.startsWith('/') ? p : `/${p}`
  addSeen(currentPath)
  const e = globalThis.feegaEngine
  if (e) {
    e.route = currentPath
    if (!e.url && appUrl) e.url = appUrl
    if (!e.name && project) e.name = project
  }
  dispatchEvent(new Event('feega-engine'))
  if (typeof globalThis.feegaSay === 'function') globalThis.feegaSay('engine', [['app', clean(appUrl), clean(project), clean(currentPath)].join('\t')])
  emit(true)
}
const localOp = (message) => {
  const op = message.op
  if (op === 'go') {
    const path = clean(message.path)
    if (path) navigate(path)
    return
  }
  if (op === 'slug') {
    const pattern = clean(message.pattern)
    if (!pattern) return
    const values = matchRoute(pattern, pageOf(message.path || currentPath)) ?? {}
    const target = fillRoute(pattern, { ...values, [clean(message.param)]: clean(message.value) })
    if (target === null) return
    addManual(pattern, target)
    navigate(target)
    return
  }
  if (op === 'pick') {
    sampleSeed = (Date.now() % 100000) + 1
    emit(true)
    return
  }
  if (op === 'newpage') {
    const route = clean(message.route)
    if (!route) return
    toEngine({ kind: 'new-page', route, item: null })
    return
  }
  if (op === 'ignore' || op === 'restore') {
    const entry = { id: clean(message.entry?.id), text: clean(message.entry?.text) }
    if (!entry.id) return
    if (op === 'ignore') {
      ignoredLocal.add(entry.id)
      persistIgnored()
      toEngine({ kind: 'ignore-problems', op: 'add', entries: [entry] })
    } else {
      ignoredLocal.delete(entry.id)
      persistIgnored()
      toEngine({ kind: 'ignore-problems', op: 'restore', entries: [entry] })
    }
    emit(true)
    return
  }
  if (op === 'open') {
    const src = clean(message.src)
    const found = src.match(/^(.*):(\d+)(?::(\d+))?$/)
    if (!found) return
    toEngine({ kind: 'open', at: { file: found[1], line: Number(found[2]), col: Number(found[3] ?? 1) } })
    return
  }
  if (op === 'refresh') {
    requestRoutes()
    tried = new Set()
    for (const frame of document.querySelectorAll('.page:not(.play-page) iframe[title="Live page"]')) {
      try { frame.contentWindow?.postMessage({ type: CHECK, rules: { tolerance: 2, maxElements: LIMITS.elements, linkCap: LIMITS.links }, fresh: true }, '*') } catch { continue }
    }
    emit(true)
  }
}
let sendInstalled = false
const installSend = () => {
  if (sendInstalled || !globalThis.blood) return
  const cur = globalThis.feegaSend
  if (typeof cur !== 'function') return
  const previous = cur
  let busy = false
  const wrapped = (json) => {
    if (busy) return
    let message
    try { message = JSON.parse(json) } catch { message = null }
    if (message && message.kind === 'blood-pages') { localOp(message); return }
    busy = true
    try { return previous(json) } finally { busy = false }
  }
  wrapped.__bloodPages = true
  rawSend = previous
  globalThis.feegaSend = wrapped
  sendInstalled = true
}
const buildRows = () => {
  const listed = pageRows()
  const problems = rowProblems(listed)
  const nodes = flattenNodes(listed, problems)
  const here = pageOf(currentPath)
  const rows = [['snapshot', flag(linked), clean(currentPath), clean(here), clean(appUrl), clean(project)].join('\t')]
  const barRow = listed.find((r) => r.dynamic && matchRoute(r.route, here) !== null)
  if (barRow) {
    rows.push(['bar', clean(barRow.route), clean(here)].join('\t'))
    for (const part of pathParts(barRow.route, here)) rows.push(['part', clean(part.param), clean(part.text)].join('\t'))
  }
  for (const n of nodes) rows.push(['node', clean(n.id), clean(n.anc), n.kind, clean(n.label), clean(n.route), n.depth, flag(n.finding), n.problems, clean(n.worst), flag(n.checked), flag(n.hasEx), clean(n.goPath), clean(n.param), clean(n.title), flag(n.kids), flag(n.pany), clean(n.hay)].join('\t'))
  for (const row of listed) {
    if (!row.dynamic) continue
    const ex = [...row.examples]
    if (row.notFound) ex.push(row.notFound)
    for (const e of ex) rows.push(['example', clean(row.route), clean(e.path), clean(e.label), clean(e.kind), flag(e.sourced), flag(e.current)].join('\t'))
    rows.push(['example', clean(row.route), NOT_FOUND_PATH, 'Error page', 'error', '0', flag(here === NOT_FOUND_PATH)].join('\t'))
  }
  for (const sample of samplesWith(sampleSeed)) rows.push(['sample', clean(sample.id), clean(sample.label), clean(sample.value)].join('\t'))
  for (const [route, page] of problems) {
    for (const issue of page.issues) rows.push(['issue', clean(route), clean(issueKey(issue)), clean(issue.severity), clean(RULES[issue.kind]?.label ?? issue.kind), clean(issue.message), clean(issue.src ?? '')].join('\t'))
  }
  return rows
}
const emit = (force = false) => {
  const rows = buildRows()
  const sig = rows.join('\n')
  if (!force && sig === lastSig) return
  lastSig = sig
  lastEmit = Date.now()
  sayRows(rows)
}
const syncLinked = () => {
  const now = Boolean(globalThis.feegaEngine?.linked)
  if (now === linked) return
  linked = now
  if (linked) {
    requestRoutes()
    emit(true)
  } else {
    clearReports()
    emit(true)
  }
}

addEventListener('message', onMessage, true)
addEventListener('feega-message', onEngine)
addEventListener('feega-engine', syncLinked)
setInterval(() => {
  installSend()
  if (globalThis.feegaCalm?.moving()) return
  syncLinked()
  watchProbes()
  if (Date.now() - lastEmit > 400) emit(false)
}, 400)
setTimeout(() => {
  installSend()
  syncLinked()
  emit(true)
}, 90)
