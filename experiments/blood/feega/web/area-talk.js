export {}

const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const enc = (s) => String(s ?? '').replace(/\\/g, '\\b').replace(/\r/g, '').replace(/\t/g, '\\t').replace(/\n/g, '\\n')
const flag = (b) => (b ? '1' : '0')
const num = (n) => (typeof n === 'number' && Number.isFinite(n) ? String(n) : '0')
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n))

const MB = 1024 * 1024
const MAX_IMAGE_BYTES = 5 * MB
const MAX_FILE_BYTES = 20 * MB
const LIMIT_IMAGES = 5
const LIMIT_FILES = 10
const PASTE_MIN_LINES = 10
const PASTE_MIN_CHARS = 800
const PASTE_MAX_CHARS = 100000
const PASTE_MAX_COUNT = 8
const IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
const ACCEPT_IMAGES = [...IMAGE_MIMES].join(',')
const BASE64_BYTES = 3 / 4
const BASE64_MARKER = ';base64,'
const PASTE_OPEN = '<<<pasted-text'
const PASTE_CLOSE = '<<<end-pasted-text>>>'
const PASTE_MARK = /<<<(?=(?:end-)?pasted-text)/g
const PASTE_BLOCK = /<<<pasted-text lines=\d+ kind=(?:text|code)>>>\n([\s\S]*?)\n<<<end-pasted-text>>>/g
const CODE_LINE = /[{};]\s*$|=>|^\s*(?:import|export|const|let|var|function|class|def|return|if|for|while|#include|\$ |npm |git |<\/?[a-zA-Z!])|^\s*[.#]?[\w-]+\s*\{|^\s*[\w.-]+\s*[:=]\s*\S/

const bytesOf = (data) => Math.floor(String(data ?? '').replace(/=+$/, '').length * BASE64_BYTES)
const mimeOfName = (name) => ({ png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' })[String(name ?? '').split('.').pop()?.toLowerCase() ?? ''] ?? ''

let linked = false
let inited = false
let openedChat = null
let currentChat = null
let reqN = 0
let rawSend = null
let wrapped = false
let takesImages = false
const mineReq = new Set()
const pendingAttach = []
const pendingPasted = []
let dictBefore = ''
let dictWaiting = false
let live = { text: '', final: false }
let dictState = 'unavailable'
let composer = null
let bloodInput = null
let composerObserved = null

const emit = (rows) => {
  if (rows.length > 0 && globalThis.feegaSay) globalThis.feegaSay('talk', rows)
}

const notice = (text) => emit([`notice\t${clean(text)}`])

const DOING = {
  feega_show: 'Showing you something', feega_top_bar: 'Changing the top bar', feega_point: 'Pointing at the page',
  feega_screenshot: 'Looking at the page', feega_context: 'Reading what you selected', feega_changes: 'Reading the edits',
  feega_check: 'Checking the page', feega_design: 'Reading the design of the project', feega_skill_read: 'Reading a skill',
  feega_git: 'Looking at the branch', feega_team: 'Talking to another agent', feega_swarm: 'Testing the pages',
  feega_review: 'Reviewing the change', feega_worktree: 'Opening another copy of the project',
  feega_delegate: 'Starting a background agent', feega_app_tools: 'Using a connected app', feega_penpot: 'Reading the Penpot file',
  feega_variant: 'Working on a variant', feega_view: 'Making the table', feega_props: 'Changing the component',
  feega_boards: 'Working on the board', feega_nav: 'Changing the navigation', feega_session: 'Checking the session',
  feega_edit: 'Checking where edits go', feega_tokens: 'Linking colours and text styles', feega_deploy: 'Changing the deploy script',
  feega_flow_save: 'Saving the flow', feega_routines: 'Setting up the routine', feega_plugin: 'Building the tool',
  feega_outbox: 'Writing a message for you', feega_memory: 'Using its memory', feega_template_start: 'Starting the app',
  feega_telegram: 'Writing to you on Telegram', ToolSearch: 'Getting the tools ready'
}
const FEEGA_NAME = /(?<![a-z])feega(_[a-z]+)+/g
const SENT_PROMPTS = [
  [/^Set up one-click \w+ deploys/, 'get this site ready to publish'],
  [/^The Feega Publish panel ran/, 'fix the publish that failed'],
  [/^Fix these problems:/, 'fix these problems'],
  [/^Apply this review comment/, 'apply this review comment'],
  [/^Map the main UI, MCP/, 'map the flows for AI agents'],
  [/^Map the main user flows/, 'map the flows of this app'],
  [/^Make me a new view/, 'make a new view'],
  [/^On \S+ the .+ is .+\. Make it .+, the same as the other pages/, 'make this the same as the other pages']
]
const OFFER = /\bAbout \S+ tokens\./
const SWITCHED = /^Switched to /
const READ_BY_OTHERS = /^This run read (.+)\. Feega now asks before/
const INTERRUPTED = 'This answer was interrupted'
const SHORT_MAX = 140
const FIRST_SENTENCE = /^(.+?[.!?])(?:\s+|$)([\s\S]*)$/
const CHIP_WORDS = [[/^Heading \d$/, 'heading'], [/^(Paragraph|Text)$/, 'text'], [/^Icon$/, 'image'], [/^(List|List item|Navigation)$/, 'list']]

const doingOf = (title) => DOING[(String(title ?? '').match(FEEGA_NAME) ?? []).find((name) => name in DOING) ?? title] ?? ''

const askedAction = (tool) => {
  const diffs = tool.diffs ?? []
  if (diffs.length > 0) {
    const names = diffs.map((diff) => diff.path.split('/').at(-1))
    return { title: names.length === 1 ? `change ${names[0]}` : `change ${names.length} files`, quiet: diffs.map((diff) => diff.path).join(', ') }
  }
  const said = String(tool.title ?? '')
  const title = doingOf(said).toLowerCase() || said.charAt(0).toLowerCase() + said.slice(1)
  const quiet = tool.command ?? tool.paths?.join(', ') ?? ''
  return { title, quiet: quiet === title ? '' : quiet }
}

const noteWords = (text) => {
  if (SWITCHED.test(text) || OFFER.test(text)) return ''
  const read = READ_BY_OTHERS.exec(text)
  if (!read) return text
  const where = /GitHub/.test(read[1]) ? 'on GitHub' : `in ${read[1]}`
  return `Feego read text written by others ${where}, so it will ask before sending anything`
}

const noteRows = (text, cutOff) => {
  const words = noteWords(String(text ?? ''))
  return words ? [`item\tnote\t${enc(words)}\t${flag(cutOff)}`] : []
}

const errorRow = (text) => {
  const lines = String(text ?? '').trim().split('\n')
  const sentence = lines[0].match(FIRST_SENTENCE)
  const first = sentence ? sentence[1] : lines[0]
  const more = [sentence?.[2] ?? '', lines.slice(1).join('\n').trim()].filter(Boolean).join('\n')
  const long = first.length > SHORT_MAX
  const short = long ? `${first.slice(0, SHORT_MAX)}…` : first
  const details = long ? String(text).trim() : more
  const interrupted = text === INTERRUPTED
  return `item\terror\t${enc(short)}\t${enc(details)}\t${flag(interrupted)}\t${flag(interrupted)}`
}

const chipWords = (chip) => {
  if (chip.name === 'Page') return chip.place.replace(/[?#].*$/, '').replace(/^\/+|\/+$/g, '').split('/').join(' / ') || 'home'
  if (/^\d+ elements$/.test(chip.name)) return chip.name
  return CHIP_WORDS.find(([test]) => test.test(chip.name))?.[1] ?? chip.name.toLowerCase()
}

const connectsAt = (items) => {
  const cards = new Map()
  let waiting = []
  items.forEach((item, at) => {
    if (item.kind === 'user' && item.connect) waiting.push({ at, connect: item.connect, byFeega: item.origin === 'feega' })
    if (item.kind === 'agent' && waiting.length) {
      const answered = waiting.filter((task) => task.byFeega).flatMap((task) => task.connect)
      if (answered.length) cards.set(at, answered)
      waiting = []
    }
  })
  for (const task of waiting) cards.set(task.at, task.connect)
  return cards
}

const chatRows = (items) => {
  const cards = connectsAt(items)
  if (cards.size > 0) rawSend?.(JSON.stringify({ kind: 'apps-list', filter: { search: '', category: 'all' } }))
  return items.flatMap((item, at) => [...itemRows(item), ...(cards.get(at) ?? []).map((app) => `item\tconnect\t${clean(app.toolkit)}\t${enc(app.label)}`)])
}

const userRows = (item) => {
  if (item.origin === 'feega') return ['item\tfeega']
  const chip = chipOf(item.context)
  const { words, pasted } = splitPaste(item.text)
  const prompt = SENT_PROMPTS.find(([test]) => test.test(item.text ?? ''))
  const rows = [`item\tuser\t${enc(prompt ? prompt[1] : words)}\t${chip ? enc(chipWords(chip)) : ''}\t\t${(item.images ?? []).length}`]
  if (prompt) return [...rows, `sent\t${enc(item.text)}`]
  for (const one of pasted) rows.push(`pasted\t${enc(one.first)}\t${one.lines}\t${clean(one.kind)}`)
  return rows
}

const chipOf = (ctx) => {
  if (!ctx) return null
  const proposal = /^Proposal: (.+)$/m.exec(ctx)
  if (proposal) return { name: 'Proposal', place: proposal[1] }
  const board = /^Board: (.+) \(.+\)$/m.exec(ctx)
  if (board) return { name: 'Board', place: board[1] }
  const many = /^Feega selection: (\d+ elements)/.exec(ctx)
  if (many) return { name: many[1], place: '' }
  const source = /^source: (.+?):(\d+):\d+$/m.exec(ctx)
  const selector = /^selector: (.+)$/m.exec(ctx)
  if (source) {
    const tag = (selector?.[1]?.split('.')[0]) ?? ''
    const names = { h1: 'Heading 1', h2: 'Heading 2', h3: 'Heading 3', h4: 'Heading 4', h5: 'Heading 5', h6: 'Heading 6', p: 'Paragraph', span: 'Text', button: 'Button', a: 'Link', img: 'Image', svg: 'Icon', ul: 'List', ol: 'List', li: 'List item', nav: 'Navigation' }
    return { name: names[tag] ?? 'Element', place: `${source[1].split('/').pop()}:${source[2]}` }
  }
  const focused = /^focused component: (.+?) \((.+?):(\d+):\d+\)$/m.exec(ctx)
  if (focused) return { name: focused[1], place: `${focused[2].split('/').pop()}:${focused[3]}` }
  const route = /^page: (.+)$/m.exec(ctx)
  if (route) return { name: 'Page', place: route[1] }
  return null
}

const splitPaste = (text) => {
  const pasted = []
  const re = new RegExp(PASTE_BLOCK.source, 'g')
  const words = String(text ?? '').replace(re, (_, body) => {
    const all = body.split('\n')
    const first = (all.find((line) => line.trim()) ?? '').trim().slice(0, 60)
    pasted.push({ first, lines: all.length, kind: pasteKind(all) })
    return ''
  }).trim()
  return { words, pasted }
}

const pasteKind = (lines) => {
  const filled = lines.filter((line) => line.trim() !== '')
  const code = filled.filter((line) => CODE_LINE.test(line))
  return filled.length > 0 && code.length / filled.length >= 0.4 ? 'code' : 'text'
}

const pasteSummary = (text) => {
  const lines = String(text ?? '').split('\n')
  const first = ((lines.find((line) => line.trim()) ?? '').trim())
  return { first: first.length > 60 ? `${first.slice(0, 60).trimEnd()}…` : first, lines: lines.length, kind: pasteKind(lines) }
}

const composed = (question, pasted) => [question, ...pasted.map((text) => {
  const view = pasteSummary(text)
  return `${PASTE_OPEN} lines=${view.lines} kind=${view.kind}>>>\n${text.replace(PASTE_MARK, '<<\u200b<')}\n${PASTE_CLOSE}`
})].filter((part) => part !== '').join('\n\n')

const lineDiff = (before, after) => {
  const next = String(after ?? '').split('\n')
  const added = (lines) => lines.map((text) => ({ kind: 'added', text }))
  if (before === null || before === undefined) return added(next)
  const prev = String(before).split('\n')
  let head = 0
  while (head < prev.length && head < next.length && prev[head] === next[head]) head++
  let tail = 0
  while (tail < prev.length - head && tail < next.length - head && prev[prev.length - 1 - tail] === next[next.length - 1 - tail]) tail++
  const same = (lines) => lines.map((text) => ({ kind: 'same', text }))
  return [
    ...same(prev.slice(0, head)),
    ...prev.slice(head, prev.length - tail).map((text) => ({ kind: 'removed', text })),
    ...next.slice(head, next.length - tail).map((text) => ({ kind: 'added', text })),
    ...same(prev.slice(prev.length - tail))
  ]
}

const pathsOf = (tool) => (tool?.diffs ?? []).map((diff) => clean(diff.path)).filter(Boolean).join(' | ')

const diffRows = (tag, owner, diffs) => {
  const rows = []
  for (const diff of diffs ?? []) {
    rows.push(`${tag}\t${clean(owner)}\t${enc(diff.path)}`)
    for (const row of lineDiff(diff.before ?? null, diff.after ?? '')) rows.push(`${tag}l\t${clean(owner)}\t${row.kind}\t${enc(row.text)}`)
  }
  return rows
}

const toolRow = (tool) => `item\ttool\t${clean(tool.id)}\t${enc(doingOf(tool.title) || tool.title)}\t${clean(tool.kind)}\t${clean(tool.status)}\t${enc(tool.command ?? '')}\t${pathsOf(tool)}\t${(tool.images ?? []).length}\t${enc(tool.subagent ?? '')}\t${clean(tool.parent ?? '')}\t${enc(doingOf(tool.title))}`

const toolRows = (tool) => [toolRow(tool), ...diffRows('tdiff', tool.id, tool.diffs)]

const permissionRows = (id, tool, options, reason) => {
  const own = tool ?? {}
  const asked = askedAction(own)
  const rows = [`item\tpermission\t${clean(id)}\t${clean(own.id)}\t${enc(asked.title)}\t${clean(own.kind)}\t${clean(own.status)}\t${enc(asked.quiet)}\t${pathsOf(own)}\t${enc(reason ?? '')}`]
  for (const option of options ?? []) rows.push(`option\t${clean(option.id)}\t${enc(option.name)}\t${flag(option.allows)}`)
  rows.push(...diffRows('pdiff', id, own.diffs))
  return rows
}

const itemRows = (item) => {
  if (!item || typeof item !== 'object') return []
  if (item.kind === 'user') return userRows(item)
  if (item.kind === 'agent') return OFFER.test(item.text ?? '') ? [] : [`item\tagent\t${enc(item.text)}`]
  if (item.kind === 'thought') return [`item\tthought\t${enc(item.text)}`]
  if (item.kind === 'note') return noteRows(item.text, item.cutOff)
  if (item.kind === 'error') return [errorRow(item.text)]
  if (item.kind === 'tool') return toolRows(item.tool ?? {})
  if (item.kind === 'plan') {
    const rows = ['item\tplan']
    for (const entry of item.entries ?? []) rows.push(`planentry\t${clean(entry.status)}\t${enc(entry.content)}`)
    return rows
  }
  if (item.kind === 'permission') return permissionRows(item.id, item.tool, item.options, item.reason)
  if (item.kind === 'peer') return [`item\tpeer\t${enc(item.from?.name ?? item.from?.slug ?? '')}\t${clean(item.peer)}\t${enc(item.text)}`]
  return []
}

const configRows = (configs) => {
  const list = configs ?? []
  const rows = [`configs\t${list.length}`]
  for (const config of list) {
    rows.push(`config\t${clean(config.id)}\t${clean(config.name)}\t${clean(config.category)}\t${clean(config.current)}`)
    for (const value of config.values ?? []) rows.push(`cvalue\t${clean(value.id)}\t${enc(value.name)}\t${enc(value.description ?? '')}`)
  }
  return rows
}

const modeRows = (modes, current) => {
  const list = modes ?? []
  const rows = [`modes\t${clean(current)}\t${list.length}`]
  for (const mode of list) rows.push(`mode\t${clean(mode.id)}\t${clean(mode.name)}\t${clean(mode.description)}`)
  return rows
}

const queueRows = (queue) => {
  const list = queue ?? []
  const rows = [`queue\t${list.length}`]
  for (const one of list) rows.push(`queued\t${clean(one.id)}\t${enc(one.text)}\t${one.images ?? 0}\t${one.files ?? 0}\t${flag(one.atNextStep)}`)
  return rows
}

const upgradeRow = (upgrade) => `upgrade\t${clean(upgrade?.phase ?? 'none')}\t${clean(upgrade?.to?.name ?? '')}\t${clean(upgrade?.reason ?? '')}`

const branchRows = (view) => {
  const branches = (view?.branches ?? []).map((row) => ({ name: clean(row.name), current: Boolean(row.current) }))
  const trees = (view?.worktrees ?? []).map((tree) => ({ path: clean(tree.path), branch: clean(tree.branch ?? tree.name ?? ''), current: Boolean(tree.current) }))
  const rows = [`branches\t${branches.length}`]
  for (const row of branches) rows.push(`branchrow\t${enc(row.name)}\t${flag(row.current)}`)
  for (const tree of trees) rows.push(`worktreerow\t${enc(tree.path)}\t${enc(tree.branch)}\t${flag(tree.current)}`)
  return rows
}

const treeRows = (view) => {
  const trees = (view?.trees ?? []).map((row) => ({ branch: clean(row.branch), path: clean(row.path ?? ''), current: Boolean(row.current), running: Boolean(row.running) }))
  const rows = [`trees\t${trees.length}`]
  for (const row of trees) rows.push(`treerow\t${enc(row.branch)}\t${enc(row.path)}\t${flag(row.current)}\t${flag(row.running)}`)
  return rows
}

const refreshChats = () => rawSend?.(JSON.stringify({ kind: 'ai-list' }))

const openChat = (chat, request) => {
  const message = { kind: 'ai-open', chat }
  if (request) {
    message.request = request
    mineReq.add(request)
  }
  rawSend(JSON.stringify(message))
  openedChat = chat
  currentChat = chat
}

const asks = (m) => {
  const policies = { every: 'ask', big: 'edits', never: 'auto', plan: 'ask' }
  const policy = policies[m.choice]
  if (policy) rawSend(JSON.stringify({ kind: 'ai-policy', policy }))
  if (m.mode) {
    const mode = { kind: 'ai-mode', id: m.mode }
    if (m.chat) mode.chat = m.chat
    rawSend(JSON.stringify(mode))
  }
}

const addPasted = (text) => {
  if (text.length > PASTE_MAX_CHARS) {
    notice(`That text is ${text.length.toLocaleString('en-US')} characters. Pasted text can be up to ${PASTE_MAX_CHARS.toLocaleString('en-US')}. Attach it as a file instead.`)
    return false
  }
  if (pendingPasted.length >= PASTE_MAX_COUNT) {
    notice(`A message takes up to ${PASTE_MAX_COUNT} pasted texts.`)
    return false
  }
  pendingPasted.push(text)
  const view = pasteSummary(text)
  emit([`pastechip\t${enc(view.first)}\t${view.lines}\t${view.kind}`])
  return true
}

const kindOf = (file) => {
  const mime = file.type || mimeOfName(file.name)
  if (IMAGE_MIMES.has(mime)) return 'picture'
  const ext = String(file.name ?? '').split('.').pop()?.toLowerCase() ?? ''
  if (['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext)) return 'picture'
  return 'file'
}

const admit = (file) => {
  const kind = kindOf(file)
  const size = file.size ?? 0
  if (kind === 'picture' && !takesImages) return `${file.name} left out: this agent can't read images`
  if (kind === 'picture' && size > MAX_IMAGE_BYTES) return `"${file.name}" is ${(size / MB).toFixed(1)} MB. Images can be up to ${MAX_IMAGE_BYTES / MB} MB.`
  if (kind === 'file' && size > MAX_FILE_BYTES) return `"${file.name}" is ${(size / MB).toFixed(1)} MB. Files can be up to ${MAX_FILE_BYTES / MB} MB.`
  if (kind === 'picture' && pendingAttach.filter((one) => one.kind === 'picture').length >= LIMIT_IMAGES) return `${file.name} left out: a message takes up to ${LIMIT_IMAGES} images`
  if (pendingAttach.length >= LIMIT_FILES) return `${file.name} left out: a message takes up to ${LIMIT_FILES} attachments`
  return ''
}

const readBase64 = (file) => new Promise((resolve) => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result).split(BASE64_MARKER)[1] ?? '')
  reader.onerror = () => resolve(null)
  reader.readAsDataURL(file)
})

const addFiles = async (files, picturesOnly) => {
  for (const file of files) {
    const kind = picturesOnly ? 'picture' : kindOf(file)
    const wrapped = kind === 'picture' && file.type === '' ? new File([file], file.name, { type: mimeOfName(file.name) }) : file
    const refusal = admit(wrapped)
    if (refusal) { notice(refusal); continue }
    const data = await readBase64(wrapped)
    if (data === null) { notice(`${file.name} couldn't be read.`); continue }
    const mimeType = wrapped.type || mimeOfName(wrapped.name)
    pendingAttach.push({ kind, name: clean(file.name), mimeType, data })
    emit([`attach\t${kind}\t${enc(clean(file.name))}\t${file.size ?? bytesOf(data)}`])
  }
}

const openPicker = (what) => {
  const input = document.createElement('input')
  input.type = 'file'
  input.multiple = true
  input.accept = what === 'image' ? ACCEPT_IMAGES : what === 'file' ? '' : ACCEPT_IMAGES
  input.style.cssText = 'position:fixed;left:-9999px;top:-9999px'
  const done = (files) => {
    input.remove()
    if (files.length > 0) void addFiles(files, what === 'image')
  }
  input.addEventListener('cancel', () => input.remove())
  input.addEventListener('change', () => done([...(input.files ?? [])]))
  document.body.append(input)
  input.click()
}

const removeAttach = (at) => {
  const n = Number(at)
  if (Number.isInteger(n) && n >= 0 && n < pendingAttach.length) pendingAttach.splice(n, 1)
}

const removePaste = (at) => {
  const n = Number(at)
  if (Number.isInteger(n) && n >= 0 && n < pendingPasted.length) pendingPasted.splice(n, 1)
}

const clearDraft = () => {
  if (!composer) return
  composer.value = ''
  composerObserved = ''
}

const withDictated = (before, spoken) => {
  if (!spoken) return before
  if (!before || /\s$/.test(before)) return before + spoken
  return `${before} ${spoken}`
}

const syncComposer = (text) => {
  if (!composer) return
  composer.value = text
  composerObserved = text
}

const setDraft = (text) => {
  syncComposer(text)
  emit([`draft\t${enc(text)}`])
}

const hideBloodInput = () => {
  if (!composer) return
  const inputs = document.querySelectorAll('#access input')
  for (const input of inputs) {
    if (input.placeholder === 'ask Feego' || input.placeholder === 'Message') {
      input.style.opacity = '0'
      input.style.pointerEvents = 'none'
      input.tabIndex = -1
      input.setAttribute('aria-hidden', 'true')
    }
  }
}

const sendComposer = () => {
  hideBloodInput()
  const inputs = [...document.querySelectorAll('#access input')]
  const input = inputs.find((one) => one.placeholder === 'ask Feego' || one.placeholder === 'Message')
  if (!input) return
  input.focus({ preventScroll: true })
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }))
  composer?.focus({ preventScroll: true })
}

const pasteInto = (event) => {
  const copied = [...(event.clipboardData?.files ?? [])]
  if (copied.length > 0) {
    event.preventDefault()
    void addFiles(copied, false)
    return
  }
  const text = event.clipboardData?.getData('text/plain') ?? ''
  if (!text) return
  const lines = text.split('\n').length
  if (event.shiftKey || !(text.length >= PASTE_MIN_CHARS || lines >= PASTE_MIN_LINES)) return
  event.preventDefault()
  addPasted(text)
}

const installComposer = () => {
  if (composer || !document.body) return
  const style = document.createElement('style')
  style.id = 'talk-composer-style'
  style.textContent = '#access input[placeholder="ask Feego"] { opacity:0 !important; pointer-events:none !important; } #talk-composer { position:fixed; z-index:20; box-sizing:border-box; margin:0; padding:0; border:0; outline:none; resize:none; overflow-y:auto; background:transparent; color:#F1EFE9; caret-color:#F1EFE9; font:400 13.5px/20px "Feega Layout",system-ui,sans-serif; letter-spacing:0; } #talk-composer::placeholder { color:#8B877F; opacity:1; }'
  document.head.append(style)
  const ta = document.createElement('textarea')
  ta.id = 'talk-composer'
  ta.rows = 1
  ta.placeholder = 'ask Feego'
  ta.setAttribute('aria-label', 'Message')
  ta.spellcheck = false
  ta.style.display = 'none'
  ta.addEventListener('input', () => {
    composerObserved = ta.value
    emit([`draft\t${enc(ta.value)}`])
  })
  ta.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault()
      event.stopPropagation()
      sendComposer()
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      emit(['escape'])
    }
  })
  ta.addEventListener('paste', pasteInto)
  ta.addEventListener('drop', (event) => {
    const files = [...(event.dataTransfer?.files ?? [])]
    if (files.length === 0) return
    event.preventDefault()
    void addFiles(files, false)
  })
  document.body.append(ta)
  composer = ta
  let last = ''
  const sync = () => {
    if (globalThis.feegaCalm?.moving()) {
      requestAnimationFrame(sync)
      return
    }
    const input = document.querySelector('#access input')
    const visible = input && input.offsetParent !== null && input.placeholder === 'ask Feego'
    if (!input || !visible) {
      if (ta.style.display !== 'none') ta.style.display = 'none'
      requestAnimationFrame(sync)
      return
    }
    bloodInput = input
    const r = input.getBoundingClientRect()
    const key = `${r.left},${r.top},${r.width},${r.height}`
    if (key !== last) {
      last = key
      ta.style.left = `${r.left}px`
      ta.style.top = `${r.top}px`
      ta.style.width = `${r.width}px`
      ta.style.height = `${r.height}px`
    }
    if (ta.style.display === 'none') ta.style.display = 'block'
    if (composerObserved !== ta.value) syncComposer(composerObserved)
    hideBloodInput()
    requestAnimationFrame(sync)
  }
  requestAnimationFrame(sync)
}

const wrap = () => {
  if (wrapped || !globalThis.feegaSend) return
  rawSend = globalThis.feegaSend
  globalThis.feegaSend = (json) => {
    let m
    try { m = JSON.parse(json) } catch { return rawSend(json) }
    if (m && m.kind === 'talk-asks') return asks(m)
    if (m && m.kind === 'talk-pick') {
      if (m.what === 'screenshot') notice('screenshot needs the native capture, not connected in this build')
      else openPicker(m.what === 'image' ? 'image' : 'file')
      return
    }
    if (m && m.kind === 'talk-remove-attach') { removeAttach(m.at); return }
    if (m && m.kind === 'talk-remove-paste') { removePaste(m.at); return }
    if (m && m.kind === 'talk-branches') {
      rawSend(JSON.stringify({ kind: 'git-branches' }))
      rawSend(JSON.stringify({ kind: 'trees' }))
      return
    }
    if (m && m.kind === 'talk-chats') { refreshChats(); return }
    if (m && m.kind === 'talk-dict') {
      if (m.what === 'start') {
        dictBefore = composer?.value ?? ''
        dictWaiting = true
        live = { text: '', final: false }
        rawSend(JSON.stringify({ kind: 'dictate-start' }))
      } else {
        dictWaiting = false
        rawSend(JSON.stringify({ kind: 'dictate-stop' }))
      }
      return
    }
    if (m && m.kind === 'talk-draft') { syncComposer(String(m.text ?? '')); return }
    if (m && m.kind === 'ai-open' && !m.request) {
      m.request = `talk-${++reqN}`
      mineReq.add(m.request)
      return rawSend(JSON.stringify(m))
    }
    if (m && m.kind === 'ai-send') {
      if (pendingPasted.length > 0) m.text = composed(String(m.text ?? ''), pendingPasted)
      const pictures = pendingAttach.filter((one) => one.kind === 'picture').map((one) => ({ mimeType: one.mimeType, data: one.data }))
      const files = pendingAttach.filter((one) => one.kind === 'file').map((one) => ({ name: one.name, data: one.data }))
      m.images = pictures
      if (files.length > 0) m.files = files
      pendingAttach.length = 0
      pendingPasted.length = 0
      clearDraft()
      const chip = chipOf(m.context)
      if (chip) emit([`chip\t${enc(chipWords(chip))}`])
      return rawSend(JSON.stringify(m))
    }
    rawSend(json)
  }
  wrapped = true
}

const init = () => {
  if (inited || !rawSend) return
  inited = true
  rawSend(JSON.stringify({ kind: 'ai-list' }))
  rawSend(JSON.stringify({ kind: 'agent-defs-list' }))
  rawSend(JSON.stringify({ kind: 'dictate-probe' }))
  rawSend(JSON.stringify({ kind: 'settings-list' }))
}

const setTakesImages = (value) => {
  if (typeof value === 'boolean') takesImages = value
}

const dictHeard = (m) => {
  if (m.state !== undefined) dictState = clean(m.state)
  emit([`dict\t${dictState}\t${clean(m.notice ?? '')}`])
  if (m.state === 'preparing') live = { text: '', final: false }
  if (m.final && m.text !== undefined) live = { text: String(m.text), final: true }
  if (dictWaiting && live.text) {
    dictWaiting = !live.final
    setDraft(withDictated(dictBefore, live.text))
  }
  if (!['preparing', 'listening', 'transcribing'].includes(dictState)) dictWaiting = false
}

const hear = (m) => {
  if (!m || typeof m !== 'object') return
  const kind = m.kind
  if (kind === 'ai-agents') {
    const list = m.agents ?? []
    const rows = [`agents\t${list.length}`]
    for (const agent of list) rows.push(`agent\t${clean(agent.id)}\t${clean(agent.label)}\t${flag(agent.installed)}\t${clean(agent.install)}\t${flag(agent.adapter)}`)
    return emit(rows)
  }
  if (kind === 'agent-defs') {
    const list = m.agents ?? []
    const rows = [`defs\t${list.length}`]
    for (const def of list) rows.push(`def\t${clean(def.slug)}\t${clean(def.name)}\t${clean(def.role)}\t${clean(def.provider)}`)
    return emit(rows)
  }
  if (kind === 'ai-chats') {
    const list = m.chats ?? []
    const rows = [`chats\t${clean(m.active)}`]
    for (const chat of list) rows.push(`chat\t${clean(chat.id)}\t${clean(chat.agent)}\t${clean(chat.slug)}\t${enc(chat.title)}\t${enc(chat.last ?? '')}\t${num(chat.updatedAt)}\t${flag(chat.running)}\t${flag(chat.waiting)}\t${num(chat.queued)}`)
    emit(rows)
    const active = clean(m.active)
    if (active && openedChat === null) openChat(active, `talk-${++reqN}`)
    return
  }
  if (kind === 'ai-chat') {
    if (m.request) {
      if (!mineReq.has(m.request)) return
      mineReq.delete(m.request)
    }
    if (m.chat) currentChat = m.chat
    openedChat = m.chat ?? openedChat
    setTakesImages(m.images)
    const usage = m.usage ?? null
    const rows = [`snapshot\t${clean(m.chat)}\t${clean(m.agent)}\t${clean(m.state)}\t${clean(m.mode)}\t${flag(m.images)}\t${flag((m.configs ?? []).length > 0)}\t${flag(usage !== null)}\t${usage ? num(usage.used) : '0'}\t${usage ? num(usage.size) : '0'}\t${clean(m.upgrade?.phase ?? 'none')}\t${clean(m.upgrade?.to?.name ?? '')}\t${clean(m.upgrade?.reason ?? '')}`]
    for (const mode of m.modes ?? []) rows.push(`mode\t${clean(mode.id)}\t${clean(mode.name)}\t${clean(mode.description)}`)
    rows.push(...configRows(m.configs))
    rows.push(...chatRows(m.items ?? []))
    rows.push(...queueRows(m.queue))
    return emit(rows)
  }
  if (kind === 'ai-state') {
    setTakesImages(m.images)
    if (m.chat && currentChat && m.chat !== currentChat) return
    return emit([`state\t${clean(m.state)}\t${clean(m.agent ?? '')}\t${m.images === undefined ? '' : flag(m.images)}\t${clean(m.chat ?? '')}`])
  }
  if (kind === 'ai-event') {
    if (m.chat && currentChat && m.chat !== currentChat) return
    const event = m.event
    if (!event || typeof event !== 'object') return
    if (event.kind === 'text') return emit([`item\tagent\t${enc(event.text)}`])
    if (event.kind === 'thought') return emit([`item\tthought\t${enc(event.text)}`])
    if (event.kind === 'notice') return emit(noteRows(event.text, event.cutOff))
    if (event.kind === 'tool') return emit(toolRows(event.tool ?? {}))
    if (event.kind === 'plan') {
      const rows = ['item\tplan']
      for (const entry of event.entries ?? []) rows.push(`planentry\t${clean(entry.status)}\t${enc(entry.content)}`)
      return emit(rows)
    }
    if (event.kind === 'permission') return emit(permissionRows(event.id, event.tool, event.options, event.reason))
    if (event.kind === 'modes') return emit(modeRows(event.available, event.current))
    if (event.kind === 'config') return emit(configRows(event.options))
    if (event.kind === 'usage') return emit([`usage\t${num(event.used)}\t${num(event.size)}`])
    if (event.kind === 'failed') return emit([errorRow(event.reason)])
    if (event.kind === 'done') return emit([`done\t${clean(event.reason)}`])
    return
  }
  if (kind === 'ai-queue') {
    if (m.chat && currentChat && m.chat !== currentChat) return
    return emit(queueRows(m.queue))
  }
  if (kind === 'ai-upgrade') {
    if (m.chat && currentChat && m.chat !== currentChat) return
    return emit([upgradeRow(m.upgrade)])
  }
  if (kind === 'connected-apps') return emit([`linked\t${(m.view?.toolkits ?? []).filter((one) => one.connected).map((one) => clean(one.slug)).join('|')}`])
  if (kind === 'ai-policy') return emit([`policy\t${clean(m.policy)}`])
  if (kind === 'ai-credits') {
    const credits = m.credits
    if (!credits) return emit(['credits\t0\t0\t0\t'])
    return emit([`credits\t1\t${num(credits.balance)}\t${flag(credits.enabled)}\t${clean(credits.buyUrl ?? '')}`])
  }
  if (kind === 'ai-image-picked') return emit([`picked\t${clean(m.name)}\t${clean((m.data ?? '').length)}`])
  if (kind === 'skill-proposals') {
    const skills = m.skills ?? []
    const rows = [`skills\t${skills.length}`]
    for (const skill of skills) rows.push(`skill\t${enc(skill.name)}\t${enc(skill.description ?? '')}`)
    return emit(rows)
  }
  if (kind === 'settings') {
    const detail = m.values?.['feegaInspect.chatDetail']
    if (typeof detail === 'string') return emit([`detail\t${clean(detail)}`])
    return
  }
  if (kind === 'git-branches') return emit(branchRows(m.view))
  if (kind === 'trees') return emit(treeRows(m.view))
  if (kind === 'partial') {
    live = { text: String(m.text ?? ''), final: false }
    if (dictWaiting && live.text) setDraft(withDictated(dictBefore, live.text))
    return
  }
  if (kind === 'dictation') return dictHeard(m)
  if (kind === 'show-chat') {
    if (m.chat) openChat(m.chat, `talk-${++reqN}`)
    return
  }
  if (kind === 'message-refused') return emit([errorRow(m.reason ?? 'the message was refused')])
}

addEventListener('feega-message', (event) => hear(event.detail))

addEventListener('feega-engine', () => {
  wrap()
  const up = Boolean(globalThis.feegaEngine?.linked)
  if (up !== linked) {
    linked = up
    if (!up) {
      inited = false
      openedChat = null
      currentChat = null
      mineReq.clear()
    } else {
      inited = false
      openedChat = null
      currentChat = null
    }
  }
  if (up) init()
  emit([`link\t${flag(up)}`])
})

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', installComposer)
  else installComposer()
}

setTimeout(() => { wrap() }, 200)
