const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const bit = (v) => (v ? '1' : '0')
const num = (n) => (Number.isFinite(Number(n)) ? String(Math.max(0, Math.floor(Number(n)))) : '0')
const say = (rows) => { globalThis.feegaSay?.('comments', rows) }
const COMMENT_ASK = 'Apply this review comment in the code, at the source below. Change only what it asks.'
const SNAP_PREFIX = 'snap '
const NOTE_MS = 1600
const POLL_MS = 15000

const store = {
  loaded: false,
  linked: false,
  enabled: false,
  comments: [],
  review: { status: 'open', revisions: [] },
  error: '',
  access: 'host',
  shareAvailable: false,
  chat: ''
}

let noteTimer = 0
let noteClear = 0
let rawSend = null
let wrapped = false

function accessOf(account) {
  if (!account || !account.visitor) return 'host'
  return account.visitor.kind === 'guest' ? 'guest' : 'visitor'
}

function targetOfSelector(selector) {
  const text = String(selector ?? '')
  if (!text.startsWith(SNAP_PREFIX)) return null
  try {
    const target = JSON.parse(text.slice(SNAP_PREFIX.length))
    return target && typeof target === 'object' ? target : null
  } catch {
    return null
  }
}

function targetLines(target) {
  const rect = target.rect ?? {}
  const x = Number(rect.x) || 0
  const y = Number(rect.y) || 0
  const w = Number(rect.w) || 0
  const h = Number(rect.h) || 0
  const area = w === 0 && h === 0 ? `point at x ${x}, y ${y}` : `x ${x}, y ${y}, ${w} × ${h}`
  return [`snapshot: ${target.label ?? ''} (${target.card ?? ''})`, `page: ${target.url ?? ''}`, `area: ${area} (page pixels)`]
}

function snapText(selector) {
  const target = targetOfSelector(selector)
  if (!target) return ''
  return [target.label ?? '', target.card ?? '', target.url ?? '', targetLines(target)[2]].map(clean).join(' · ')
}

function byTime(a, b) {
  return String(a?.createdAt ?? '').localeCompare(String(b?.createdAt ?? ''))
}

function rootsOf(showResolved) {
  return store.comments
    .filter((c) => c && (c.parentId ?? null) === null)
    .sort(byTime)
    .filter((c) => showResolved || (c.resolvedAt ?? null) === null)
}

function repliesOf(root) {
  return store.comments
    .filter((c) => c && c.parentId === root.id)
    .sort(byTime)
}

function findComment(id) {
  return store.comments.find((c) => c && String(c.id) === String(id)) ?? null
}

function timeOf(iso) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function placeOf(source) {
  return `${String(source.file ?? '')}:${source.line}:${source.col}`
}

function commentContext(comment, replies) {
  const snap = targetOfSelector(comment.selector)
  const lines = [
    'Feega comment',
    `author: ${comment.authorName}`,
    `comment: ${comment.body}`,
    ...replies.map((reply) => `reply from ${reply.authorName}: ${reply.body}`),
    `source: ${placeOf({ file: comment.sourceFile, line: comment.sourceLine, col: comment.sourceCol })}`,
    ...(snap ? targetLines(snap) : [`selector: ${comment.selector}`])
  ]
  return lines.join('\n')
}

function commentPrompt(comment, replies) {
  return [COMMENT_ASK, commentContext(comment, replies)].join('\n\n')
}

function commentRow(c) {
  return [
    'comment',
    clean(c.id),
    clean(c.authorName),
    clean(c.body),
    clean(c.selector),
    clean(c.sourceFile),
    num(c.sourceLine),
    num(c.sourceCol),
    clean(c.parentId ?? ''),
    clean(c.createdAt),
    clean(c.resolvedAt ?? ''),
    clean(c.resolvedBy ?? ''),
    clean(timeOf(c.createdAt)),
    clean(snapText(c.selector))
  ].join('\t')
}

function emit() {
  if (!store.loaded || !globalThis.feegaSay) return
  const review = store.review ?? { status: 'open', revisions: [] }
  const revisions = Array.isArray(review.revisions) ? review.revisions : []
  const latest = revisions.length > 0 ? revisions[revisions.length - 1] : null
  const rows = [
    ['info', bit(store.enabled), clean(store.access), bit(store.shareAvailable), clean(store.error)].join('\t'),
    ['review', clean(review.status ?? 'open'), num(revisions.length), num(latest?.number ?? 0)].join('\t')
  ]
  for (const verdict of latest?.verdicts ?? []) {
    rows.push(['verdict', clean(verdict.reviewerName), clean(verdict.verdict), clean(verdict.note ?? '')].join('\t'))
  }
  const comments = [...store.comments].filter(Boolean).sort(byTime)
  for (const comment of comments) rows.push(commentRow(comment))
  say(rows)
}

function flushCopy(id) {
  const comment = findComment(id)
  if (!comment) return
  const text = commentContext(comment, repliesOf(comment))
  try {
    navigator.clipboard?.writeText(text)
  } catch {}
  clearTimeout(noteTimer)
  noteTimer = setTimeout(() => say(['noteoff']), NOTE_MS)
}

function flushSend(id, next) {
  const comment = findComment(id)
  if (!comment) return
  const text = commentPrompt(comment, repliesOf(comment))
  const message = { kind: 'ai-send', text, context: null, images: [], ...(store.chat ? { chat: store.chat } : {}) }
  next(JSON.stringify(message))
}

function intercept(next, json) {
  let message = null
  try {
    message = typeof json === 'string' ? JSON.parse(json) : json
  } catch {
    message = null
  }
  if (message && message.kind === 'comments-ui') {
    setOpen(Boolean(message.open))
    return
  }
  if (message && message.kind === 'comments-copy') {
    flushCopy(String(message.id ?? ''))
    return
  }
  if (message && message.kind === 'comments-send') {
    setOpen(false)
    flushSend(String(message.id ?? ''), next)
    return
  }
  if (message && message.kind === 'comments-note') {
    clearTimeout(noteClear)
    noteClear = setTimeout(() => say(['noteoff']), NOTE_MS)
    return
  }
  if (message && message.kind === 'share-show') {
    say(['askoff'])
  }
  next(json)
}

function install() {
  if (wrapped || typeof globalThis.feegaSend !== 'function') return
  const next = globalThis.feegaSend
  wrapped = true
  globalThis.feegaSend = (json) => intercept(next, json)
}

function poll() {
  if (!store.loaded || !store.enabled || !store.linked) return
  globalThis.feegaSend?.(JSON.stringify({ kind: 'comments' }))
}

const uiStyle = document.createElement('style')
uiStyle.textContent = 'body.comments-open #access input { pointer-events: none !important }'
document.head.appendChild(uiStyle)

function setOpen(on) {
  document.body.classList.toggle('comments-open', on)
}

setInterval(poll, POLL_MS)
setTimeout(install, 30)

addEventListener('feega-engine', () => {
  store.linked = Boolean(globalThis.feegaEngine?.linked)
  install()
})

addEventListener('feega-message', (event) => {
  const message = event.detail
  if (!message || typeof message !== 'object') return
  if (message.kind === 'comments') {
    store.loaded = true
    store.enabled = Boolean(message.enabled)
    store.comments = Array.isArray(message.comments) ? message.comments : []
    if (message.review) store.review = message.review
    store.error = String(message.error ?? '')
    emit()
    return
  }
  if (message.kind === 'account') {
    store.access = accessOf(message)
    emit()
    return
  }
  if (message.kind === 'share') {
    store.shareAvailable = Boolean(message.available)
    emit()
    return
  }
  if (message.kind === 'ai-chat') {
    if (message.chat) store.chat = String(message.chat)
  }
})
