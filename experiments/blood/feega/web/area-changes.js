export {}

const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const plain = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ')
const flag = (b) => (b ? '1' : '0')
const num = (n) => (Number.isFinite(Number(n)) ? String(Number(n)) : '0')

let rawSend = null
let lastEmit = ''
let resetOnce = false
let lastCheckpoints = 0
let lastSwipes = 0
let lastCloud = 0
let lastGit = 0
let lastPr = 0
let lastBranches = 0
let visualAsked = new Set()
let swipeRid = 0
let pendingSwipe = null
let propAsked = new Set()
const PNG_PREFIX = 'data:image/png;base64,'
const PIC_BASE = 200
const PIC_ENTRY = 241
const PIC_ENTRY_MAX = 12
const PIC_HIST = 271
const PIC_HIST_MAX = 12
const PIC_PANEL_BEFORE = 295
const PIC_PANEL_AFTER = 296
const PIC_SLIDE = 297
const PIC_SIDE_BEFORE = 298
const PIC_SIDE_AFTER = 299
const PIC_PROP = 241
const PIC_PROP_MAX = 28
const view = {
  open: false,
  tool: 0,
  picked: '',
  picked_shot: 0,
  showing: 0,
  showing_on: false,
  mode: 0,
  at: 50,
  holding: false,
  device: 0,
  theme: 0,
  lang: 0,
  pic_side: ''
}

const state = {
  linked: false,
  project: '',
  route: '',
  copyable: false,
  agents: [],
  agentId: null,
  agentLabel: '',
  git: null,
  gitResult: null,
  gitPending: false,
  branchView: null,
  branchResult: null,
  pr: null,
  cps: [],
  entries: [],
  possible: false,
  cpSay: null,
  said: null,
  history: [],
  canUndo: false,
  canRedo: false,
  historySeen: false,
  revertNeeds: null,
  visuals: {},
  proposals: [],
  proposalOverview: null,
  proposalRefused: null,
  proposalPics: {},
  swipes: [],
  swipeOutcome: null,
  routines: [],
  routineProblems: [],
  routineNote: null,
  reviews: [],
  cloudWork: null,
  cloudSaid: null,
  cloudPending: null,
  ref: { open: false, token: '', state: 'loading', card: null, note: null, asking: false, confirming: false },
  trees: null,
  treeReview: null,
  treePreview: [],
  treePeeked: {},
  treeNote: null,
  compare: null,
  editView: null,
  editAsk: null
}

const cardsById = new Map()

const pngUrl = (png) => (String(png).startsWith('data:') ? String(png) : PNG_PREFIX + String(png))

function decodePng(png) {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve([img.naturalWidth || 0, img.naturalHeight || 0])
    img.onerror = () => resolve([0, 0])
    img.src = pngUrl(png)
  })
}

function proposalIdOf(card) {
  const member = (card?.members ?? []).find((m) => typeof m === 'string' && m.startsWith('proposal:'))
  return member ? member.slice('proposal:'.length) : ''
}

function picSpec(pic) {
  if (!pic) return null
  const ok = (side) => pic[side]?.state === 'ready' && pic[side]?.png && pic[side]?.w > 0 && pic[side]?.h > 0
  const b = ok('before')
  const a = ok('after')
  let chosen = ''
  if (view.pic_side === 'before' && b) chosen = 'before'
  else if (view.pic_side === 'after' && a) chosen = 'after'
  else if (a) chosen = 'after'
  else if (b) chosen = 'before'
  if (!chosen) return null
  return { side: chosen, src: pic[chosen].png, w: pic[chosen].w, h: pic[chosen].h }
}

function wantProposalPics() {
  if (!view.open || view.tool !== 1) return
  let changed = false
  for (const p of state.proposals.slice(0, PIC_PROP_MAX)) {
    if (!p || p.data || propAsked.has(p.id)) continue
    propAsked.add(p.id)
    state.proposalPics[p.id] = { before: { state: 'loading' }, after: { state: 'loading' } }
    engine({ kind: 'proposal-pictures', id: p.id })
    changed = true
  }
  if (changed) emit()
}

function wantSwipePics() {
  const card = state.swipes[0]
  if (!card) return
  const id = proposalIdOf(card)
  if (!id || propAsked.has(id)) return
  const proposal = state.proposals.find((p) => p.id === id)
  if (proposal && proposal.data) return
  propAsked.add(id)
  state.proposalPics[id] = { before: { state: 'loading' }, after: { state: 'loading' } }
  engine({ kind: 'proposal-pictures', id })
}

const say = (rows) => {
  if (typeof globalThis.feegaSay === 'function') globalThis.feegaSay('changes', rows)
}

const engine = (message) => {
  const fn = typeof globalThis.feegaSend === 'function' ? globalThis.feegaSend : rawSend
  if (typeof fn === 'function') fn(JSON.stringify(message))
}

const MINUTE_MS = 60000
const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS

function agoOf(time, now) {
  const age = now - time
  if (time === 0) return ''
  if (age < MINUTE_MS) return 'just now'
  if (age < HOUR_MS) return `${Math.floor(age / MINUTE_MS)} min ago`
  if (age < DAY_MS) return `${Math.floor(age / HOUR_MS)} h ago`
  return `${Math.floor(age / DAY_MS)} d ago`
}

function whenOf(at) {
  const day = new Date(at)
  const time = day.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  const same = day.toDateString() === new Date().toDateString()
  return same ? `today, ${time}` : `${day.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, ${time}`
}

function timeOf(t) {
  return new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function routeTitle(route) {
  const r = String(route ?? '').trim()
  if (r === '' || r === '/') return 'home'
  const last = r.split('/').filter(Boolean).pop() ?? ''
  return last === '' ? 'home' : last.replace(/[-_]/g, ' ').toLowerCase()
}

const pageName = (route) => route.split('/').filter(Boolean).at(-1)?.replace(/[-_]/g, ' ') ?? 'home'
const joined = (names) => (names.length < 2 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`)

function byLine(entry) {
  const pages = joined([...new Set((entry.pages ?? []).map(pageName))])
  return pages ? `${entry.who}, ${pages}` : entry.who
}

const CP_PENDING = 'pending'
const newestFirst = (a, b) => b.at - a.at

function sectionsOf(checkpoints, entries) {
  const points = [...checkpoints].sort((a, b) => a.at - b.at)
  const lastAt = points.at(-1)?.at ?? -Infinity
  const pending = entries.filter((entry) => entry.at > lastAt)
  const head = pending.length ? [{ key: CP_PENDING, checkpoint: null, entries: pending.sort(newestFirst) }] : []
  const kept = points.map((checkpoint, at) => {
    const from = points[at - 1]?.at ?? -Infinity
    return { key: checkpoint.ref, checkpoint, entries: entries.filter((entry) => entry.at > from && entry.at <= checkpoint.at).sort(newestFirst) }
  })
  return [...head, ...kept.reverse()]
}

const NO_GIT = 'Git is not installed or not on your PATH. Install it to commit from Feega.'
const NOT_A_REPO = 'This folder is not a git repository.'
const NOTHING = 'Nothing to commit.'
const NO_REMOTE = 'This repository has no remote, so there is nowhere to push.'
const NO_BRANCH = 'No branch checked out'
const COPIED = { 'sign-in': 'gh auth login', 'copy-init': 'git init', 'copy-remote': 'git remote add origin <url>' }
const FIXED_LABEL = { pull: 'Pull', 'pull-and-push': 'Pull and push', identity: 'Save', 'cloud-save': 'Save to GitHub' }

function fixLabel(fix, agent) {
  if (!fix || fix === 'none') return ''
  if (COPIED[fix]) return `Copy \`${COPIED[fix]}\``
  if (fix === 'sync') return agent ? `Ask ${agent} to sync` : 'Install an agent'
  if (fix === 'agent') return agent ? `Fix with ${agent}` : 'Install an agent'
  return FIXED_LABEL[fix] ?? ''
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

function branchLineOf(view) {
  if (!view.branch) return NO_BRANCH
  const parts = [view.branch, view.ahead ? `${view.ahead} ahead` : '', view.behind ? `${view.behind} behind` : '']
  return parts.filter(Boolean).join(' · ')
}

function noticeOf(view, files) {
  if (!view.upstream || !view.behind) {
    if (!view.remote) return { text: NO_REMOTE, fix: 'copy-remote' }
    if (!files.length) return { text: NOTHING, fix: 'none' }
    return null
  }
  if (view.ahead) return { text: `${view.branch} and ${view.upstream} have diverged.`, fix: 'sync' }
  return null
}

function gitUi(view, scope, changes) {
  const changesN = changes ?? 0
  if (!view || view.state === 'off') return null
  if (view.state === 'no-git') return { state: view.state, header: '', summary: '', notice: { text: NO_GIT, fix: 'none' }, attention: false, branchLine: '', files: [], primary: 'stay', idle: false }
  if (view.state === 'not-repo') return { state: view.state, header: '', summary: '', notice: { text: NOT_A_REPO, fix: 'copy-init' }, attention: true, branchLine: '', files: [], primary: 'stay', idle: false }
  const files = scope === 'all' ? [...view.feega, ...view.others] : view.feega
  const notice = noticeOf(view, files)
  const header = scope === 'all' ? `Commit all ${plural(files.length, 'changed file')}` : `Commit ${plural(changesN, 'change')} in ${plural(files.length, 'file')}`
  const summary = scope === 'all' ? `Commit all ${plural(files.length, 'changed file')}` : `Commit ${plural(changesN, 'change')}`
  return {
    state: 'ready',
    header,
    summary,
    notice,
    attention: notice !== null && (notice.fix === 'sync' || notice.fix === 'copy-init'),
    branchLine: branchLineOf(view),
    files,
    primary: view.remote ? 'push' : 'stay',
    idle: changesN === 0 && !view.feega.length && !view.others.length
  }
}

function prInfoOf(pr) {
  if (!pr || pr.state !== 'conflicts' || !pr.url) return null
  return { text: `Pull request #${pr.number} conflicts with ${pr.base}`, files: pr.files ?? [], url: pr.url }
}

function syncOf(view) {
  if (!view || view.state !== 'ready' || !view.branch || !view.upstream) return null
  if (view.behind) return { kind: 'update', text: `${view.branch} is ${plural(view.behind, 'commit')} behind ${view.upstream}` }
  if (view.ahead && !view.behind) return { kind: 'push', text: `${view.branch} is ${plural(view.ahead, 'commit')} ahead of ${view.upstream}` }
  return null
}

const selectedAgentLabel = () => {
  const chosen = state.agents.find((a) => a && a.installed && a.id === state.agentId) ?? state.agents.find((a) => a && a.installed)
  return chosen ? clean(chosen.label ?? chosen.id) : ''
}

function emitGit(rows) {
  const view = state.git
  const changesN = state.history.length
  const uf = gitUi(view, 'feega', changesN)
  const ua = gitUi(view, 'all', changesN)
  if (view) {
    const row = [
      'g',
      clean(view.state),
      flag(typeof view.branch === 'string'),
      clean(view.branch ?? ''),
      num(state.branchView?.dirty ?? 0),
      flag(uf?.idle ?? false),
      clean(uf?.header ?? ''),
      clean(ua?.header ?? ''),
      clean(uf?.summary ?? ''),
      clean(ua?.summary ?? ''),
      clean(uf?.notice?.text ?? ''),
      clean(uf?.notice?.fix ?? ''),
      clean(fixLabel(uf?.notice?.fix, state.agentLabel)),
      flag(uf?.attention ?? false),
      clean(ua?.notice?.text ?? ''),
      clean(ua?.notice?.fix ?? ''),
      clean(fixLabel(ua?.notice?.fix, state.agentLabel)),
      flag(ua?.attention ?? false),
      clean(uf?.branchLine ?? ''),
      flag(uf?.primary === 'push'),
      flag(Boolean(view.branch && view.remote && (view.ahead > 0 || !view.upstream))),
      num(view.feega?.length ?? 0),
      num(view.others?.length ?? 0),
      num(changesN),
      flag(Boolean(view.remote)),
      flag(Boolean(view.open)),
      plain(view.message ?? ''),
      clean(view.upstream ?? ''),
      clean(view.remote ?? ''),
      num(view.ahead ?? 0),
      num(view.behind ?? 0),
      clean(view.host ?? ''),
      clean(view.cloud ?? ''),
      clean(view.branch ?? ''),
      flag(view.branch !== null && view.branch !== undefined),
      flag(state.gitPending)
    ].join('\t')
    rows.push(row)
    const feegaFiles = Array.isArray(view.feega) ? view.feega.slice(0, 200) : []
    for (const path of feegaFiles) rows.push(['gf', '0', clean(path)].join('\t'))
    const others = Array.isArray(view.others) ? view.others.slice(0, 120) : []
    for (const path of others) rows.push(['gf', '1', clean(path)].join('\t'))
  }
  const res = state.gitResult
  if (res) {
    rows.push(['gres', '1', clean(res.action), flag(res.ok), clean(res.text), clean(res.fix), clean(fixLabel(res.fix, state.agentLabel))].join('\t'))
  } else {
    rows.push(['gres', '0', '', '1', '', '', ''].join('\t'))
  }
  const sync = syncOf(view)
  rows.push(sync ? ['sync', clean(sync.kind), clean(sync.text)].join('\t') : 'sync\t\t')
  const pr = prInfoOf(state.pr)
  if (pr) {
    rows.push(['pr', clean(pr.text), clean(pr.url), state.agentLabel ? `Resolve with ${state.agentLabel}` : 'Install an agent', flag(Boolean(state.agentLabel))].join('\t'))
    for (const file of pr.files) rows.push(['prf', clean(file)].join('\t'))
  } else {
    rows.push('pr\t\t\t\t0')
  }
  const bv = state.branchView
  if (bv && bv.state === 'ready') {
    const has = typeof bv.branch === 'string'
    const trigger = has ? bv.branch : bv.detached ?? ''
    const dirtyLabel = bv.dirty === 0 ? 'No uncommitted changes' : `${bv.dirty} uncommitted change${bv.dirty === 1 ? '' : 's'}`
    rows.push(['bv', '1', clean(bv.state), clean(trigger), flag(!has), num(bv.dirty), clean(dirtyLabel), flag(Boolean(bv.canOpenWorktree))].join('\t'))
    for (const b of bv.branches ?? []) rows.push(['br', clean(b.name), flag(b.current)].join('\t'))
    for (const w of bv.worktrees ?? []) {
      const folder = String(w.path ?? '').split(/[\\/]/).filter(Boolean).at(-1) ?? w.path ?? ''
      rows.push(['wt', clean(w.path), clean(folder), clean(w.branch ?? 'detached HEAD'), flag(w.current)].join('\t'))
    }
    const now = Date.now()
    for (const c of bv.commits ?? []) rows.push(['cm', clean(c.sha), clean(c.short), clean(c.subject), clean(`${c.author} · ${agoOf((Number(c.at) || 0) * 1000, now)}`)].join('\t'))
  } else {
    rows.push('bv\t0\t\t\t0\t0\t\t0')
  }
  const br = state.branchResult
  rows.push(br ? ['bres', '1', clean(br.outcome), clean(br.text)].join('\t') : 'bres\t0\t\t')
}

function ckLines(rows) {
  const points = state.cps
  const sections = sectionsOf(points, state.entries)
  rows.push(['cp', flag(state.possible), clean(state.cpSay ?? ''), flag(Boolean(state.said)), flag(state.said?.ok ?? false), clean(state.said?.text ?? ''), flag(Boolean(state.said?.undo)), clean(state.said?.undo ?? '')].join('\t'))
  const flat = []
  for (const section of sections) {
    const first = flat.length
    for (const entry of section.entries) flat.push(entry)
    const cp = section.checkpoint
    rows.push(['sec', clean(section.key), flag(Boolean(cp)), clean(cp ? cp.title : 'since the last checkpoint'), clean(cp ? whenOf(cp.at) : 'now'), clean(cp?.ref ?? ''), clean(cp?.line ?? ''), num(first), num(section.entries.length)].join('\t'))
  }
  for (const entry of flat) {
    rows.push(['cent', clean(entry.id), clean(entry.title), clean(byLine(entry)), clean(entry.line ?? ''), flag(Boolean(entry.undo)), num(entry.shotIds?.[0] ?? -1), clean((entry.files ?? []).join('\n'))].join('\t'))
  }
}

function blastLabel(blast) {
  if (!blast) return ''
  return `${blast.name} used in ${blast.places} place${blast.places === 1 ? '' : 's'}`
}

function sourceOf(at) {
  const m = String(at ?? '').match(/^(.+):(\d+):(\d+)$/)
  return m ? { file: m[1], line: Number(m[2]), col: Number(m[3]) } : null
}

function emitHistory(rows) {
  rows.push(['hist', flag(state.canUndo), flag(state.canRedo), num(state.history.length)].join('\t'))
  for (const c of state.history) {
    const src = sourceOf(c.at)
    const rv = c.review
    const rvState = rv ? rv.state : ''
    const verdict = rv && rv.state === 'done' ? rv.verdict : null
    const rvKind = verdict ? verdict.kind : ''
    const files = c.files ?? []
    rows.push([
      'chg', num(c.id), clean(c.at), clean(c.prop), clean(c.value), clean(c.summary ?? ''), clean(c.scope ?? ''), clean(timeOf(c.time)),
      clean(c.by ?? ''), flag(Boolean(c.agent)), clean(rvState), clean(rvKind), clean(verdict?.reason ?? ''), clean(verdict?.suggestion ?? ''),
      clean(c.text?.was ?? ''), clean(c.text?.now ?? ''), clean(blastLabel(c.blast)), flag(Boolean(src)), clean(src?.file ?? ''), num(src?.line ?? 0), num(src?.col ?? 0),
      flag(Boolean(c.text)), flag(Boolean(c.diffs?.length)), flag(Boolean(c.shots)), num(files.length), clean(files.join(' | '))
    ].join('\t'))
    for (const file of c.diffs ?? []) {
      const counts = `+${file.added} −${file.removed}`
      rows.push(['cstat', num(c.id), clean(counts), clean(file.path)].join('\t'))
      rows.push(['cdiff', num(c.id), clean(file.path), num(file.added), num(file.removed), flag(Boolean(file.truncated))].join('\t'))
      let hunkIx = 0
      for (const hunk of file.hunks ?? []) {
        let lineIx = 0
        for (const line of hunk.lines ?? []) {
          const kind = line.kind === 'added' ? 'a' : line.kind === 'removed' ? 'r' : 'c'
          rows.push(['dline', num(c.id), clean(file.path), flag(hunkIx > 0 && lineIx === 0), kind, num(line.now ?? line.old ?? 0), clean(line.text)].join('\t'))
          lineIx += 1
        }
        hunkIx += 1
      }
    }
  }
  for (const [id, v] of Object.entries(state.visuals)) rows.push(['vis', clean(id), flag(Boolean(v?.loaded)), flag(Boolean(v?.before)), flag(Boolean(v?.after)), num(v?.bw ?? 0), num(v?.bh ?? 0), num(v?.aw ?? 0), num(v?.ah ?? 0)].join('\t'))
  const rn = state.revertNeeds
  if (rn) {
    rows.push(['rn', '1', num(rn.id), num(rn.count), num(rn.more)].join('\t'))
    for (const one of rn.shown ?? []) rows.push(['rnl', clean(one.file), clean(one.text)].join('\t'))
  } else {
    rows.push('rn\t0\t0\t0\t0')
  }
}

function emitExtras(rows) {
  const ap = state.proposalOverview
  rows.push(['prover', clean(state.proposalRefused ?? ''), num(ap?.decided?.length ?? 0), num(ap?.suggestions?.length ?? 0), num(ap?.sources?.length ?? 0)].join('\t'))
  for (const p of state.proposals) {
    const shape = ap?.shape?.[p.id]
    const pic = state.proposalPics[p.id]
    rows.push([
      'prp', clean(p.id), clean(p.agent), clean(p.route), clean(p.line), clean(p.state), clean(p.at ?? ''), num(shape?.files ?? (p.data?.files?.length ?? 0)),
      num(shape?.added ?? 0), num(shape?.removed ?? 0), clean((shape?.stale ?? []).join(', ')), flag(Boolean(p.data)),
      clean(pic?.before?.state ?? ''), clean(pic?.before?.reason ?? ''), clean(pic?.after?.state ?? ''), clean(pic?.after?.reason ?? ''),
      num(pic?.before?.w ?? 0), num(pic?.before?.h ?? 0), num(pic?.after?.w ?? 0), num(pic?.after?.h ?? 0)
    ].join('\t'))
  }
  for (const card of state.swipes) {
    const words = swipeWords(card)
    const pid = proposalIdOf(card)
    const pic = pid ? state.proposalPics[pid] : null
    rows.push([
      'sw', clean(card.id), clean(words.title), clean(words.line), clean(words.yes), clean(words.shape), clean(card.kind),
      clean(card.kind === 'outside' ? 'leaves' : 'safe'), clean(card.agent), flag(words.yesUndoable),
      clean(pid), clean(pic?.before?.state ?? ''), clean(pic?.after?.state ?? ''),
      num(pic?.before?.w ?? 0), num(pic?.before?.h ?? 0), num(pic?.after?.w ?? 0), num(pic?.after?.h ?? 0)
    ].join('\t'))
  }
  const so = state.swipeOutcome
  rows.push(so ? ['swres', '1', flag(so.ok), clean(so.reason ?? '')].join('\t') : 'swres\t0\t1\t')
  rows.push(['rtnote', clean(state.routineNote ?? '')].join('\t'))
  for (const bad of state.routineProblems ?? []) rows.push(['rtp', clean(bad.id), clean(bad.problem)].join('\t'))
  const now = Date.now()
  for (const r of state.routines ?? []) {
    const meta = `${r.trigger ?? ''} · ${r.agent ?? ''} · ${(r.scope ?? []).join(', ')}`
    const nextValue = r.enabled ? (r.next === null ? 'No schedule' : nextText(r.next, now)) : 'Off'
    const cap = `${r.runsToday} of ${r.runsPerDay} runs today`
    const hist = Array.isArray(r.history) ? r.history : []
    rows.push(['rt', clean(r.id), clean(r.name), clean(meta), flag(Boolean(r.enabled)), clean(nextValue), clean(cap), clean(r.hook?.url ?? ''), clean(r.hook?.secret ?? ''), flag(Boolean(r.needsHost)), num(hist.length)].join('\t'))
    for (const run of hist.slice(0, 5)) {
      rows.push(['rth', clean(r.id), clean(ago(run.at, now)), clean(runLine(run))].join('\t'))
    }
  }
  for (const n of state.reviews ?? []) {
    rows.push(['note', clean(n.id), clean(n.route), clean(n.persona), clean(n.text), clean(n.severity), clean(n.status), clean(n.source ?? ''), clean(agoOf(Number(n.at) || 0, now))].join('\t'))
  }
  const ref = state.ref
  rows.push([
    'rf', flag(ref.open), clean(ref.token), clean(ref.state), clean(ref.card?.title ?? ''), clean(ref.card?.author ? `${ref.card.author}${ref.card.fork ? ` · from a fork by ${ref.card.fork}` : ''}` : ''),
    clean(ref.card?.state ? String(ref.card.state).toLowerCase() : ''), clean(ref.card?.url && ref.card.url.startsWith('https://') ? ref.card.url : ''), clean(ref.card?.fork ?? ''),
    flag(ref.confirming), flag(ref.asking), clean(ref.note ?? ''), flag(Boolean(ref.card)), flag(Boolean(ref.card && ref.card.type !== 'issue'))
  ].join('\t'))
  if (ref.card) for (const file of ref.card.files ?? []) rows.push(['rff', clean(file)].join('\t'))
  const cw = state.cloudWork
  const cs = state.cloudSaid
  rows.push([
    'cloud', flag(Boolean(cw)), clean(cw?.project ?? ''), clean(cw?.bar?.text ?? ''), clean(cw?.bar?.href ?? ''), flag(Boolean(cs)), flag(cs?.ok ?? false),
    clean(cs?.text ?? ''), clean(cs?.url ?? ''), clean(state.cloudPending ?? '')
  ].join('\t'))
  emitCompare(rows)
}

const OUTCOME_TEXT = {
  proposed: 'Proposed a change', nothing: 'Nothing to change', failed: 'Failed', 'over-runs': 'Stopped: daily run cap', 'over-tokens': 'Stopped: daily token budget', 'agent-off': 'Skipped: agent is off', asked: 'Asked you first'
}

function nextText(next, now) {
  const minutes = Math.max(0, Math.round((next - now) / MINUTE_MS))
  return minutes < 60 ? `Next in ${minutes} min` : `Next ${new Date(next).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })}`
}

function runLine(run) {
  const parts = [OUTCOME_TEXT[run.outcome] ?? String(run.outcome ?? '')]
  if (run.tokens !== undefined) parts.push(`${run.tokens} tokens`)
  if (Array.isArray(run.proposals) && run.proposals.length > 0) parts.push(`${run.proposals.length} proposal`)
  if (run.note) parts.push(run.note)
  return parts.filter(Boolean).join(' · ')
}

function ago(at, now) {
  const minutes = Math.max(0, Math.round((now - Date.parse(at)) / MINUTE_MS))
  if (minutes < 1) return 'now'
  if (minutes < 60) return `${minutes}m`
  return minutes < 1440 ? `${Math.round(minutes / 60)}h` : `${Math.round(minutes / 1440)}d`
}

function lowerTitle(text) {
  const s = String(text ?? '').trim()
  return s === '' ? '' : s[0].toLowerCase() + s.slice(1)
}

function swipeWords(card) {
  const kind = card.kind
  const preview = card.preview ?? {}
  if (kind === 'problem' || kind === 'offer') {
    const isOffer = kind === 'offer'
    const found = /^found (\d+) things? on (\S+?):\s*(.*?)[.?]?\s*(fix it\??)?$/i.exec(String(isOffer ? preview.summary || card.title : card.title))
    if (found) {
      const errors = /error|crash|broke|fail/i.test(found[3])
      const count = Number(found[1])
      return {
        shape: 'problem', yes: 'fix it',
        title: `${pageName(found[2])} ${errors ? (count === 1 ? 'has an error' : `has ${count} errors`) : (count === 1 ? 'has something to look at' : `has ${count} things to look at`)}`,
        line: /uncaught error/i.test(found[3]) ? 'Part of the page may not show up, or a button may do nothing.' : 'Do you want Feego to fix it?',
        yesUndoable: false
      }
    }
    return {
      shape: isOffer ? 'question' : 'problem', yes: isOffer ? String(card.yesLabel ?? '').toLowerCase() : 'fix it',
      title: lowerTitle(isOffer ? preview.summary || card.title : card.title),
      line: isOffer ? '' : 'Something on this page may not work as it should.'
    }
  }
  if (kind === 'page-change' || kind === 'content-change' || kind === 'agent-work') {
    const line = kind === 'page-change' ? preview.sees ?? `Looks different on ${pageName(preview.route ?? '/')}.` : kind === 'agent-work' ? preview.summary ?? '' : 'Changes what your visitors read.'
    return { shape: 'change', yes: 'bring it into your code', title: lowerTitle(card.title), line, yesUndoable: kind !== 'agent-work' }
  }
  if (kind === 'choice') return { shape: 'message', yes: 'this one', title: lowerTitle(card.title), line: '' }
  return { shape: 'message', yes: String(card.yesLabel ?? '').toLowerCase(), title: lowerTitle(card.title), line: card.why ?? '' }
}

function emitCompare(rows) {
  const t = state.trees
  const current = t?.trees?.find((row) => row.current) ?? null
  rows.push(['tree', clean(t?.state ?? ''), clean(current?.branch ?? ''), num(t?.trees?.length ?? 0), clean(t?.base ?? '')].join('\t'))
  for (const row of t?.trees ?? []) {
    rows.push(['trow', clean(row.branch), clean(row.path ?? ''), flag(row.current), flag(row.primary), flag(row.running), num(row.pr?.number ?? 0), clean(row.run ?? '')].join('\t'))
  }
  const cmp = state.compare
  const rv = state.treeReview
  const hasReview = Boolean(rv && cmp && rv.path === cmp.tree.path && rv.base === cmp.base.branch)
  const baseKind = cmp?.base?.primary ? 'main' : cmp?.base?.path ? 'worktree' : 'branch'
  const treeKind = cmp?.tree?.primary ? 'main' : cmp?.tree?.path ? 'worktree' : 'branch'
  const mergeable = cmp ? (cmp.base?.primary && !cmp.tree?.primary && cmp.tree?.path && cmp.treeKind !== 'temporary' ? cmp.tree : (!cmp.base?.primary && cmp.tree?.primary && cmp.base?.path && cmp.baseKind !== 'temporary' ? cmp.base : null)) : null
  const mergeInto = mergeable ? (mergeable === cmp.tree ? cmp.base : cmp.tree) : null
  const discardRow = cmp ? [cmp.base, cmp.tree].find((row) => row && !row.current && !row.primary && row.path && (row === cmp.base ? baseKind : treeKind) === 'worktree') : null
  rows.push([
    'cmp', flag(Boolean(cmp)), clean(cmp?.base?.branch ?? ''), clean(cmp?.tree?.branch ?? ''), clean(cmp?.route ?? ''),
    clean(baseKind), clean(treeKind), flag(hasReview), clean(rv?.base ?? ''), num(rv?.ahead ?? 0), num(rv?.behind ?? 0), flag(rv?.clean ?? false), flag(rv?.canFastForward ?? false),
    clean(mergeable?.branch ?? ''), clean(mergeInto?.branch ?? ''), clean(discardRow?.branch ?? ''),
    clean(mergeable?.path ?? ''), clean(discardRow?.path ?? ''),
    clean(state.treeNote?.outcome ?? ''), clean(state.treeNote?.text ?? ''), clean(state.treeNote?.path ?? '')
  ].join('\t'))
  if (hasReview) {
    for (const file of rv.files ?? []) rows.push(['cmpf', clean(file.path), clean(file.added === null ? 'bin' : `+${file.added}`), clean(file.removed === null ? '' : `-${file.removed}`)].join('\t'))
  }
  for (const pv of state.treePreview ?? []) {
    rows.push(['tprev', clean(pv.path ?? ''), clean(pv.state), clean(pv.url ?? ''), clean(pv.reason ?? '')].join('\t'))
  }
}

function emit() {
  const rows = []
  if (resetOnce) {
    rows.push('reset')
    resetOnce = false
  }
  rows.push(['state', flag(Boolean(globalThis.feegaEngine?.linked)), clean(state.project), clean(state.route), flag(state.copyable), clean(state.agentLabel)].join('\t'))
  emitGit(rows)
  ckLines(rows)
  emitHistory(rows)
  emitExtras(rows)
  const signature = rows.join('\n')
  if (signature === lastEmit) return
  lastEmit = signature
  say(rows)
}

function askVisuals() {
  for (const entry of state.entries.slice(0, 12)) {
    const id = entry.shotIds?.[0]
    if (id !== undefined && !visualAsked.has(id)) {
      visualAsked.add(id)
      engine({ kind: 'visual-get', change: id })
    }
  }
  for (const change of state.history.slice(0, 12)) {
    if (change.shots && !visualAsked.has(change.id)) {
      visualAsked.add(change.id)
      engine({ kind: 'visual-get', change: change.id })
    }
  }
}

function refreshAll() {
  if (!state.linked) return
  const now = Date.now()
  lastCheckpoints = now
  lastSwipes = now
  lastCloud = now
  lastGit = now
  lastPr = now
  lastBranches = now
  for (const message of [
    { kind: 'checkpoints' }, { kind: 'git-refresh' }, { kind: 'git-pr' }, { kind: 'git-branches' }, { kind: 'proposals-list' },
    { kind: 'swipes-list' }, { kind: 'routines-list' }, { kind: 'trees' }, { kind: 'ai-list' }, { kind: 'cloud-work', act: 'status' }
  ]) engine(message)
}

function applyView(message) {
  const prevTool = view.tool
  view.open = Boolean(message.open)
  view.tool = Number(message.tool) || 0
  view.picked = String(message.picked ?? '')
  view.picked_shot = Number(message.picked_shot) || 0
  view.showing = Number(message.showing) || 0
  view.showing_on = Boolean(message.showing_on)
  view.mode = Number(message.mode) || 0
  const at = Number(message.at)
  view.at = Number.isFinite(at) ? at : 50
  view.holding = Boolean(message.holding)
  view.device = Number(message.device) || 0
  view.theme = Number(message.theme) || 0
  view.lang = Number(message.lang) || 0
  view.pic_side = String(message.pic_side ?? '')
  if (!view.open) {
    view.tool = 0
    view.picked = ''
    view.picked_shot = 0
    view.showing_on = false
    view.holding = false
  }
  if (view.open && view.picked_shot && !visualAsked.has(view.picked_shot)) {
    visualAsked.add(view.picked_shot)
    engine({ kind: 'visual-get', change: view.picked_shot })
  }
  if (view.open && view.showing_on && view.showing && !visualAsked.has(view.showing)) {
    visualAsked.add(view.showing)
    engine({ kind: 'visual-get', change: view.showing })
  }
  if (view.open && view.tool !== prevTool) {
    if (view.tool === 1) engine({ kind: 'proposals-list' })
    else if (view.tool === 2) engine({ kind: 'swipes-list' })
    else if (view.tool === 3) engine({ kind: 'routines-list' })
    else if (view.tool === 5) engine({ kind: 'trees' })
  }
  wantProposalPics()
  wantSwipePics()
  syncImages()
}

function localOp(message) {
  const op = message.op
  const id = message.id
  if (op === 'open') {
    view.open = true
    view.tool = 0
    view.picked = ''
    view.picked_shot = 0
    view.showing_on = false
    view.holding = false
    view.mode = 0
    view.at = 50
    view.device = 0
    view.theme = 0
    view.lang = 0
    view.pic_side = ''
    refreshAll()
    return
  }
  if (op === 'view') { applyView(message); return }
  if (op === 'refresh-proposals') { engine({ kind: 'proposals-list' }); return }
  if (op === 'refresh-swipes') { engine({ kind: 'swipes-list' }); return }
  if (op === 'refresh-routines') { engine({ kind: 'routines-list' }); return }
  if (op === 'refresh-trees') { engine({ kind: 'trees' }); return }
  if (op === 'copy') { void navigator.clipboard?.writeText(String(message.text ?? '')); return }
  if (op === 'copy-session') {
    const lines = state.history.map((c) => `- ${c.summary || `${c.prop} → ${c.value}`}${c.files?.length ? ` (${c.files.join(', ')})` : ''}`)
    const extra = state.reviews.filter((n) => n.status !== 'resolved').map((n) => `- review ${n.route}: ${n.text}`)
    const text = [`Changes on ${state.route || '/'}:`, ...lines, ...extra].filter((x) => x !== '').join('\n')
    void navigator.clipboard?.writeText(text)
    engine({ kind: 'usage', event: 'copy_for_agent' })
    return
  }
  if (op === 'open-url') { globalThis.open?.(String(message.url ?? ''), '_blank', 'noopener'); return }
  if (op === 'open-at') { engine({ kind: 'open', at: { file: message.file, line: message.line, col: message.col } }); return }
  if (op === 'source-control') { engine({ kind: 'source-control' }); return }
  if (op === 'checkpoint-now') { engine({ kind: 'checkpoint-now' }); return }
  if (op === 'checkpoint-back') { engine({ kind: 'checkpoint-back', ref: message.ref }); return }
  if (op === 'undo-one') { engine({ kind: 'change-undo-one', id: message.id }); return }
  if (op === 'git-refresh') { engine({ kind: 'git-refresh' }); return }
  if (op === 'git-open') { engine({ kind: 'git-open', open: Boolean(message.open) }); return }
  if (op === 'git-commit') {
    state.gitPending = true
    state.gitResult = null
    engine({ kind: 'git-commit', message: String(message.message ?? ''), scope: message.scope === 'all' ? 'all' : 'feega', after: message.after === 'push' ? 'push' : 'stay' })
    emit()
    return
  }
  if (op === 'git-fix') { runGitFix(message); return }
  if (op === 'git-push') { state.gitPending = true; state.gitResult = null; engine({ kind: 'git-push' }); emit(); return }
  if (op === 'git-pull') { state.gitPending = true; state.gitResult = null; engine({ kind: 'git-pull' }); emit(); return }
  if (op === 'git-pull-push') { state.gitPending = true; state.gitResult = null; engine({ kind: 'git-pull-push' }); emit(); return }
  if (op === 'git-update') { state.gitPending = true; state.gitResult = null; engine({ kind: 'git-update' }); emit(); return }
  if (op === 'git-pr-refresh') { engine({ kind: 'git-pr' }); return }
  if (op === 'git-resolve-pr') { const agent = message.agent || state.agentId || state.agents.find((a) => a && a.installed)?.id || ''; if (agent) engine({ kind: 'git-resolve-pr', agent }); return }
  if (op === 'branch-list') { engine({ kind: 'git-branches' }); return }
  if (op === 'branch-switch') { state.branchResult = null; engine({ kind: 'git-switch', name: message.name }); return }
  if (op === 'branch-new') { state.branchResult = null; engine({ kind: 'git-branch-new', name: message.name }); return }
  if (op === 'branch-checkout') { state.branchResult = null; engine({ kind: 'git-checkout-commit', sha: message.sha }); return }
  if (op === 'branch-worktree') { state.branchResult = null; engine({ kind: 'git-open-worktree', path: message.path }); return }
  if (op === 'revert') { engine({ kind: 'revert', id: message.all ? null : message.id }); return }
  if (op === 'revert-through') { state.revertNeeds = null; engine({ kind: 'revert-through', id: message.id }); emit(); return }
  if (op === 'revert-cancel') { state.revertNeeds = null; emit(); return }
  if (op === 'diff') { engine({ kind: 'diff', id: message.id }); return }
  if (op === 'visual-get') {
    if (!visualAsked.has(message.id)) { visualAsked.add(message.id); engine({ kind: 'visual-get', change: message.id }) }
    return
  }
  if (op === 'review-ask') { engine({ kind: 'review-ask', change: message.id }); return }
  if (op === 'prop-pictures') {
    state.proposalPics[message.id] = { before: { state: 'loading' }, after: { state: 'loading' } }
    engine({ kind: 'proposal-pictures', id: message.id })
    emit()
    return
  }
  if (op === 'prop-accept') { engine({ kind: 'proposal-accept', id: message.id }); return }
  if (op === 'prop-discard') { engine({ kind: 'proposal-discard', id: message.id }); return }
  if (op === 'swipes-list') { engine({ kind: 'swipes-list' }); return }
  if (op === 'swipe-run' || op === 'swipe-revert') {
    const card = cardsById.get(message.id)
    if (!card) return
    const rid = `c${(swipeRid += 1)}`
    pendingSwipe = { op, decision: message.decision === 'no' ? 'no' : 'yes' }
    state.swipeOutcome = null
    engine({ kind: op === 'swipe-run' ? 'swipes-run' : 'swipes-revert', card, decision: pendingSwipe.decision, rid })
    emit()
    return
  }
  if (op === 'swipe-change') {
    const card = cardsById.get(message.id)
    if (card) engine({ kind: 'swipes-change', card })
    return
  }
  if (op === 'swipe-hush') { engine({ kind: 'swipes-hush', cardKind: message.cardKind || message.text }); return }
  if (op === 'routine-run') { engine({ kind: 'routine-run', id: message.id }); return }
  if (op === 'routine-enable') { engine({ kind: 'routine-enable', id: message.id, enabled: Boolean(message.enabled) }); return }
  if (op === 'review-update') { engine({ kind: 'review-update', id: message.id, patch: { status: message.status } }); return }
  if (op === 'ref-lookup') {
    state.ref = { open: true, token: clean(message.token), state: 'loading', card: null, note: null, asking: false, confirming: false }
    engine({ kind: 'git-ref-card', token: state.ref.token })
    emit()
    return
  }
  if (op === 'ref-close') { state.ref = { open: false, token: '', state: 'loading', card: null, note: null, asking: false, confirming: false }; emit(); return }
  if (op === 'ref-see') {
    state.ref.asking = true
    state.ref.note = null
    state.ref.confirming = false
    engine({ kind: 'git-ref-see', token: state.ref.token, confirmed: Boolean(message.confirmed) })
    emit()
    return
  }
  if (op === 'ref-confirm') { state.ref.confirming = !state.ref.confirming; emit(); return }
  if (op === 'cloud') {
    const act = message.act
    state.cloudPending = act
    state.cloudSaid = null
    engine({ kind: 'cloud-work', act })
    emit()
    return
  }
  if (op === 'cloud-bar') {
    const action = message.action || message.text
    if (action === 'connect') { globalThis.open?.('https://oh.feega.app/api/cloud/github?next=' + encodeURIComponent('/app/sandbox/' + (state.cloudWork?.project ?? '')), '_blank', 'noopener'); return }
    if (action === 'allow') { globalThis.open?.(state.cloudWork?.saved?.allowUrl ?? 'https://github.com/settings/installations', '_blank', 'noopener'); engine({ kind: 'cloud-work', act: 'asked' }); return }
    if (action === 'retry') { localOp({ op: 'cloud', act: 'retry' }); return }
    if (action === 'meant') { localOp({ op: 'cloud', act: 'meant' }); return }
    if (action === 'download') { localOp({ op: 'cloud', act: 'copy' }); return }
    return
  }
  if (op === 'compare-open') {
    const trees = state.trees?.trees ?? []
    const here = trees.find((row) => row.current)
    const other = trees.find((row) => row.branch === message.branch)
    if (!here || !other) return
    const base = other.primary ? other : here
    const tree = other.primary ? here : other
    state.compare = { base, tree, route: state.route || '/', baseKind: other.primary ? 'main' : other.path ? 'worktree' : 'branch', treeKind: other.primary ? 'worktree' : 'branch' }
    state.treeReview = null
    state.treeNote = null
    engine({ kind: 'tree-compare', paths: [base.path, tree.path].filter(Boolean) })
    if (tree.path) engine({ kind: 'tree-review', base: base.branch, path: tree.path })
    emit()
    return
  }
  if (op === 'compare-close') { state.compare = null; state.treeReview = null; emit(); return }
  if (op === 'compare-route') { state.compare && (state.compare.route = clean(message.route)); emit(); return }
  if (op === 'compare-review') {
    const cmp = state.compare
    if (!cmp) return
    if (cmp.base.path && cmp.tree.path) engine({ kind: 'tree-compare', paths: [cmp.base.path, cmp.tree.path] })
    if (cmp.tree.path) engine({ kind: 'tree-review', base: cmp.base.branch, path: cmp.tree.path })
    return
  }
  if (op === 'compare-swap') {
    const cmp = state.compare
    if (!cmp) return
    state.compare = { ...cmp, base: cmp.tree, tree: cmp.base, baseKind: cmp.treeKind, treeKind: cmp.baseKind }
    state.treeReview = null
    if (state.compare.base.path && state.compare.tree.path) engine({ kind: 'tree-compare', paths: [state.compare.base.path, state.compare.tree.path] })
    if (state.compare.tree.path) engine({ kind: 'tree-review', base: state.compare.base.branch, path: state.compare.tree.path })
    emit()
    return
  }
  if (op === 'compare-merge') { engine({ kind: 'tree-merge', base: message.base, path: message.path, mode: message.mode === 'commit' ? 'commit' : 'fast-forward' }); return }
  if (op === 'compare-discard') { engine({ kind: 'tree-discard', path: message.path, force: Boolean(message.force) }); return }
  if (op === 'agent-note') return
}

function runGitFix(message) {
  const fix = message.fix
  const agent = state.agentLabel
  if (COPIED[fix]) { void navigator.clipboard?.writeText(COPIED[fix]); return }
  if (fix === 'sync' || fix === 'agent') return
  if (fix === 'cloud-save') { localOp({ op: 'cloud', act: 'save' }); return }
  state.gitPending = true
  state.gitResult = null
  if (fix === 'pull') engine({ kind: 'git-pull' })
  else if (fix === 'pull-and-push') engine({ kind: 'git-pull-push' })
  else if (fix === 'identity') engine({ kind: 'git-identity', name: message.name ?? '', email: message.email ?? '' })
  state.gitPending = false
  emit()
}

const overlayRoot = document.createElement('div')
overlayRoot.id = 'changes-pics'
overlayRoot.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none'
{
  const labels = document.getElementById('labels')
  if (labels && labels.parentNode) labels.after(overlayRoot)
  else document.getElementById('surface')?.append(overlayRoot)
}
const pool = new Map()

function descriptorFor(surface) {
  if (!view.open) return null
  const id = surface.slotId
  if (view.tool === 1) {
    if (id < PIC_PROP || id >= PIC_PROP + PIC_PROP_MAX) return null
    const p = state.proposals[id - PIC_PROP]
    if (!p) return null
    const spec = picSpec(state.proposalPics[p.id])
    if (!spec) return null
    return { key: `prop:${p.id}`, kind: 'single', src: spec.src, fit: 'contain', bg: '#fff', radius: 14 }
  }
  if (view.tool === 2) {
    if (id !== PIC_PROP) return null
    const card = state.swipes[0]
    if (!card) return null
    const pid = proposalIdOf(card)
    if (!pid) return null
    const spec = picSpec(state.proposalPics[pid])
    if (!spec) return null
    return { key: `swipe:${pid}`, kind: 'single', src: spec.src, fit: 'contain', bg: '#fff', radius: 14 }
  }
  if (view.tool !== 0) return null
  if (view.picked_shot) {
    if (!view.picked) return null
    const vis = state.visuals[view.picked_shot]
    if (!vis || !vis.loaded || !vis.before || !vis.after || !vis.beforePng || !vis.afterPng) return null
    if (id === PIC_SLIDE) {
      if (view.mode !== 0) return null
      return {
        key: `stage:${view.picked_shot}`,
        kind: 'slide',
        afterSrc: vis.afterPng,
        beforeSrc: vis.beforePng,
        shownAt: view.holding ? 100 : view.at,
        radius: 12
      }
    }
    if (id === PIC_SIDE_BEFORE) {
      if (view.mode !== 1) return null
      return { key: `stageb:${view.picked_shot}`, kind: 'single', src: vis.beforePng, fit: 'fill', radius: 12 }
    }
    if (id === PIC_SIDE_AFTER) {
      if (view.mode !== 1) return null
      return { key: `stagea:${view.picked_shot}`, kind: 'single', src: vis.afterPng, fit: 'fill', radius: 12 }
    }
    return null
  }
  if (id >= PIC_ENTRY && id < PIC_ENTRY + PIC_ENTRY_MAX) {
    const ix = id - PIC_ENTRY
    const entry = state.entries[ix]
    if (!entry) return null
    const shot = entry.shotIds?.[0]
    const vis = shot !== undefined ? state.visuals[shot] : null
    if (!vis || !vis.loaded || !vis.after || !vis.afterPng) return null
    return { key: `entry:${ix}`, kind: 'single', src: vis.afterPng, fit: 'cover', bg: '#141414', radius: 8 }
  }
  if (id >= PIC_HIST && id < PIC_HIST + PIC_HIST_MAX * 2) {
    const off = id - PIC_HIST
    const ci = off >> 1
    const side = off % 2 === 0 ? 'before' : 'after'
    const change = state.history[ci]
    if (!change) return null
    const vis = state.visuals[change.id]
    if (!vis || !vis.loaded) return null
    const src = side === 'before' ? (vis.before ? vis.beforePng : null) : (vis.after ? vis.afterPng : null)
    if (!src) return null
    return { key: `hist:${change.id}:${side}`, kind: 'single', src, fit: 'cover', bg: '#1f1f1f', radius: 3 }
  }
  if (id === PIC_PANEL_BEFORE || id === PIC_PANEL_AFTER) {
    if (!view.showing_on || !view.showing) return null
    const vis = state.visuals[view.showing]
    if (!vis || !vis.loaded) return null
    const side = id === PIC_PANEL_BEFORE ? 'before' : 'after'
    const src = side === 'before' ? (vis.before ? vis.beforePng : null) : (vis.after ? vis.afterPng : null)
    if (!src) return null
    return { key: `panel:${view.showing}:${side}`, kind: 'single', src, fit: 'fill', radius: 0 }
  }
  return null
}

function nodeFor(desc) {
  let e = pool.get(desc.key)
  if (!e) {
    const root = document.createElement('div')
    root.style.cssText = 'position:absolute;left:0;top:0;overflow:hidden;pointer-events:none;display:none'
    const inner = document.createElement('div')
    inner.style.cssText = 'position:absolute;left:0;top:0;overflow:hidden;pointer-events:none'
    root.append(inner)
    overlayRoot.append(root)
    e = { root, inner, kind: '', srcs: [], fit: '', bg: '', imgs: [] }
    pool.set(desc.key, e)
  }
  if (desc.kind === 'slide') {
    if (e.kind !== 'slide' || e.srcs[0] !== desc.afterSrc || e.srcs[1] !== desc.beforeSrc) {
      e.inner.textContent = ''
      const after = document.createElement('img')
      after.alt = ''
      after.style.cssText = 'display:block;width:100%;height:100%;object-fit:fill'
      after.src = pngUrl(desc.afterSrc)
      const before = document.createElement('img')
      before.alt = ''
      before.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;object-fit:fill'
      before.src = pngUrl(desc.beforeSrc)
      e.inner.append(after, before)
      e.kind = 'slide'
      e.srcs = [desc.afterSrc, desc.beforeSrc]
      e.imgs = [after, before]
    }
    const cut = 100 - Math.max(0, Math.min(100, desc.shownAt))
    e.imgs[1].style.clipPath = `inset(0 ${cut}% 0 0)`
  } else {
    const bg = desc.bg || ''
    if (e.kind !== 'single' || e.srcs[0] !== desc.src || e.fit !== desc.fit || e.bg !== bg) {
      e.inner.textContent = ''
      const img = document.createElement('img')
      img.alt = ''
      img.style.cssText = `display:block;width:100%;height:100%;object-fit:${desc.fit || 'fill'}${bg ? `;background:${bg}` : ''}`
      img.src = pngUrl(desc.src)
      e.inner.append(img)
      e.kind = 'single'
      e.srcs = [desc.src]
      e.fit = desc.fit
      e.bg = bg
      e.imgs = [img]
    }
  }
  const radius = desc.radius ? `${desc.radius}px` : '0'
  e.root.style.borderRadius = radius
  e.inner.style.borderRadius = radius
  return e
}

function syncImages(list) {
  if (!overlayRoot) return
  const surfaces = list ?? globalThis.lastF?.surfaces ?? []
  const used = new Set()
  for (const surface of surfaces) {
    if (!surface || surface.slotId < PIC_ENTRY || surface.slotId > PIC_SIDE_AFTER) continue
    const desc = descriptorFor(surface)
    if (!desc) continue
    const e = nodeFor(desc)
    used.add(desc.key)
    const rect = surface.rect
    if (!surface.visible || !rect || rect[2] <= 0 || rect[3] <= 0) {
      e.root.style.display = 'none'
      continue
    }
    const raw = surface.clip
    const clip = raw && raw[2] > 0 && raw[3] > 0 ? raw : [0, 0, innerWidth, innerHeight]
    const l = Math.max(rect[0], clip[0])
    const t = Math.max(rect[1], clip[1])
    const r = Math.min(rect[0] + rect[2], clip[0] + clip[2])
    const b = Math.min(rect[1] + rect[3], clip[1] + clip[3])
    if (r <= l || b <= t) {
      e.root.style.display = 'none'
      continue
    }
    e.root.style.display = 'block'
    e.root.style.transform = `translate(${l}px,${t}px)`
    e.root.style.width = `${r - l}px`
    e.root.style.height = `${b - t}px`
    e.inner.style.transform = `translate(${rect[0] - l}px,${rect[1] - t}px)`
    e.inner.style.width = `${rect[2]}px`
    e.inner.style.height = `${rect[3]}px`
    e.root.dataset.slot = String(surface.slotId)
  }
  for (const [key, e] of pool) {
    if (!used.has(key)) e.root.style.display = 'none'
  }
}

const basePlace = globalThis.placeSurfaces
if (typeof basePlace === 'function' && !basePlace.__bloodPics) {
  const placeWithPics = (list) => {
    basePlace(list)
    syncImages(list)
  }
  placeWithPics.__bloodPics = true
  globalThis.placeSurfaces = placeWithPics
}

let currentSend = null
let baseSend = null
let sendInstalled = false

function installSend() {
  if (sendInstalled) return
  const cur = globalThis.feegaSend
  if (typeof cur !== 'function') return
  sendInstalled = true
  if (cur.__bloodChanges) {
    currentSend = cur
    return
  }
  baseSend = cur
  rawSend = cur
  const wrapped = (json) => {
    let message
    try { message = JSON.parse(json) } catch { return baseSend(json) }
    if (message && message.kind === 'changes-local') { localOp(message); return }
    return baseSend(json)
  }
  wrapped.__bloodChanges = true
  currentSend = wrapped
  Object.defineProperty(globalThis, 'feegaSend', {
    configurable: true,
    get() { return currentSend },
    set(fn) {
      if (typeof fn === 'function' && !fn.__bloodChanges) currentSend = fn
    }
  })
}

function onMessage(message) {
  if (!message || typeof message !== 'object') return
  const kind = message.kind
  if (kind === 'checkpoints') {
    state.cps = Array.isArray(message.checkpoints) ? message.checkpoints : []
    state.entries = Array.isArray(message.entries) ? message.entries : []
    state.possible = Boolean(message.possible)
    state.cpSay = message.say ?? null
    askVisuals()
    emit()
    return
  }
  if (kind === 'title-updated') {
    state.entries = state.entries.map((e) => (e.id === message.id ? { ...e, title: message.title, line: message.line } : e))
    emit()
    return
  }
  if (kind === 'checkpoint-back') {
    state.said = { ok: Boolean(message.ok), text: message.text, undo: message.undo ?? null }
    emit()
    return
  }
  if (kind === 'change-undone') {
    state.said = { ok: Boolean(message.ok), text: message.text, undo: null }
    if (message.ok) state.entries = state.entries.filter((e) => e.id !== message.id)
    emit()
    return
  }
  if (kind === 'history') {
    state.history = Array.isArray(message.changes) ? message.changes : []
    state.canUndo = Boolean(message.canUndo)
    state.canRedo = Boolean(message.canRedo)
    state.historySeen = true
    askVisuals()
    emit()
    return
  }
  if (kind === 'revert-needs') {
    state.revertNeeds = message
    emit()
    return
  }
  if (kind === 'git') {
    state.git = message.view ?? null
    emit()
    return
  }
  if (kind === 'git-result') {
    state.gitResult = message
    state.gitPending = false
    emit()
    return
  }
  if (kind === 'git-branches') {
    state.branchView = message.view ?? null
    emit()
    return
  }
  if (kind === 'git-branch-result') {
    state.branchResult = message
    if (message.outcome === 'done') state.branchView = state.branchView ? { ...state.branchView } : state.branchView
    emit()
    return
  }
  if (kind === 'git-pr') {
    state.pr = message.view ?? null
    emit()
    return
  }
  if (kind === 'visual') {
    const id = message.change
    const beforePng = message.before || null
    const afterPng = message.after || null
    const entry = { loaded: false, before: false, after: false, bw: 0, bh: 0, aw: 0, ah: 0, beforePng, afterPng }
    const jobs = []
    if (beforePng) jobs.push(decodePng(beforePng).then(([w, h]) => { if (w > 0 && h > 0) { entry.before = true; entry.bw = w; entry.bh = h } }))
    if (afterPng) jobs.push(decodePng(afterPng).then(([w, h]) => { if (w > 0 && h > 0) { entry.after = true; entry.aw = w; entry.ah = h } }))
    Promise.all(jobs).then(() => {
      entry.loaded = true
      state.visuals[id] = entry
      emit()
      syncImages()
    })
    return
  }
  if (kind === 'proposals') {
    state.proposals = Array.isArray(message.proposals) ? message.proposals : []
    state.proposalOverview = message.overview ?? null
    state.proposalRefused = message.refused ?? null
    wantProposalPics()
    emit()
    return
  }
  if (kind === 'proposal-picture') {
    const cur = state.proposalPics[message.id] ?? {}
    if (!message.png) {
      state.proposalPics[message.id] = { ...cur, [message.side]: { state: 'missing', reason: message.reason ?? '' } }
      emit()
      syncImages()
      return
    }
    decodePng(message.png).then(([w, h]) => {
      const pic = w > 0 && h > 0 ? { state: 'ready', png: message.png, w, h } : { state: 'missing', reason: 'picture did not decode' }
      const now = state.proposalPics[message.id] ?? {}
      state.proposalPics[message.id] = { ...now, [message.side]: pic }
      emit()
      syncImages()
    })
    return
  }
  if (kind === 'swipes') {
    state.swipes = Array.isArray(message.cards) ? message.cards : []
    for (const card of state.swipes) cardsById.set(card.id, card)
    wantSwipePics()
    emit()
    return
  }
  if (kind === 'swipes-outcome') {
    state.swipeOutcome = { ok: Boolean(message.ok), reason: message.reason ?? '', from: pendingSwipe?.op ?? '' }
    pendingSwipe = null
    emit()
    engine({ kind: 'swipes-list' })
    return
  }
  if (kind === 'routines') {
    state.routines = Array.isArray(message.routines) ? message.routines : []
    state.routineProblems = Array.isArray(message.problems) ? message.problems : []
    state.routineNote = message.note ?? null
    emit()
    return
  }
  if (kind === 'reviews') {
    state.reviews = Array.isArray(message.notes) ? message.notes : []
    emit()
    return
  }
  if (kind === 'cloud-work') {
    const got = message.work ?? null
    if (got) state.cloudWork = got
    if (state.cloudPending && message.act === state.cloudPending) {
      state.cloudSaid = savedOf(state.cloudPending, got?.done ?? null)
      state.cloudPending = null
    }
    emit()
    return
  }
  if (kind === 'git-ref-card') {
    if (state.ref.open && state.ref.token === message.token) {
      state.ref.card = message.card ?? null
      state.ref.state = message.card ? 'ready' : 'gone'
      emit()
    }
    return
  }
  if (kind === 'git-ref-see') {
    if (state.ref.open && state.ref.token === message.see?.token) {
      state.ref.asking = false
      const reason = message.see?.reason
      state.ref.note = reason ?? (message.see?.path ? `Left: ${message.see.path}. Comparison opened in the worktree bar.` : message.see?.rev ? `Looking at ${message.see.rev}.` : 'Nothing to show.')
      emit()
    }
    return
  }
  if (kind === 'trees') {
    state.trees = message.view ?? null
    emit()
    return
  }
  if (kind === 'tree-result') {
    state.treeNote = { outcome: message.outcome, text: message.text, path: message.path ?? '' }
    emit()
    return
  }
  if (kind === 'tree-review') {
    state.treeReview = message.review ?? null
    emit()
    return
  }
  if (kind === 'tree-preview') {
    state.treePreview = Array.isArray(message.previews) ? message.previews : []
    emit()
    return
  }
  if (kind === 'tree-peeked') {
    if (message.peeked) state.treePeeked = { ...state.treePeeked, [message.peeked.branch]: message.peeked }
    emit()
    return
  }
  if (kind === 'edit-destination') {
    state.editView = message.view ?? null
    return
  }
  if (kind === 'edit-ask') {
    state.editAsk = message
    return
  }
  if (kind === 'comments') {
    const comments = Array.isArray(message.comments) ? message.comments : []
    state.copyable = comments.some((c) => c && c.parentId === null && !c.resolvedAt)
    emit()
    return
  }
  if (kind === 'ai-agents') {
    state.agents = Array.isArray(message.agents) ? message.agents : []
    state.agentLabel = selectedAgentLabel()
    emit()
    return
  }
  if (kind === 'ai-state') {
    if (typeof message.agent === 'string') state.agentId = message.agent
    state.agentLabel = selectedAgentLabel()
    emit()
  }
}

function savedOf(act, done) {
  if (!done) return { ok: false, text: 'Could not reach Feega. Try again.' }
  if (act === 'save') return { ok: true, text: `Saved to GitHub on ${done.branch}.` }
  if (act === 'pull') return done.pullUrl ? { ok: true, text: `Pull request opened on ${done.branch}.`, url: done.pullUrl } : { ok: true, text: `Saved on ${done.branch}. ${done.pullError ?? ''}`.trim() }
  if (act === 'copy') return { ok: true, text: 'Your copy is ready.', url: done.url }
  if (!done.branch && !done.url) return { ok: Boolean(done.ok), text: done.message ?? 'Could not reach Feega. Try again.' }
  return { ok: Boolean(done.ok), text: done.message ?? '' }
}

function onEngine(event) {
  const linkedNow = Boolean(globalThis.feegaEngine?.linked)
  if (linkedNow && !state.linked) {
    state.linked = true
    resetOnce = true
    state.route = globalThis.feegaEngine?.route ?? ''
    state.project = globalThis.feegaEngine?.name ?? ''
    visualAsked = new Set()
    propAsked = new Set()
    lastEmit = ''
    refreshAll()
    emit()
    return
  }
  if (!linkedNow && state.linked) {
    state.linked = false
    resetOnce = true
  }
  if (event.type === 'feega-engine') emit()
}

addEventListener('feega-message', (event) => onMessage(event.detail))
addEventListener('feega-engine', onEngine)

setInterval(() => {
  installSend()
  if (globalThis.feegaCalm?.moving()) return
  const linkedNow = Boolean(globalThis.feegaEngine?.linked)
  if (linkedNow !== state.linked) onEngine(new Event('feega-engine'))
  if (!state.linked) return
  const now = Date.now()
  if (now - lastCheckpoints > 3000) { lastCheckpoints = now; engine({ kind: 'checkpoints' }) }
  if (now - lastSwipes > 10000) { lastSwipes = now; engine({ kind: 'swipes-list' }) }
  if (now - lastCloud > 30000) { lastCloud = now; engine({ kind: 'cloud-work', act: 'status' }) }
  if (now - lastGit > 15000) { lastGit = now; engine({ kind: 'git-refresh' }) }
  if (now - lastPr > 15000) { lastPr = now; engine({ kind: 'git-pr' }) }
  if (now - lastBranches > 15000) { lastBranches = now; engine({ kind: 'git-branches' }) }
  emit()
  syncImages()
}, 500)

setTimeout(() => { installSend(); emit() }, 60)
