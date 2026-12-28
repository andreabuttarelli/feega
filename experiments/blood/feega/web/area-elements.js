export {}

const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const bit = (v) => (v ? '1' : '0')
const num = (n) => (Number.isFinite(Number(n)) ? String(Number(n)) : '0')
const un = (s) => (s === '' || s == null ? '~' : clean(s))
const say = (rows) => { if (rows.length && globalThis.feegaSay) globalThis.feegaSay('elements', rows) }

let rawSend = null
let wrapped = false
const send = (message) => {
  const fn = rawSend ?? globalThis.feegaSend
  if (typeof fn === 'function') fn(JSON.stringify(message))
}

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
const ORIGINS = ['check', 'persona', 'design', 'copy', 'drift']
const SOURCE_LABEL = { check: 'Checks', persona: 'Personas', design: 'Impeccable', copy: 'Copy', drift: 'Design system' }
const DESIGN_EVENTS = { error: 'error', warning: 'warning' }
const FRICTION = { blocker: 'error', friction: 'warning' }
const DEFAULT_BREAKPOINTS = { direction: 'mobile-first', points: [{ name: 'sm', px: 640 }, { name: 'md', px: 768 }, { name: 'lg', px: 1024 }, { name: 'xl', px: 1280 }, { name: '2xl', px: 1536 }] }
const PHONE_WIDTH = 480
const FAILED_STATUS = 400
const SERVER_STATUS = 500
const SOURCE = /^(.+?):(\d+)(?::(\d+))?$/
const REFERENCED = /(?:^|[\s`(\["'])((?:\.{0,2}\/)?[\w@./\-[\]]+\.(?:png|jpe?g|webp|gif|svg|mp4|webm|mov|html?|md|pdf))(?=$|[\s`)\]"',.:;])/g
const VIEWABLE = new Set(['image', 'video', 'html', 'markdown'])
const BOARDABLE = new Set(['image', 'markdown'])
const FILE_KINDS = { png: 'image', jpg: 'image', jpeg: 'image', webp: 'image', gif: 'image', svg: 'image', mp4: 'video', webm: 'video', mov: 'video', html: 'html', htm: 'html', md: 'markdown', pdf: 'pdf' }
const BOARD_DIR = '.feega/boards/'
const BOARD_SEQ = 700000

const state = {
  linked: false,
  route: '',
  breakpoints: DEFAULT_BREAKPOINTS,
  theme: '',
  width: 1440,
  picked: null,
  reports: new Map(),
  statuses: {},
  askedLinks: new Map(),
  ignoredEntries: [],
  drift: null,
  textDrift: null,
  buttons: null,
  designFindings: [],
  reviews: [],
  problems: [],
  ignored: [],
  marks: [],
  tree: [],
  artifacts: new Map(),
  artifactOrder: [],
  pictureData: new Map(),
  askedPictures: new Set(),
  askedRefs: new Set(),
  askedArtifacts: new Set(),
  askedFiles: new Set(),
  refLookup: new Map(),
  itemTexts: [],
  itemPictures: [],
  boards: [],
  boardsLoaded: false,
  boardsSeq: BOARD_SEQ,
  boardsWaiting: new Map(),
  lastEmit: ''
}

const sourceOf = (text) => {
  const found = String(text ?? '').match(SOURCE)
  return found ? { file: found[1], line: Number(found[2]), col: found[3] ? Number(found[3]) : 0 } : null
}
const lineKey = (source) => `${source.file}:${source.line}`
const issueKey = (issue) => `${issue.kind}|${issue.message}|${issue.src}`
const fileKindOf = (path) => FILE_KINDS[String(path ?? '').split('.').pop()?.toLowerCase() ?? ''] ?? 'other'
const nameOf = (path) => String(path ?? '').split('/').at(-1) ?? String(path ?? '')
const kindOfData = (mimeType) => (mimeType === 'image/svg+xml' ? 'svg' : String(mimeType ?? '').split('/')[1] ?? 'png')

function issueOf(kind, message, src, count = 1) {
  return { kind, severity: RULES[kind].severity, message, src, count }
}

function errorIssues(items) {
  return (items ?? []).flatMap((item) => {
    if (item.kind === 'exception') return [issueOf('exception', item.message, item.src ?? null, item.count ?? 1)]
    if (item.kind === 'console') return [issueOf('console', item.message, item.src ?? null, item.count ?? 1)]
    if (item.kind === 'resource') return [issueOf('resource', item.message, item.src ?? null, item.count ?? 1)]
    if (item.kind === 'request') {
      const kind = item.status === undefined ? 'request-failed' : item.status >= SERVER_STATUS ? 'request-server' : 'request-client'
      return [issueOf(kind, item.message, item.src ?? null, item.count ?? 1)]
    }
    return []
  })
}

function linkIssues(sites) {
  return (sites ?? []).flatMap((site) => {
    const name = site.text === '' || site.text == null ? 'Link' : site.text
    const status = state.statuses[site.path]
    const goes = `${name} goes to ${site.path}`
    if (status !== undefined && status !== null && status >= FAILED_STATUS) return [issueOf('link-broken', `${goes}: ${status}`, site.src ?? null)]
    if (status === null) return [issueOf('link-unreachable', `${goes}: no answer`, site.src ?? null)]
    return []
  })
}

function mobileIssues(report) {
  if (Number(report.viewport?.w ?? 0) > PHONE_WIDTH) return []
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
  const limit = (kind) => RULES[kind].threshold ?? 0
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

function mergeIssues(lists) {
  const found = new Map()
  for (const issue of lists.flat()) {
    const key = issueKey(issue)
    const known = found.get(key)
    found.set(key, known ? { ...known, count: Math.max(known.count, issue.count) } : issue)
  }
  return [...found.values()].sort((a, b) => rank(b.severity) - rank(a.severity))
}

function issuesOfReport(report) {
  return mergeIssues([[...errorIssues(report.errors), ...linkIssues(report.links), ...mobileIssues(report), ...designIssues(report.design)]])
}

function checkProblems() {
  const reports = [...state.reports.values()]
  if (reports.length === 0) return []
  return mergeIssues(reports.map((report) => issuesOfReport(report))).map((issue) => {
    const mobile = RULES[issue.kind]?.group === 'mobile'
    const lines = [`Fix a problem on the page ${state.route || '/'}.`, `Problem: ${RULES[issue.kind].label}. ${issue.message}`]
    if (issue.src) lines.push(`Where: ${issue.src}`)
    if (issue.count > 1) lines.push(`Seen ${issue.count} times.`)
    if (mobile) lines.push('Seen on a phone screen.')
    lines.push('Find the cause in the code and fix it.')
    return {
      id: issueKey(issue),
      origin: 'check',
      severity: issue.severity,
      count: issue.count ?? 1,
      from: 'Checks',
      label: RULES[issue.kind].label,
      text: issue.message,
      src: issue.src,
      issue,
      prompt: lines.join('\n')
    }
  })
}

function driftLabel(scope) {
  return scope === 'colour' ? 'Unlinked colour' : 'Hand-set text style'
}

function driftProblems(scope, view) {
  if (!view) return []
  const out = []
  for (const style of view.styles ?? []) {
    for (const one of style.occurrences ?? []) {
      const src = `${one.file}:${one.line}:${one.col}`
      out.push({
        id: `drift|${scope}|${one.file}|${one.line}|${one.col}`,
        origin: 'drift',
        severity: 'warning',
        count: 1,
        from: 'Design system',
        label: driftLabel(scope),
        text: `${one.literal} should be ${one.replacement}`,
        src,
        drift: { scope, token: style.token, at: { file: one.file, line: one.line, col: one.col } },
        prompt: [`Fix a design system problem on the page ${state.route || '/'}.`, `${driftLabel(scope)}: ${one.literal} should be ${one.replacement}`, `Where: ${src}`, 'Use the shared tokens and components from the design system. Find the cause in the code and fix it.'].join('\n')
      })
    }
  }
  return out
}

function driftIgnored(scope, view) {
  if (!view) return []
  return (view.styles ?? []).flatMap((style) =>
    (style.excepted ?? []).map((one) => ({
      id: `drift|${scope}|${one.file}|${one.line}|${one.col}`,
      origin: 'drift',
      severity: 'warning',
      count: 1,
      from: 'Design system',
      label: driftLabel(scope),
      text: `${one.literal} should be ${one.replacement}`,
      src: `${one.file}:${one.line}:${one.col}`,
      drift: { scope, token: style.token, at: { file: one.file, line: one.line, col: one.col } },
      ignored: true,
      prompt: ''
    }))
  )
}

function buttonProblems() {
  return (state.buttons?.detached ?? []).map((one) => ({
    id: `button|${one.file}|${one.line}|${one.col}`,
    origin: 'drift',
    severity: 'warning',
    count: 1,
    from: 'Design system',
    label: 'Detached button',
    text: `<${one.tag}> "${one.label}" does not use the shared Button`,
    src: `${one.file}:${one.line}:${one.col}`,
    button: { file: one.file, line: one.line, col: one.col },
    prompt: [`Fix a design system problem on the page ${state.route || '/'}.`, `Detached button: <${one.tag}> "${one.label}" does not use the shared Button`, `Where: ${one.file}:${one.line}:${one.col}`, 'Use the shared tokens and components from the design system. Find the cause in the code and fix it.'].join('\n')
  }))
}

function designProblems() {
  return state.designFindings.map((finding) => {
    const src = finding.file && finding.line ? `${finding.file}:${finding.line}` : finding.selector ?? null
    const lines = [`Fix a design problem on the page ${state.route || '/'}.`, `Impeccable rule ${finding.rule}: ${finding.name}. ${finding.description}`]
    if (src) lines.push(`Where: ${src}`)
    if (finding.selector) lines.push(`Selector: ${finding.selector}`)
    if (finding.snippet) lines.push(`Found: ${finding.snippet}`)
    lines.push('Follow DESIGN.md. Find the cause in the code and fix it.')
    return {
      id: `design|${finding.rule}|${finding.file}|${finding.line}|${finding.selector}`,
      origin: 'design',
      severity: DESIGN_EVENTS[finding.severity] ?? 'warning',
      count: 1,
      from: 'Impeccable',
      label: finding.name,
      text: finding.description,
      src,
      design: { rule: finding.rule, name: finding.name, description: finding.description, selector: finding.selector, snippet: finding.snippet, file: finding.file, line: finding.line },
      prompt: lines.join('\n')
    }
  })
}

function personaProblems() {
  return state.reviews
    .filter((note) => note.route === (state.route || '/') && note.status !== 'resolved')
    .map((note) => {
      const device = note.device ?? 'desktop'
      return {
        id: note.id,
        origin: 'persona',
        severity: FRICTION[note.severity] ?? 'warning',
        count: 1,
        from: `Persona ${note.persona}`,
        label: 'Review note',
        text: note.text,
        src: note.source ?? null,
        persona: { id: note.id, route: note.route, persona: note.persona, device, severity: note.severity },
        prompt: [
          `Fix a problem on the page ${note.route}${note.source ? `, at ${note.source}` : ''}.`,
          `Problem, from the persona ${note.persona} (${note.severity}): ${note.text}`,
          'Find the cause in the code and fix it.',
          `Then check it again: call feega_review screen with route ${note.route}, persona ${note.persona} and device ${device}. If the problem is gone, call feega_review note with id ${note.id} and status resolved. If it is still there, call it with id ${note.id} and the updated text.`
        ].join('\n')
      }
    })
}

function allProblems() {
  return [
    ...checkProblems(),
    ...driftProblems('colour', state.drift),
    ...driftProblems('text', state.textDrift),
    ...buttonProblems(),
    ...personaProblems(),
    ...designProblems()
  ]
}

function ignoredIds() {
  return new Set(state.ignoredEntries.map((entry) => entry.id))
}

function splitProblems(problems) {
  const ids = ignoredIds()
  const live = problems.filter((one) => !ids.has(one.id))
  const ignored = problems.filter((one) => ids.has(one.id)).map((one) => ({ ...one, ignored: true }))
  return { live, ignored }
}

function placesOf(problem) {
  if (problem.design?.file && problem.design?.line) return [`${problem.design.file}:${problem.design.line}`]
  return problem.src ? [problem.src] : []
}

function problemsAt(source) {
  if (!source || !source.file) return []
  const here = `${source.file}:${source.line}`
  return state.problems.filter((problem) => placesOf(problem).some((place) => {
    const found = sourceOf(place)
    return found !== null && lineKey(found) === here
  }))
}

function flagsOf(problems) {
  const flags = {}
  for (const problem of problems) {
    for (const place of placesOf(problem)) {
      const found = sourceOf(place)
      if (!found) continue
      const key = lineKey(found)
      flags[key] = flags[key] === undefined || rank(problem.severity) > rank(flags[key]) ? problem.severity : flags[key]
    }
  }
  return flags
}

function problemRow(kind, p) {
  return [
    kind,
    un(p.id),
    un(p.origin),
    un(p.severity),
    num(p.count ?? 1),
    un(p.from),
    un(p.label),
    un(p.text),
    un(p.src),
    un(p.copy?.fixed),
    un(p.copy?.at),
    un(p.copy?.was),
    un(p.drift?.scope),
    un(p.drift?.token),
    un(p.drift?.at?.file),
    num(p.drift?.at?.line ?? 0),
    num(p.drift?.at?.col ?? 0),
    un(p.button?.file),
    num(p.button?.line ?? 0),
    num(p.button?.col ?? 0),
    un(p.design?.rule),
    un(p.design?.name),
    un(p.design?.description),
    un(p.design?.selector),
    un(p.design?.snippet),
    un(p.design?.file),
    num(p.design?.line ?? 0),
    un(p.persona?.id),
    un(p.persona?.route),
    un(p.persona?.persona),
    un(p.persona?.device),
    bit(Boolean(p.ignored)),
    un(p.prompt)
  ].join('\t')
}

function reachItems(set) {
  const point = (p) => {
    const op = set.direction === 'desktop-first' ? '≤' : '≥'
    const range = `${op} ${p.px}px`
    return p.name === `${p.px}px` ? range : `${p.name} ${range}`
  }
  return [{ id: 'follow', label: 'Follow the preview' }, { id: 'all', label: 'All sizes' }, ...(set.points ?? []).map((p) => ({ id: p.name, label: point(p) }))]
}

function recompute() {
  const problems = allProblems()
  const split = splitProblems(problems)
  state.problems = split.live
  state.ignored = [...split.ignored, ...driftIgnored('colour', state.drift), ...driftIgnored('text', state.textDrift)]
  buildMarks()
  state.lastEmit = ''
  emit()
}

function emit() {
  const rows = []
  const picked = state.picked?.source ?? null
  rows.push(['pick', un(picked?.file ?? ''), num(picked?.line ?? 0), num(picked?.col ?? 0), num(state.picked?.instances ?? 0), num(state.picked?.classCount ?? 0)].join('\t'))
  const bp = state.breakpoints ?? DEFAULT_BREAKPOINTS
  rows.push(['bp', un(bp.direction), un(state.theme), num(state.width)].join('\t'))
  for (const point of bp.points ?? []) rows.push(['bppoint', un(point.name), num(point.px)].join('\t'))
  rows.push(['problemsreset'].join('\t'))
  rows.push(['ignoredreset'].join('\t'))
  const at = picked ? problemsAt(picked) : []
  for (const one of at) rows.push(problemRow('problem', one))
  const liveIds = new Set(state.problems.map((one) => one.id))
  const ignoredAt = state.ignored.filter((one) => liveIds.has(one.id) === false && (picked ? placesOf(one).some((place) => {
    const found = sourceOf(place)
    return found !== null && lineKey(found) === `${picked.file}:${picked.line}`
  }) : false))
  for (const one of ignoredAt) rows.push(problemRow('ignoredproblem', one))
  rows.push(['markreset'].join('\t'))
  for (const mark of state.marks) rows.push(['mark', un(mark.id), un(mark.severity), bit(mark.hidden), un(mark.float)].join('\t'))
  rows.push(['artifactreset'].join('\t'))
  for (const key of state.artifactOrder) {
    const card = state.artifacts.get(key)
    if (!card) continue
    const items = Array.isArray(card.bytes) ? card.bytes : (card.bytes ? [card.bytes] : [null])
    rows.push(['artifact', un(card.key), un(card.kind), un(card.name), un(card.path ?? ''), un(card.title ?? card.name), un(card.excerpt ?? ''), bit(BOARDABLE.has(card.kind)), bit(Boolean(card.bytes)), num(card.at ?? -1)].join('\t'))
  }
  rows.push(['artboardreset'].join('\t'))
  for (const board of state.boards) rows.push(['artboard', un(board.id), un(board.title)].join('\t'))
  const sig = rows.join('\n')
  if (sig === state.lastEmit) return
  state.lastEmit = sig
  say(rows)
}

const FLOATING = ['absolute', 'fixed', 'sticky']

function buildMarks() {
  const flags = flagsOf(state.problems)
  const out = []
  const walk = (list, prefix) => {
    ;(list ?? []).forEach((node, i) => {
      const id = `${prefix}.${i}`
      const src = node?.source
      const severity = src ? flags[`${src.file}:${src.line}`] ?? '' : ''
      const hidden = node?.display === 'none'
      const float = FLOATING.includes(node?.position) ? node.position : ''
      if (severity || hidden || float) out.push({ id, severity, hidden, float })
      if (Array.isArray(node?.children) && node.children.length) walk(node.children, id)
    })
  }
  walk(Array.isArray(state.tree) ? state.tree : [], 'l')
  state.marks = out
}

function requestBoards() {
  const id = ++state.boardsSeq
  state.boardsWaiting.set(id, true)
  send({ kind: 'boards', id, ask: { op: 'list' } })
}

function boardAsk(ask, then) {
  const id = ++state.boardsSeq
  state.boardsWaiting.set(id, then ?? true)
  send({ kind: 'boards', id, ask })
}

function heardBoards(id, reply) {
  if (!state.boardsWaiting.has(id)) return false
  const then = state.boardsWaiting.get(id)
  state.boardsWaiting.delete(id)
  if (reply?.ok && Array.isArray(reply.boards)) {
    state.boards = reply.boards.map((board) => ({ id: board.id, title: board.title, items: board.items ?? [] }))
    state.boardsLoaded = true
  } else if (reply?.ok && reply.board) {
    const at = state.boards.findIndex((one) => one.id === reply.board.id)
    if (at >= 0) state.boards[at] = reply.board
    else state.boards.push(reply.board)
  }
  if (typeof then === 'function') then(reply)
  emit()
  return true
}

function boardOf(id) {
  return state.boards.find((one) => one.id === id) ?? null
}

function extOfSource(source) {
  const ext = String(source ?? '').split('.').pop()
  return ext && ext !== source ? ext : 'png'
}

function boardItemOf(card) {
  if (!card || !card.bytes) return null
  if (card.kind === 'image') return { kind: 'image', content: `data:${card.bytes.mimeType};base64,${card.bytes.data}`, ext: kindOfData(card.bytes.mimeType), author: 'Agent' }
  if (card.kind === 'markdown') return { kind: 'doc', content: textOf(card.bytes), author: 'Agent' }
  return null
}

function addToBoard(boardId, card) {
  const fresh = boardItemOf(card)
  if (!fresh) return
  if (boardId && boardOf(boardId)) {
    boardAsk({ op: 'add', board: boardId, item: fresh }, () => requestBoards())
    return
  }
  boardAsk({ op: 'create', title: 'Untitled board' }, (reply) => {
    if (!reply?.ok || !reply.board) return
    boardAsk({ op: 'add', board: reply.board.id, item: fresh }, () => requestBoards())
  })
}

function duplicate(boardId, selected) {
  const board = boardOf(boardId)
  if (!board) return
  const sources = board.items.filter((one) => selected.includes(one.id))
  const addNext = (at) => {
    if (at >= sources.length) {
      requestBoards()
      return
    }
    const one = sources[at]
    const id = `${one.kind}-${Math.random().toString(36).slice(2, 8)}`
    const item = { kind: one.kind, content: one.content, id, x: one.x + 32, y: one.y + 32, w: one.w, h: one.h, ext: extOfSource(one.source), author: one.author }
    boardAsk({ op: 'add', board: boardId, item }, () => addNext(at + 1))
  }
  addNext(0)
}

function boardAction(message) {
  const board = boardOf(message.board)
  if (!board) return
  const selected = Array.isArray(message.selected) ? message.selected : []
  if (message.action === 'duplicate') duplicate(board.id, selected)
  if (message.action === 'back') {
    const ids = [...board.items.map((one) => one.id).filter((id) => !selected.includes(id)), ...[...selected].reverse()]
    boardAsk({ op: 'order', board: board.id, ids }, () => requestBoards())
  }
  if (message.action === 'front') {
    const ids = [...board.items.map((one) => one.id).filter((id) => !selected.includes(id)), ...selected]
    boardAsk({ op: 'order', board: board.id, ids }, () => requestBoards())
  }
  if (message.action === 'delete') boardAsk({ op: 'remove', board: board.id, ids: selected }, () => requestBoards())
}

function textOf(bytes) {
  try {
    const bin = atob(bytes.data ?? '')
    const arr = Uint8Array.from(bin, (c) => c.charCodeAt(0))
    return new TextDecoder().decode(arr)
  } catch {
    return ''
  }
}

function titleOf(text, fallback) {
  const heading = String(text ?? '').split('\n').map((line) => line.match(/^#{1,6}\s+(.*)$/)?.[1]).find(Boolean)
  return heading ?? fallback
}

function previewOf(text) {
  const lines = String(text ?? '').split('\n')
  const atHeading = lines.findIndex((line) => /^#{1,6}\s+/.test(line))
  return lines.filter((line, at) => line.trim() && !(at === atHeading && /^#{1,6}\s+/.test(line))).slice(0, 6).join('\n')
}

function excerptOf(text) {
  const lines = String(text ?? '').split('\n')
  const title = lines.findIndex((line) => /^#{1,6}\s+/.test(line))
  return lines.filter((_, at) => at !== title).slice(0, 16).join('\n').trim()
}

function refreshArtifactText(card) {
  if (!card.bytes) return
  if (card.kind !== 'markdown' && card.kind !== 'html') return
  const text = textOf(card.bytes)
  card.title = titleOf(text, card.name)
  card.excerpt = card.kind === 'markdown' ? excerptOf(text) : ''
  card.preview = previewOf(text)
}

function addCard(key, card) {
  const known = state.artifacts.get(key)
  if (known) {
    Object.assign(known, card)
    return known
  }
  const made = { key, path: null, bytes: null, title: '', excerpt: '', preview: '', at: -1, ...card }
  state.artifacts.set(key, made)
  state.artifactOrder = state.artifactOrder.filter((one) => one !== key)
  state.artifactOrder.push(key)
  return made
}

function pathsIn(text) {
  const found = []
  for (const match of String(text ?? '').matchAll(REFERENCED)) {
    const path = match[1]
    if (!found.includes(path)) found.push(path)
  }
  return found
}

function askArtifactsForItem(at, text) {
  const paths = pathsIn(text)
  const missing = paths.filter((path) => !state.askedRefs.has(path))
  if (missing.length) {
    missing.forEach((path) => state.askedRefs.add(path))
    send({ kind: 'file-refs', paths: missing })
  }
}

function resolvePath(path) {
  return state.refLookup?.get(path) ?? null
}

function refreshRefs() {
  for (let at = 0; at < state.itemTexts.length; at += 1) {
    const item = state.itemTexts[at]
    if (item?.kind === 'tool') {
      for (const image of item.tool?.images ?? []) {
        const bytes = state.pictureData.get(image.hash)
        if (bytes) addCard(image.hash, { kind: 'image', name: 'Screenshot', path: null, bytes, at })
      }
      continue
    }
    if (!item || item.kind !== 'agent') continue
    for (const raw of pathsIn(item.text)) {
      const resolved = resolvePath(raw)
      if (typeof resolved !== 'string') continue
      const kind = fileKindOf(resolved)
      if (!VIEWABLE.has(kind)) continue
      const key = resolved
      if (!state.artifacts.has(key)) {
        const card = addCard(key, { kind, name: nameOf(resolved), path: resolved, at })
        if (!state.askedArtifacts.has(resolved)) {
          state.askedArtifacts.add(resolved)
          send({ kind: 'artifact-get', file: resolved })
        }
      } else {
        state.artifacts.get(key).at = at
      }
    }
  }
  for (const card of state.artifacts.values()) if (card.kind === 'image' || card.kind === 'video' || card.kind === 'html' || card.kind === 'markdown') refreshArtifactText(card)
}

function heardPictures(items) {
  const wanted = []
  const collect = (images) => {
    for (const image of images ?? []) {
      if (!image || typeof image.hash !== 'string') continue
      if (!state.pictureData.has(image.hash) && !state.askedPictures.has(image.hash)) wanted.push(image)
    }
  }
  for (const item of items ?? []) {
    if (item?.kind === 'user') collect(item.images)
    if (item?.kind === 'tool') collect(item.tool?.images)
  }
  for (const image of wanted) {
    state.askedPictures.add(image.hash)
    send({ kind: 'ai-image-get', image })
  }
}

function toolPictures(items) {
  const out = []
  ;(items ?? []).forEach((item, at) => {
    if (item?.kind !== 'tool') return
    for (const image of item.tool?.images ?? []) {
      const data = state.pictureData.get(image.hash)
      if (!data) continue
      const key = image.hash
      const card = addCard(key, { kind: 'image', name: 'Screenshot', path: null, at, bytes: data })
      out.push(card.key)
    }
  })
  return out
}

function hearArtifact(message) {
  if (message.kind === 'file-refs') {
    for (const [key, value] of Object.entries(message.resolved ?? {})) state.refLookup.set(key, value)
    refreshRefs()
    state.lastEmit = ''
    emit()
    return true
  }
  if (message.kind === 'artifact-data') {
    const card = state.artifacts.get(message.file)
    if (!card) return true
    card.bytes = message.artifact ?? null
    refreshArtifactText(card)
    state.lastEmit = ''
    emit()
    return true
  }
  if (message.kind === 'ai-image-data') {
    if (message.hash && message.data) {
      state.pictureData.set(message.hash, { mimeType: message.mimeType ?? 'image/png', data: message.data })
      refreshRefs()
      state.lastEmit = ''
      emit()
    }
    return true
  }
  if (message.kind === 'ai-image-missing') return true
  if (message.kind === 'ai-chat' || message.kind === 'ai-event') return true
  return false
}

function onEngineMessage(message) {
  if (!message || typeof message !== 'object') return
  const kind = message.kind
  if (kind === 'app') {
    state.route = String(message.route ?? '')
    if (message.breakpoints && Array.isArray(message.breakpoints.points)) state.breakpoints = message.breakpoints
    state.theme = message.theme ?? ''
    state.width = 1440
    state.lastEmit = ''
    recompute()
    return
  }
  if (kind === 'ignored') {
    state.ignoredEntries = Array.isArray(message.entries) ? message.entries.filter((one) => one && typeof one.id === 'string') : []
    recompute()
    return
  }
  if (kind === 'drift') {
    state.drift = message
    recompute()
    return
  }
  if (kind === 'text-drift') {
    state.textDrift = message
    recompute()
    return
  }
  if (kind === 'buttons') {
    state.buttons = message.report ?? null
    recompute()
    return
  }
  if (kind === 'design-findings') {
    state.designFindings = Array.isArray(message.findings) ? message.findings : []
    recompute()
    return
  }
  if (kind === 'reviews') {
    state.reviews = Array.isArray(message.notes) ? message.notes : []
    recompute()
    return
  }
  if (kind === 'ai-chat') {
    state.itemTexts = Array.isArray(message.items) ? message.items : []
    for (let at = 0; at < state.itemTexts.length; at += 1) {
      if (state.itemTexts[at]?.kind === 'agent') askArtifactsForItem(at, state.itemTexts[at].text ?? '')
    }
    heardPictures(state.itemTexts)
    refreshRefs()
    state.lastEmit = ''
    emit()
    return
  }
  if (kind === 'ai-event') {
    const event = message.event
    if (event?.kind === 'text') {
      const last = state.itemTexts.length - 1
      if (last >= 0 && state.itemTexts[last]?.kind === 'agent') state.itemTexts[last].text += event.text
      else state.itemTexts.push({ kind: 'agent', text: event.text })
      askArtifactsForItem(state.itemTexts.length - 1, state.itemTexts[state.itemTexts.length - 1].text)
      refreshRefs()
      state.lastEmit = ''
      emit()
    }
    if (event?.kind === 'tool') {
      state.itemTexts.push({ kind: 'tool', tool: event.tool })
      heardPictures([{ kind: 'tool', tool: event.tool }])
    }
    return
  }
  if (kind === 'boards-changed') {
    requestBoards()
    return
  }
  if (kind === 'boards-reply') {
    if (heardBoards(message.id, message)) return
  }
  if (hearArtifact(message)) return
}

function liveFrames() {
  return [...document.querySelectorAll('iframe[title="Live page"]')]
}

function askCheck() {
  for (const frame of liveFrames()) {
    try {
      frame.contentWindow?.postMessage({ type: 'feega:check', rules: { tolerance: 2, maxElements: 5, linkCap: 200 } }, '*')
    } catch {}
  }
}

function askedLinks(source, report) {
  const now = Date.now()
  const paths = [...new Set((report.links ?? []).map((link) => link.path))].filter((path) => !(path in state.statuses) && (state.askedLinks.get(path) ?? 0) + 10000 < now)
  if (paths.length === 0) return
  for (const path of paths) state.askedLinks.set(path, now)
  try {
    source?.postMessage({ type: 'feega:check-links', paths, concurrency: 3 }, '*')
  } catch {}
}

function onWindowMessage(event) {
  const data = event.data
  if (!data || typeof data !== 'object') return
  if (data.type === 'feega:ready' || data.type === 'feega:links') {
    if (state.picked) {
      try {
        event.source?.postMessage({ type: 'feega:check', rules: { tolerance: 2, maxElements: 5, linkCap: 200 } }, '*')
      } catch {}
    }
    return
  }
  if (data.type === 'feega:checked') {
    const report = data.report
    if (!report || typeof report !== 'object' || !report.viewport) return
    const key = `${report.path}::${Math.round(report.viewport.w)}`
    state.reports.set(key, report)
    askedLinks(event.source, report)
    recompute()
    return
  }
  if (data.type === 'feega:links-checked') {
    for (const result of data.results ?? []) {
      if (typeof result?.path === 'string') state.statuses[result.path] = result.status ?? null
    }
    recompute()
    return
  }
  if (data.type === 'feega:tree:result') {
    if (!Array.isArray(data.tree)) return
    state.tree = data.tree
    buildMarks()
    state.lastEmit = ''
    emit()
  }
}

function installSend() {
  if (wrapped || !globalThis.feegaSend) return
  const previous = globalThis.feegaSend
  rawSend = previous
  wrapped = true
  globalThis.feegaSend = (json) => {
    let message
    try {
      message = JSON.parse(json)
    } catch {
      return previous(json)
    }
    if (message && message.kind === 'elements-ui') {
      if (message.op === 'artifact-board') {
        const card = state.artifacts.get(message.key)
        addToBoard(message.board || null, card)
        return
      }
      if (message.op === 'artifact-reveal' && message.path) {
        previous(JSON.stringify({ kind: 'show-file', file: message.path, how: message.how || 'reveal' }))
        return
      }
      if (message.op === 'board-action') {
        boardAction(message)
        return
      }
      return previous(json)
    }
    return previous(json)
  }
}

addEventListener('message', onWindowMessage)
addEventListener('feega-picked', (event) => {
  const raw = event.detail ?? null
  state.picked = raw
  state.lastEmit = ''
  askCheck()
  const last = state.reports.values().next().value
  if (last) askedLinks(liveFrames()[0]?.contentWindow, last)
  recompute()
})

addEventListener('feega-message', (event) => onEngineMessage(event.detail))

addEventListener('feega-engine', () => {
  installSend()
  const up = Boolean(globalThis.feegaEngine?.linked)
  if (up === state.linked) return
  state.linked = up
  if (!up) {
    state.reports.clear()
    state.statuses = {}
    state.picked = null
    state.problems = []
    state.ignored = []
    state.marks = []
    state.tree = []
    state.boards = []
    state.boardsLoaded = false
    state.artifacts.clear()
    state.artifactOrder = []
    state.lastEmit = ''
    emit()
    return
  }
  requestBoards()
  recompute()
})

setInterval(() => {
  installSend()
  if (globalThis.feegaCalm?.moving()) return
  emit()
}, 500)
setTimeout(() => {
  installSend()
  emit()
}, 60)
