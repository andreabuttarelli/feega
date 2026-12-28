const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const say = (rows) => { globalThis.feegaSay?.('git', rows) }
const send = (message) => { globalThis.feegaSend?.(JSON.stringify(message)) }
const now = () => Date.now()
const flag = (b) => (b ? '1' : '0')
const MINUTE_MS = 60000
const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS
const JUST_NOW_MS = MINUTE_MS
const CLOUD_ANSWER_LIMIT_MS = 180000
const CLOUD_POLL_MS = 30000
const CLOUD_WEB = 'https://oh.feega.app'
const CLOUD_CONNECT_PATH = '/api/cloud/github'
const CLOUD_INSTALL_FALLBACK = 'https://github.com/settings/installations'
const CLOUD_UNREACHED = 'Could not reach Feega. Try again.'
const CLOUD_PROJECT_PATH_PARTS = '/app/sandbox/'
const GIT_COMPARE_SLOT = 261
const GIT_BASE_SLOT = 262
const GIT_TREE_SLOT = 263
const GIT_MENU_SLOT = 265
const GIT_CONFIRM_SLOT = 266
const PREVIEW_WATCH_MS = 1600
const PREVIEW_RETRY_GAP_MS = 60
const PREVIEW_LOAD_TRIES = 8
const PREVIEW_LOAD_RETRY_MS = 300
const STEP_VERB = { read: 'Read', edit: 'Edited', run: 'Ran', server: 'Restarted', screenshot: 'Screenshot' }
const SHOWN_STEPS = 30

function agoOf(time, at) {
  const age = at - time
  if (time === 0) return ''
  if (age < JUST_NOW_MS) return 'just now'
  if (age < HOUR_MS) return `${Math.floor(age / MINUTE_MS)} min ago`
  if (age < DAY_MS) return `${Math.floor(age / HOUR_MS)} h ago`
  return `${Math.floor(age / DAY_MS)} d ago`
}

const canvas = document.createElement('canvas')
const measure = canvas.getContext('2d')

function textWidth(text, font) {
  measure.font = font
  return measure.measureText(text).width
}

let projectName = ''
let branchName = ''
let lastChipKey = ''
let agents = []
let selectedAgent = null
let appRoute = '/'
let changesCount = 0

function emitChip() {
  if (!branchName) {
    if (lastChipKey !== '0') {
      lastChipKey = '0'
      say(['chip\t0\t0\t0\t0'])
    }
    return
  }
  const nameW = projectName ? textWidth(projectName, '500 13px "Feega Layout", system-ui, sans-serif') : 0
  const x = 52 + 22 + (projectName ? nameW + 14 : 0)
  const branchW = textWidth(branchName, '400 12px "Feega Layout", system-ui, sans-serif')
  const w = 8 + 12 + 5 + branchW + 10
  const key = `${x.toFixed(2)}|${w.toFixed(2)}|${branchName}`
  if (key === lastChipKey) return
  lastChipKey = key
  say([`chip\t${x.toFixed(2)}\t14\t${w.toFixed(2)}\t24`])
}

function emitAgent() {
  const chosen = selectedAgent !== null ? agents.find((a) => a && a.id === selectedAgent) : agents.find((a) => a && a.installed)
  if (!chosen) {
    say(['agent\t\t'])
    return
  }
  say([`agent\t${clean(chosen.id)}\t${clean(chosen.label ?? chosen.id)}`])
}

function treesRows(message) {
  const view = message?.view ?? {}
  const rows = [`trees\t${clean(view.state ?? 'off')}\t${clean(view.base ?? '')}\t${view.gh ? 1 : 0}\t${view.peek ? 1 : 0}`]
  const trees = Array.isArray(view.trees) ? view.trees : []
  trees.forEach((tree, at) => {
    const path = tree?.path == null ? '' : clean(tree.path)
    const pr = tree?.pr && typeof tree.pr === 'object' ? Number(tree.pr.number) || 0 : 0
    const chats = Array.isArray(tree?.chats) ? tree.chats : []
    rows.push(['tree', path, clean(tree?.branch), tree?.current ? 1 : 0, tree?.primary ? 1 : 0, tree?.running ? 1 : 0, pr, clean(tree?.pr?.url ?? ''), clean(tree?.run ?? ''), chats.length].join('\t'))
    chats.forEach((chat) => {
      rows.push(['chat', at, clean(chat?.id), clean(chat?.title), chat?.state === 'running' ? 1 : 0, clean(agoOf(Number(chat?.at) || 0, now()))].join('\t'))
    })
  })
  const closed = Array.isArray(view.closed) ? view.closed : []
  closed.forEach((row) => {
    rows.push(['closed', clean(row?.name), clean(row?.reason)].join('\t'))
  })
  return rows
}

function branchRows(message) {
  const view = message?.view ?? {}
  const has = typeof view.branch === 'string'
  const text = has ? clean(view.branch) : clean(view.detached ?? '')
  const rows = [`bview\t${clean(view.state ?? 'off')}\t${has ? 1 : 0}\t${text}\t${Number(view.dirty) || 0}\t${view.canOpenWorktree ? 1 : 0}`]
  for (const row of Array.isArray(view.branches) ? view.branches : []) {
    rows.push(['branch', clean(row?.name), row?.current ? 1 : 0, Math.round(Number(row?.at) || 0)].join('\t'))
  }
  for (const row of Array.isArray(view.worktrees) ? view.worktrees : []) {
    rows.push(['worktree', clean(row?.path), row?.branch == null ? '' : clean(row.branch), row?.current ? 1 : 0].join('\t'))
  }
  for (const row of Array.isArray(view.commits) ? view.commits : []) {
    const meta = `${clean(row?.author)} · ${agoOf((Number(row?.at) || 0) * 1000, now())}`
    rows.push(['commit', clean(row?.sha), clean(row?.short), clean(row?.subject), clean(meta)].join('\t'))
  }
  return rows
}

function gitRows(message) {
  const view = message?.view ?? {}
  const hasBranch = typeof view.branch === 'string'
  const rows = [
    `gview\t${clean(view.state ?? 'off')}`,
    ['gbranch', hasBranch ? clean(view.branch) : '', view.upstream == null ? '' : clean(view.upstream), view.remote == null ? '' : clean(view.remote), Number(view.ahead) || 0, Number(view.behind) || 0, view.open ? 1 : 0, clean(view.host ?? ''), view.cloud == null ? '' : clean(view.cloud)].join('\t'),
    `gmessage\t${clean(view.message ?? '')}`,
    `gchanges\t${changesCount}`,
  ]
  for (const file of Array.isArray(view.feega) ? view.feega : []) rows.push(['gfega', clean(file)].join('\t'))
  for (const file of Array.isArray(view.others) ? view.others : []) rows.push(['gother', clean(file)].join('\t'))
  return rows
}

function prRows(message) {
  const view = message?.view ?? {}
  const rows = [['gpr', clean(view.state ?? 'none'), Number(view.number) || 0, clean(view.url ?? ''), clean(view.base ?? '')].join('\t')]
  for (const file of Array.isArray(view.files) ? view.files : []) rows.push(['gprfile', clean(file)].join('\t'))
  return rows
}

function previewRows(message) {
  const list = Array.isArray(message?.previews) ? message.previews : []
  const rows = [`tpreviews\t${list.length}`]
  for (const item of list) {
    rows.push(['tpreview', clean(item?.path), clean(item?.state), clean(item?.url ?? ''), item?.port == null ? '' : Number(item.port), clean(item?.reason ?? '')].join('\t'))
  }
  return rows
}

function reviewRows(message) {
  const r = message?.review ?? {}
  const rows = [['treview', clean(r.base), clean(r.path), clean(r.branch ?? ''), Number(r.ahead) || 0, Number(r.behind) || 0, r.clean ? 1 : 0, r.canFastForward ? 1 : 0].join('\t')]
  for (const f of Array.isArray(r.files) ? r.files : []) {
    rows.push(['trfile', clean(f?.path), f?.added == null ? '' : Number(f.added), f?.removed == null ? '' : Number(f.removed)].join('\t'))
  }
  return rows
}

function scopedRows(message) {
  const rows = [`tscoped\t${clean(message?.file ?? '')}`]
  const scopes = message?.scopes && typeof message.scopes === 'object' ? message.scopes : {}
  for (const [path, list] of Object.entries(scopes)) {
    rows.push(['tscope', clean(path), (Array.isArray(list) ? list : []).map(clean).join('|')].join('\t'))
  }
  return rows
}

function editRows(message) {
  const v = message?.view ?? {}
  const rows = [['eview', clean(v.choice ?? 'current-branch'), clean(v.where ?? ''), clean(v.warning ?? ''), clean(v.error ?? ''), clean(v.busy?.kind ?? ''), clean(v.busy?.label ?? '')].join('\t')]
  if (v.tree) rows.push(['etree', clean(v.tree.branch), clean(v.tree.base), clean(v.tree.pr ?? '')].join('\t'))
  for (const o of Array.isArray(v.options) ? v.options : []) {
    rows.push(['eoption', clean(o?.destination), clean(o?.label), clean(o?.description), clean(o?.reason ?? '')].join('\t'))
  }
  return rows
}

function sessionRows(message) {
  const v = message?.view ?? {}
  const dirty = Array.isArray(v.dirty) ? v.dirty : []
  const rows = [['esession', clean(v.state ?? 'off'), clean(v.label ?? ''), v.branch == null ? '' : clean(v.branch), Number(v.changes) || 0, Number(v.files) || 0, dirty.length, flag(v.canApply), flag(v.canDiscard)].join('\t')]
  if (dirty.length) rows.push(['esessiondirty', dirty.map(clean).join(', ')].join('\t'))
  return rows
}

function cardRows(message) {
  const token = clean(message?.token ?? '')
  const card = message?.card ?? null
  if (!card) return [`refcard\t${token}\t0\t\t\t\t\t\t\t0`]
  const files = Array.isArray(card.files) ? card.files : []
  const rows = [['refcard', token, 1, clean(card.type), clean(card.title), clean(card.state ?? ''), clean(card.author ?? ''), clean(card.url ?? ''), clean(card.fork ?? ''), files.length].join('\t')]
  for (const file of files) rows.push(['reffile', clean(file)].join('\t'))
  return rows
}

const cloud = { work: null, pending: null, said: null, timer: 0, project: '' }
const steps = new Map()

function cloudSavedOf(act, done) {
  if (!done) return { ok: false, text: CLOUD_UNREACHED }
  if (!done.branch && !done.url) return { ok: Boolean(done.ok), text: done.message ?? CLOUD_UNREACHED }
  if (act === 'save') return { ok: true, text: `Saved to GitHub on ${done.branch}.` }
  if (act === 'pull') {
    return done.pullUrl ? { ok: true, text: `Pull request opened on ${done.branch}.`, url: done.pullUrl } : { ok: true, text: `Saved on ${done.branch}. ${done.pullError ?? ''}`.trim() }
  }
  if (act === 'copy') return { ok: true, text: 'Your copy is ready.', url: done.url }
  return null
}

function emitCloud() {
  const work = cloud.work
  const bar = work?.bar ?? null
  const said = cloud.said
  const rows = [
    'cloud',
    ['cloudsave', work ? 1 : 0, clean(cloud.pending ?? ''), said ? 1 : 0, flag(said?.ok), clean(said?.text ?? ''), clean(said?.url ?? '')].join('\t'),
    ['cloudproj', clean(work?.project ?? '')].join('\t'),
  ]
  if (!bar) rows.push('cloudbar\tnone\t\t\t\t\t\t\t\t')
  else if (bar.kind === 'saved') rows.push(['cloudbar', 'saved', clean(bar.text), clean(bar.href ?? ''), '', '', '', '', clean(work?.saved?.allowUrl ?? '')].join('\t'))
  else rows.push(['cloudbar', 'bar', clean(bar.text), '', clean(bar.button?.label ?? ''), clean(bar.button?.action ?? ''), clean(bar.extra?.label ?? ''), clean(bar.extra?.action ?? ''), clean(work?.saved?.allowUrl ?? '')].join('\t'))
  say(rows)
}

function settleCloud(act, work) {
  clearTimeout(cloud.timer)
  cloud.timer = 0
  cloud.pending = null
  cloud.said = cloudSavedOf(act, work?.done ?? null)
}

function askCloud(act) {
  if (act !== 'status') {
    cloud.pending = act
    cloud.said = null
    clearTimeout(cloud.timer)
    cloud.timer = setTimeout(() => settleCloud(act, null), CLOUD_ANSWER_LIMIT_MS)
  }
  send({ kind: 'cloud-work', act })
  emitCloud()
}

function openExternal(url) {
  if (url) send({ kind: 'external', url })
}

function cloudBarAct(action) {
  const work = cloud.work
  if (action === 'connect') {
    openExternal(`${CLOUD_WEB}${CLOUD_CONNECT_PATH}?next=${encodeURIComponent(`${CLOUD_PROJECT_PATH_PARTS}${work?.project ?? ''}`)}`)
  } else if (action === 'allow') {
    openExternal(work?.saved?.allowUrl ?? CLOUD_INSTALL_FALLBACK)
    askCloud('asked')
  } else if (action === 'retry') {
    askCloud('retry')
  } else if (action === 'meant') {
    askCloud('meant')
  } else if (action === 'download') {
    askCloud('copy')
  }
}

function stepsRows() {
  const list = [...steps.values()]
  const busy = list.some((step) => step.status === 'running')
  const rows = [`csteps\t${list.length}\t${flag(busy)}`]
  for (const step of list.slice(-SHOWN_STEPS).reverse()) {
    const at = new Date(Number(step.at) || 0).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
    rows.push(['cstep', clean(step.id), clean(step.kind), clean(step.label), at, clean(step.status), flag(step.kind === 'edit' && step.status === 'done'), clean(STEP_VERB[step.kind] ?? step.kind)].join('\t'))
  }
  return rows
}

const previews = new Map()
const previewRetried = new Set()
let previewWatch = 0
let compareVisible = false
let gitFilesKey = ''
let compareModel = { paths: [], route: '/', baseBranch: '', treeBranch: '', basePrimary: false, treePrimary: false }
let treesView = { trees: [], peek: false, base: '', state: 'off' }
let pendingPeek = null
let pendingRefRev = ''
let frames = null
let lastSurfaces = []
let engineForward = null

function ensureFrames() {
  if (frames) return frames
  const wrap = document.createElement('div')
  wrap.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:5'
  const make = () => {
    const f = document.createElement('iframe')
    f.title = 'Worktree preview'
    f.tabIndex = -1
    f.style.cssText = 'position:fixed;display:none;border:0;background:#fff;pointer-events:none'
    wrap.append(f)
    return f
  }
  frames = { wrap, base: make(), tree: make() }
  document.body.append(wrap)
  return frames
}

function previewUrl(path) {
  const found = previews.get(path)
  if (!found || found.state !== 'ready' || !found.url) return null
  const raw = String(found.url)
  const route = compareModel.route || '/'
  try {
    const base = raw.endsWith('/') ? raw : `${raw}/`
    const cleanRoute = route.startsWith('/') ? route : `/${route}`
    return new URL(cleanRoute, base).href
  } catch {
    return raw
  }
}

function loadFrame(frame, url) {
  frame.dataset.url = url
  clearTimeout(frame.__retry)
  let left = PREVIEW_LOAD_TRIES
  const load = () => {
    if (frame.dataset.url !== url) return
    fetch(url, { mode: 'no-cors', cache: 'no-store' }).then(() => {
      if (frame.dataset.url !== url) return
      if (frame.getAttribute('src') !== url) frame.src = url
    }).catch(() => {
      if (left-- <= 0 || frame.dataset.url !== url) return
      frame.__retry = setTimeout(load, PREVIEW_LOAD_RETRY_MS)
    })
  }
  load()
}

function placeFrame(frame, surf, path, menu, confirm) {
  if (confirm) {
    frame.style.display = 'none'
    return
  }
  const url = surf && path ? previewUrl(path) : null
  if (!surf || !url) {
    frame.style.display = 'none'
    frame.dataset.url = ''
    frame.style.clipPath = ''
    clearTimeout(frame.__retry)
    return
  }
  const [x, y, w, h] = surf.rect
  frame.style.display = 'block'
  frame.style.left = `${x}px`
  frame.style.top = `${y}px`
  frame.style.width = `${w}px`
  frame.style.height = `${h}px`
  if (frame.dataset.url !== url) loadFrame(frame, url)
  clipPreview(frame, surf, menu)
}

function clipPreview(frame, surf, hole) {
  if (!surf || !hole) {
    frame.style.clipPath = ''
    return
  }
  const [x, y, w, h] = surf.rect
  const [hx, hy, hw, hh] = hole.rect
  const x0 = Math.max(x, hx), y0 = Math.max(y, hy), x1 = Math.min(x + w, hx + hw), y1 = Math.min(y + h, hy + hh)
  if (x1 <= x0 || y1 <= y0) {
    frame.style.clipPath = ''
    return
  }
  const a = x0 - x, b = y0 - y, c = x1 - x, d = y1 - y
  frame.style.clipPath = `polygon(evenodd, 0 0, ${w}px 0, ${w}px ${h}px, 0 ${h}px, ${a}px ${b}px, ${a}px ${d}px, ${c}px ${d}px, ${c}px ${b}px)`
}

function placeCompareFrames(list) {
  lastSurfaces = list
  const f = ensureFrames()
  const panel = list.find((s) => s.slotId === GIT_COMPARE_SLOT && s.visible)
  const base = list.find((s) => s.slotId === GIT_BASE_SLOT && s.visible)
  const tree = list.find((s) => s.slotId === GIT_TREE_SLOT && s.visible)
  const menu = list.find((s) => s.slotId === GIT_MENU_SLOT && s.visible)
  const confirm = list.find((s) => s.slotId === GIT_CONFIRM_SLOT && s.visible)
  compareVisible = Boolean(panel || base || tree)
  placeFrame(f.base, base, compareModel.paths[0], menu, confirm)
  placeFrame(f.tree, tree, compareModel.paths[1], menu, confirm)
}

function treePathKnown(path) {
  const rows = Array.isArray(treesView.trees) ? treesView.trees : []
  return rows.some((row) => row && row.path != null && clean(row.path) === path)
}

function watchPreviews(paths) {
  clearTimeout(previewWatch)
  previewWatch = 0
  const pending = paths.filter((path) => path && treePathKnown(path) && !previews.has(path))
  if (!pending.length) return
  previewWatch = setTimeout(() => {
    previewWatch = 0
    if (!compareVisible) return
    const retry = pending.filter((path) => !previews.has(path) && !previewRetried.has(path))
    if (!retry.length) return
    for (const path of retry) previewRetried.add(path)
    send({ kind: 'tree-unpeek', paths: retry })
    setTimeout(() => {
      if (!compareVisible) return
      send({ kind: 'tree-warm', paths: retry })
      watchPreviews(paths)
    }, PREVIEW_RETRY_GAP_MS)
  }, PREVIEW_WATCH_MS)
}

function observeOutgoing(json) {
  let message
  try { message = JSON.parse(json) } catch { return false }
  if (!message || typeof message !== 'object') return false
  if (message.kind === 'gitgaps-cloud-bar') {
    cloudBarAct(message.action)
    return true
  }
  if (message.kind === 'gitgaps-cloud') {
    askCloud(message.act)
    return true
  }
  if (message.kind === 'tree-compare') {
    compareModel = {
      paths: Array.isArray(message.paths) ? message.paths.map(String) : [],
      route: typeof message.route === 'string' ? message.route : compareModel.route,
      baseBranch: typeof message.base_branch === 'string' ? message.base_branch : (typeof message.base === 'string' ? message.base : compareModel.baseBranch),
      treeBranch: typeof message.tree_branch === 'string' ? message.tree_branch : compareModel.treeBranch,
      basePrimary: Boolean(message.base_primary),
      treePrimary: Boolean(message.tree_primary),
    }
    placeCompareFrames(lastSurfaces)
    watchPreviews(compareModel.paths)
  }
  if (message.kind === 'tree-peek') pendingPeek = { branch: clean(message.branch), side: clean(message.side ?? '') }
  return false
}

function treeRowByPath(path) {
  const rows = Array.isArray(treesView.trees) ? treesView.trees : []
  return rows.find((row) => row && clean(row.path) === path) ?? null
}

function treeCurrent() {
  const rows = Array.isArray(treesView.trees) ? treesView.trees : []
  return rows.find((row) => row && row.current) ?? rows.find((row) => row && row.primary) ?? null
}

function sendCompare() {
  const basePath = compareModel.paths[0] ?? ''
  const treePath = compareModel.paths[1] ?? ''
  if (!basePath || !treePath) return
  const basePrimary = compareModel.basePrimary
  const treePrimary = compareModel.treePrimary
  const reviewBase = treePrimary && !basePrimary ? compareModel.treeBranch : compareModel.baseBranch
  const reviewPath = treePrimary && !basePrimary ? basePath : treePath
  send({
    kind: 'tree-compare',
    paths: [basePath, treePath],
    route: compareModel.route || '/',
    base: reviewBase,
    path: reviewPath,
    base_branch: compareModel.baseBranch,
    tree_branch: compareModel.treeBranch,
    base_primary: basePrimary,
    tree_primary: treePrimary,
  })
}

function afterPeek(peeked) {
  if (!pendingPeek) return
  const { branch, side } = pendingPeek
  pendingPeek = null
  if (!peeked || clean(peeked.branch) !== branch) return
  const path = clean(peeked.path ?? '')
  if (!path) return
  if (side === 'base' || side === 'tree') {
    const at = side === 'base' ? 0 : 1
    compareModel.paths[at] = path
    if (side === 'base') {
      compareModel.baseBranch = branch
      compareModel.basePrimary = false
    } else {
      compareModel.treeBranch = branch
      compareModel.treePrimary = false
    }
    sendCompare()
    return
  }
  if (side === 'ref') {
    const here = treeCurrent()
    if (!here || !here.path) return
    compareModel = {
      paths: [clean(here.path), path],
      route: compareModel.route || '/',
      baseBranch: clean(here.branch),
      treeBranch: branch,
      basePrimary: Boolean(here.primary),
      treePrimary: false,
    }
    sendCompare()
  }
}

function afterRefSee(see) {
  const rev = clean(see?.rev ?? '')
  const path = clean(see?.path ?? '')
  if (clean(see?.reason ?? '').length > 0) return
  if (path) {
    const here = treeCurrent()
    const row = treeRowByPath(path)
    if (!here || !here.path || !row) return
    compareModel = {
      paths: [clean(here.path), path],
      route: compareModel.route || '/',
      baseBranch: clean(here.branch),
      treeBranch: clean(row.branch),
      basePrimary: Boolean(here.primary),
      treePrimary: Boolean(row.primary),
    }
    sendCompare()
    return
  }
  if (rev) {
    pendingRefRev = rev
    send({ kind: 'tree-peek', branch: rev, side: 'ref' })
  }
}

let sendWrapped = false
function installSend() {
  if (sendWrapped || typeof globalThis.feegaSend !== 'function') return
  sendWrapped = true
  const previous = globalThis.feegaSend
  engineForward = previous
  const wrapped = (json) => {
    let message = null
    try { message = JSON.parse(json) } catch {}
    if (observeOutgoing(json)) return
    previous(json)
    if (message && message.kind === 'tree-compare' && typeof message.base === 'string' && message.base && typeof message.path === 'string' && message.path) {
      previous(JSON.stringify({ kind: 'tree-review', base: message.base, path: message.path }))
    }
    if (message && message.kind === 'git-refresh') {
      previous(JSON.stringify({ kind: 'git-branches' }))
      previous(JSON.stringify({ kind: 'git-pr' }))
    }
  }
  globalThis.feegaSend = wrapped
}

const priorPlace = globalThis.placeSurfaces
globalThis.placeSurfaces = (list) => {
  priorPlace?.(list)
  try { placeCompareFrames(Array.isArray(list) ? list : []) } catch {}
}

function refresh() {
  if (!globalThis.feegaEngine?.linked) return
  send({ kind: 'trees' })
  send({ kind: 'git-branches' })
  send({ kind: 'git-refresh' })
  send({ kind: 'git-pr' })
  send({ kind: 'cloud-work', act: 'status' })
}

let booted = false

addEventListener('feega-engine', () => {
  installSend()
  const linked = !!globalThis.feegaEngine?.linked
  if (linked && !booted) {
    booted = true
    send({ kind: 'trees' })
    send({ kind: 'git-branches' })
    send({ kind: 'git-refresh' })
    send({ kind: 'git-pr' })
    send({ kind: 'ai-list' })
    send({ kind: 'cloud-work', act: 'status' })
    emitChip()
  }
  if (!linked && booted) {
    booted = false
    projectName = ''
    branchName = ''
    lastChipKey = ''
    agents = []
    selectedAgent = null
    appRoute = '/'
    changesCount = 0
    gitFilesKey = ''
    previews.clear()
    previewRetried.clear()
    clearTimeout(previewWatch)
    previewWatch = 0
    compareVisible = false
    compareModel = { paths: [], route: '/' }
    cloud.work = null
    cloud.pending = null
    cloud.said = null
    cloud.project = ''
    clearTimeout(cloud.timer)
    cloud.timer = 0
    steps.clear()
    compareModel = { paths: [], route: '/', baseBranch: '', treeBranch: '', basePrimary: false, treePrimary: false }
    treesView = { trees: [], peek: false, base: '', state: 'off' }
    pendingPeek = null
    pendingRefRev = ''
    placeCompareFrames([])
    say(['reset'])
    emitCloud()
    say(stepsRows())
  }
})

addEventListener('feega-message', (event) => {
  const message = event.detail
  if (!message || typeof message !== 'object') return
  switch (message.kind) {
    case 'app':
      projectName = clean(message.project)
      appRoute = clean(message.route) || '/'
      emitChip()
      send({ kind: 'trees' })
      send({ kind: 'git-branches' })
      send({ kind: 'git-refresh' })
      send({ kind: 'git-pr' })
      break
    case 'git': {
      const view = message.view ?? {}
      const files = [...(Array.isArray(view.feega) ? view.feega : []), ...(Array.isArray(view.others) ? view.others : [])].map(clean)
      const key = `${clean(view.state ?? '')}|${clean(view.branch ?? '')}|${files.join('\n')}`
      say(gitRows(message))
      if (key !== gitFilesKey) {
        gitFilesKey = key
        send({ kind: 'git-branches' })
      }
      break
    }
    case 'history': {
      const next = Array.isArray(message.changes) ? message.changes.length : 0
      const changed = next !== changesCount
      changesCount = next
      say([`gchanges\t${changesCount}`])
      if (changed) send({ kind: 'git-branches' })
      break
    }
    case 'git-result':
      say([['gitresult', clean(message.action ?? ''), flag(message.ok), clean(message.text ?? ''), clean(message.fix ?? '')].join('\t')])
      setTimeout(refresh, 60)
      break
    case 'git-pr':
      say(prRows(message))
      break
    case 'git-branches': {
      const view = message.view ?? {}
      const detached = typeof view.branch !== 'string'
      const shown = typeof view.branch === 'string' ? clean(view.branch) : clean(view.detached ?? '')
      branchName = shown
      if (detached) globalThis.feegaSay?.('engine', [`branch\t${shown}`])
      emitChip()
      say(branchRows(message))
      break
    }
    case 'trees': {
      const view = message?.view ?? {}
      treesView = { trees: Array.isArray(view.trees) ? view.trees : [], peek: Boolean(view.peek), base: clean(view.base ?? ''), state: clean(view.state ?? 'off') }
      say(treesRows(message))
      break
    }
    case 'tree-preview':
      previews.clear()
      for (const item of Array.isArray(message.previews) ? message.previews : []) {
        if (item && typeof item.path === 'string') previews.set(clean(item.path), { state: clean(item.state), url: clean(item.url ?? ''), port: item.port == null ? '' : String(item.port), reason: clean(item.reason ?? '') })
      }
      for (const path of previews.keys()) previewRetried.delete(path)
      if (compareModel.paths.every((path) => !path || previews.has(path))) {
        clearTimeout(previewWatch)
        previewWatch = 0
      }
      say(previewRows(message))
      placeCompareFrames(lastSurfaces)
      break
    case 'tree-review':
      say(reviewRows(message))
      break
    case 'tree-peeked': {
      const p = message.peeked ?? {}
      say([['tpeeked', clean(p.branch ?? ''), clean(p.path ?? ''), clean(p.reason ?? '')].join('\t')])
      afterPeek(p)
      break
    }
    case 'tree-scoped':
      say(scopedRows(message))
      break
    case 'tree-result':
      say([['tree-result', clean(message.outcome), clean(message.text), clean(message.path ?? '')].join('\t')])
      setTimeout(refresh, 120)
      break
    case 'tree-activity': {
      const a = message.activity ?? {}
      say([['tactivity', clean(a.path ?? ''), clean(a.chat ?? ''), clean(a.what ?? ''), clean(a.file ?? ''), clean(a.route ?? ''), Number(a.at) || 0, flag(a.done)].join('\t')])
      break
    }
    case 'git-branch-result':
      say([`branch-result\t${clean(message.outcome)}\t${clean(message.text)}`])
      setTimeout(refresh, 120)
      break
    case 'ai-agents':
      agents = Array.isArray(message.agents) ? message.agents : []
      emitAgent()
      break
    case 'ai-state':
      if (typeof message.agent === 'string') selectedAgent = message.agent
      emitAgent()
      break
    case 'edit-destination':
      say(editRows(message))
      break
    case 'session':
      say(sessionRows(message))
      break
    case 'edit-ask':
      say([['eask', Number(message.id) || 0, clean(message.confirm ?? '')].join('\t')])
      break
    case 'cloud-work': {
      cloud.work = message.work ?? cloud.work
      if (message.work) cloud.project = clean(message.work.project ?? '')
      if (message.act === cloud.pending) settleCloud(message.act, message.work)
      emitCloud()
      break
    }
    case 'agent-step': {
      const step = message.entry?.step
      if (step && typeof step.id === 'string') steps.set(step.id, step)
      if (step) say(stepsRows())
      break
    }
    case 'git-ref-card':
      say(cardRows(message))
      break
    case 'git-ref-see': {
      const see = message.see ?? {}
      say([['refsee', clean(see.token ?? ''), clean(see.rev ?? ''), clean(see.path ?? ''), clean(see.reason ?? '')].join('\t')])
      afterRefSee(see)
      break
    }
  }
})

setInterval(() => {
  if (!globalThis.feegaEngine?.linked) return
  if (document.hidden) return
  if (cloud.work) send({ kind: 'cloud-work', act: 'status' })
}, CLOUD_POLL_MS)

setTimeout(installSend, 30)
document.fonts?.ready?.then(emitChip)
