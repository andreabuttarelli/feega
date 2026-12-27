export {}

const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const plain = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ')
const say = (rows) => { globalThis.feegaSay?.('rail', rows) }

const ROW_CONTENT = 230
const ROW_GAP = 10
const VALUE_MAX = 103.5
const ICON = 16
const FIELD_W = 139
const EMAIL_MAX = 194
const TEAM_VALUE_MAX = 103.5
const CHECK_W = 16

const ADVANCE = [246, 288, 468, 725, 654, 873, 718, 265, 308, 308, 490, 606, 202, 477, 202, 455, 659, 507, 584, 636, 641, 631, 641, 596, 627, 642, 225, 225, 606, 606, 606, 586, 998, 735, 744, 746, 781, 715, 652, 775, 816, 310, 647, 742, 606, 957, 837, 770, 717, 770, 753, 674, 656, 800, 735, 936, 674, 690, 719, 357, 455, 358, 516, 377, 332, 613, 665, 593, 663, 601, 326, 635, 646, 275, 275, 607, 274, 977, 646, 629, 665, 663, 381, 558, 314, 640, 550, 788, 518, 521, 538, 356, 449, 356, 606]
const WEIGHT = { 400: 1, 500: 1.03, 600: 1.06, 700: 1.08 }

function leadByte(cp) {
  if (cp < 0x80) return cp
  if (cp < 0x800) return 0xc0 | (cp >> 6)
  if (cp < 0x10000) return 0xe0 | (cp >> 12)
  return 0xf0 | (cp >> 18)
}

function advance(ch, weight) {
  const b = leadByte(ch.codePointAt(0))
  let base
  if (b >= 32 && b < 127) base = ADVANCE[b - 32] / 1000
  else if (b >= 0xe3) base = 1
  else base = 0.62
  return base * (WEIGHT[weight] ?? 1)
}

function width(text, size = 13, weight = 400) {
  let total = 0
  for (const ch of String(text ?? '')) total += advance(ch, weight) * size
  return total
}

const measure = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null

function actualWidth(text, size = 13, weight = 400) {
  if (!measure) return 0
  measure.font = `${weight} ${size}px "Feega Layout"`
  return measure.measureText(String(text ?? '')).width
}

function span(text, size = 13, weight = 400) {
  return Math.max(width(text, size, weight), actualWidth(text, size, weight))
}

function padBox(text, size = 13, weight = 400) {
  const s = String(text ?? '')
  const act = actualWidth(s, size, weight)
  if (act <= width(s, size, weight) + 0.05) return s
  let out = s
  while (width(out, size, weight) < act) out += ' '
  return out
}

function fit(text, max, size = 13, weight = 400) {
  const s = String(text ?? '')
  if (span(s, size, weight) <= max) return s
  let out = ''
  for (const ch of s) {
    if (span(out + ch + '…', size, weight) > max) break
    out += ch
  }
  return `${out.trimEnd()}…`
}

const QR_LINK = 'https://www.feega.app/download/mobile/apple'
const QR_BITS = [
  '111111100001100010110101001111111',
  '100000100010100110100100101000001',
  '101110101000101100000111001011101',
  '101110101100100100100100101011101',
  '101110101101001111001110001011101',
  '100000101101101001010111101000001',
  '111111101010101010101010101111111',
  '000000001000100010011111000000000',
  '101111100111010001011011101111100',
  '110110001100110011111001001101101',
  '001000101101111111000010100010110',
  '011011010111110011100001010011111',
  '000000101101101010001111110111011',
  '101101000010110100100100111000111',
  '100110110011111110001110011010010',
  '110110010111010100100110011011100',
  '101011111110101101001010110110001',
  '000010010111111010111101111101101',
  '000011100110010100101100000110110',
  '111000011101000110000111000111110',
  '101100100101011000100100110111011',
  '101001011010100111001111011100001',
  '100101111111000001010010110001110',
  '101111001000100010011110011001111',
  '101000100000100001010011111110001',
  '000000001010011011011001100010101',
  '111111100010101101000011101010110',
  '100000101001010011111001100011111',
  '101110101101001010011110111111011',
  '101110101110110100100101010011001',
  '101110101000001111001101111100100',
  '100000100011001100000110000011100',
  '111111101000101101000001100100010',
]

const SHORTCUTS = [
  ['Switch project', '⇧⌘O'],
  ['Hide the side rail', '⌘.'],
  ['Settings', '⌘,'],
  ['Undo', '⌘Z'],
  ['Redo', '⇧⌘Z'],
  ['Close the tab', '⌘W'],
  ['Reopen the tab', '⇧⌘T'],
  ['Hide the right bar', '⌘\\'],
]

const LINKS = {
  docs: 'https://docs.feega.app/integrations/inspect/',
  changelog: 'https://feega.app/changelog',
  issues: 'https://github.com/andreabuttarelli/feega/issues/new',
  discord: 'https://discord.gg/PUp37DG6vr',
}


const BROWSER_LABEL = { chrome: 'Chrome', safari: 'Safari', firefox: 'Firefox', brave: 'Brave', edge: 'Edge', arc: 'Arc', opera: 'Opera', vivaldi: 'Vivaldi', chromium: 'Chromium' }

const PROBLEM_TEXT = {
  'no-cookies': 'No cookie file found for that browser.',
  'keychain-refused': 'macOS did not share the browser key. Sync again and choose Always Allow.',
  'none-for-app': 'No sign-in for this app in that browser yet. Open the app there, sign in, then come back.',
  'full-disk-access': 'macOS blocks reading that browser. Give {product} Full Disk Access in System Settings, restart {product}, then sync again.',
  'no-app': 'Start the app first, then sync again.',
  failed: 'Reading the browser sign-in failed. Sync again.',
  'keychain-slow': 'macOS is asking for Keychain access. Check behind this window, then sync again.',
}

const SETTINGS = [
  { key: 'feegaInspect.telemetry', group: 0, label: 'Anonymous usage counts', fallback: true },
  { key: 'feegaInspect.styling', group: 0, label: 'Write styles as', fallback: 'auto', choices: [['auto', 'Auto'], ['tailwind', 'Tailwind classes'], ['css', 'CSS']] },
  { key: 'feegaInspect.devCommand', group: 1, label: 'Dev server command', fallback: '' },
  { key: 'feegaInspect.autoInstall', group: 1, label: 'Install dependencies automatically', fallback: true },
  { key: 'feegaInspect.defaultSize', group: 0, label: 'Default device', fallback: 'full', choices: [['full', 'Full'], ['desktop', 'Desktop'], ['tablet', 'Tablet'], ['phone', 'Phone']] },
  { key: 'feegaInspect.keepServerAlive', group: 1, label: 'Keep the dev server after closing', fallback: '10', choices: [['0', 'Stop on close'], ['10', '10 minutes'], ['30', '30 minutes'], ['60', '1 hour']] },
  { key: 'feegaInspect.syncSelection', group: 0, label: 'Show the selection in the editor', fallback: true },
  { key: 'feegaInspect.carryOn', group: 0, label: 'Carry my work to Cloud and my other computers', fallback: false },
  { key: 'feegaInspect.previewUnknown', group: 0, label: 'Preview edits with unknown impact', fallback: true },
  { key: 'feegaInspect.aiPermissions', group: 2, label: 'AI agent permissions', fallback: 'auto', choices: [['ask', 'Ask every time'], ['edits', 'Allow edits, ask for commands'], ['auto', 'Auto']] },
  { key: 'feegaInspect.notifications', group: 3, label: 'Notifications', fallback: true },
  { key: 'feegaInspect.notifyFinished', group: 3, label: 'Notify when an agent finishes', fallback: true },
  { key: 'feegaInspect.notifyPermission', group: 3, label: 'Notify when an agent needs permission', fallback: true },
  { key: 'feegaInspect.notifyPhone', group: 3, label: 'Notify my phone', fallback: true },
  { key: 'feegaInspect.notifyReport', group: 3, label: 'Daily project report', fallback: true },
  { key: 'feegaInspect.routeGenerators', group: 1, label: 'Run route generators to find examples', fallback: true },
  { key: 'feegaInspect.chatDetail', group: 2, label: 'Chat detail', fallback: 'conversation', choices: [['conversation', 'Conversation'], ['steps', 'Steps'], ['full', 'Full']] },
  { key: 'feega.agents.autoUpdate', group: 2, label: 'Update agent components', fallback: true },
  { key: 'feega.agents.keepRunning', group: 2, label: 'Agents keep running', fallback: 'always', choices: [['whileOpen', 'Only while the editor is open'], ['always', 'Even after the editor closes']] },
  { key: 'feega.agents.keepAwake', group: 2, label: 'Keep the computer awake while agents work', fallback: true },
  { key: 'feega.agents.stayReachable', group: 2, label: 'Stay reachable from my phone', fallback: false },
  { key: 'feegaInspect.editDestination', group: 0, label: 'Where my edits go', fallback: 'current-branch', choices: [['current-branch', 'Current branch'], ['worktree', 'Separate worktree']] },
  { key: 'feegaInspect.autoReplayFlows', group: 0, label: 'Replay flows after edits', fallback: true },
  { key: 'feegaInspect.relayUrl', group: 0, label: 'My relay', fallback: '' },
  { key: 'feegaInspect.motion', group: 0, label: 'Motion timeline (experimental)', fallback: false },
  { key: 'feegaInspect.figmaComponents', group: 0, label: 'Figma components', fallback: true },
  { key: 'feegaInspect.penpot', group: 0, label: 'Penpot import', fallback: true },
  { key: 'feegaInspect.layout', group: 0, label: 'Window layout', fallback: 'chat', choices: [['chat', 'Chat'], ['classic', 'Classic']] },
]

const GROUPS = ['general', 'dev server', 'ai agents', 'notifications']

const model = {
  account: { state: 'signed-out', email: '', visitor: null },
  teams: [],
  sign: null,
  settings: { loaded: false, values: {}, facts: null, shell: 'none' },
  github: null,
}

function roleOf(account) {
  if (!account.visitor) return ''
  return account.visitor.role === 'editor' ? 'Editor' : 'Viewer'
}

function teamMenu(teams) {
  const current = teams.find((team) => team.active) ?? teams[0]
  if (!current) return null
  return { current, switchable: teams.length > 1 }
}

function githubRow(github) {
  if (!github || !github.menu) return null
  if (github.menu.link === 'connected') return `GitHub: connected as @${github.menu.login}`
  if (github.menu.link === 'disconnected') return 'Connect GitHub'
  return null
}

function signStatus(sign) {
  if (!sign) return ''
  if (sign.busy !== null && sign.busy !== undefined) return 'reading'
  if (sign.problem !== null && sign.problem !== undefined) return 'needs attention'
  if (sign.synced === null || sign.synced === undefined) return 'not signed in'
  return `from ${BROWSER_LABEL[sign.synced] ?? sign.synced}`
}

function problemText(problem, shell) {
  if (!problem) return ''
  const product = shell === 'tauri' ? 'Feega' : 'VS Code'
  return (PROBLEM_TEXT[problem] ?? '').replaceAll('{product}', product)
}

function issueUrl(facts) {
  if (!facts) return LINKS.issues
  const url = new URL(LINKS.issues)
  url.searchParams.set('title', 'Feega: ')
  url.searchParams.set('body', `**What happened**\n\n\n**Expected**\n\n\n---\nFeega ${facts.version} · framework: ${facts.framework} · styling: ${facts.styling}`)
  url.searchParams.set('labels', 'inspect')
  return url.toString()
}

function helpLinks(facts) {
  return [
    ['Documentation', LINKS.docs, 'book'],
    ["What's new", LINKS.changelog, 'msg'],
    ['Send feedback', LINKS.discord, 'msg'],
    ['Report a problem', issueUrl(facts), 'bug'],
  ]
}

function snapshot() {
  const rows = ['snap']
  const account = model.account
  rows.push(['acct', account.state, fit(clean(account.email), EMAIL_MAX, 13, 500), roleOf(account)].join('\t'))

  const team = teamMenu(model.teams)
  for (const one of model.teams) {
    const active = Boolean(one.active)
    const avail = ROW_CONTENT - ICON - ROW_GAP - (active ? ROW_GAP + CHECK_W : 0)
    rows.push(['team', clean(one.id), fit(clean(one.name), avail), active ? '1' : '0'].join('\t'))
  }
  rows.push(['teamfit', team ? padBox(fit(clean(team.current.name), TEAM_VALUE_MAX)) : ''].join('\t'))

  const sign = model.sign
  const installed = sign && Array.isArray(sign.installed) ? sign.installed : []
  rows.push(['signstat', sign ? padBox(clean(signStatus(sign))) : '', sign && sign.synced !== null && sign.synced !== undefined ? '1' : '0', String(installed.length)].join('\t'))
  for (const browser of installed) {
    rows.push(['signrow', clean(browser), BROWSER_LABEL[browser] ?? clean(browser), sign.defaultBrowser === browser ? '1' : '0', sign.busy === browser ? '1' : '0', sign.synced === browser ? '1' : '0'].join('\t'))
  }
  const hasSign = Boolean(sign)
  rows.push(['signextra', hasSign && sign.synced !== null && sign.synced !== undefined ? '1' : '0', hasSign ? clean(problemText(sign.problem, model.settings.shell)) : '', hasSign && sign.problem === 'full-disk-access' ? '1' : '0'].join('\t'))

  const facts = model.settings.facts
  rows.push(['fact', 'version', clean(facts?.version ?? ''), clean(model.settings.shell ?? 'none')].join('\t'))

  const github = githubRow(model.github)
  rows.push(['github', github ? clean(github.toLowerCase()) : ''].join('\t'))

  if (model.settings.loaded) {
    for (const name of GROUPS) rows.push(['sgroup', name].join('\t'))
  }

  const values = model.settings.values ?? {}
  for (let g = 0; model.settings.loaded && g < GROUPS.length; g += 1) {
    for (const row of SETTINGS.filter((one) => one.group === g)) {
      const value = Object.prototype.hasOwnProperty.call(values, row.key) ? values[row.key] : row.fallback
      const isBool = typeof row.fallback === 'boolean'
      const displayFull = isBool ? (value ? 'on' : 'off') : row.choices ? (row.choices.find((c) => c[0] === value)?.[1] ?? String(value)) : ''
      const display = isBool || row.choices ? padBox(fit(displayFull, VALUE_MAX)) : ''
      let avail = ROW_CONTENT - ROW_GAP
      if (isBool) avail = ROW_CONTENT - ROW_GAP - width(display)
      else if (row.choices) avail = ROW_CONTENT - ROW_GAP - width(display) - ROW_GAP - ICON
      else avail = ROW_CONTENT - ROW_GAP - FIELD_W
      const kind = isBool ? 0 : row.choices ? 1 : 2
      const raw = isBool ? (value ? '1' : '0') : plain(value)
      rows.push(['srow', GROUPS[g], row.key, fit(row.label, avail), String(kind), raw, display, row.label].join('\t'))
      if (row.choices) {
        for (const [val, label] of row.choices) {
          rows.push(['schoice', row.key, clean(val), fit(label, ROW_CONTENT), fit(label, ROW_CONTENT - ROW_GAP - CHECK_W), padBox(fit(label, VALUE_MAX))].join('\t'))
        }
      }
    }
  }

  const mac = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform)
  const keysOf = (keys) => (mac ? keys : keys.replace('⇧', 'Shift+').replace('⌘', 'Ctrl+'))
  for (const [name, rawKeys] of SHORTCUTS) {
    const keys = padBox(keysOf(rawKeys))
    rows.push(['sc', fit(name, ROW_CONTENT - ROW_GAP - width(keys)), keys].join('\t'))
  }

  for (const [label, url, icon] of helpLinks(facts)) {
    rows.push(['help', fit(label.toLowerCase(), ROW_CONTENT - ICON - ROW_GAP), url, icon].join('\t'))
  }

  for (const bits of QR_BITS) rows.push(['qr', bits].join('\t'))
  return rows
}

function send() {
  if (!globalThis.feegaSay || !globalThis.blood) return
  say(snapshot())
}

function boot() {
  if (!globalThis.feegaSend || !globalThis.feegaSay || !globalThis.blood) { setTimeout(boot, 30); return }
  send()
}
setTimeout(boot, 30)

addEventListener('feega-message', (event) => {
  const message = event.detail
  if (!message || typeof message !== 'object') return
  switch (message.kind) {
    case 'account':
      model.account = { state: message.state ?? 'signed-out', email: message.email ?? '', visitor: message.visitor ?? null }
      send()
      break
    case 'teams':
      model.teams = Array.isArray(message.teams) ? message.teams : []
      send()
      break
    case 'browser-sign-in':
      model.sign = message.sign ?? null
      send()
      break
    case 'settings':
      model.settings = { loaded: true, values: message.values ?? {}, facts: message.facts ?? null, shell: message.shell ?? 'none' }
      send()
      break
    case 'github':
      model.github = { menu: message.menu ?? null }
      send()
      break
  }
})

const veilStyle = document.createElement('style')
veilStyle.textContent = 'body.rail-veil #access input { pointer-events: none !important }'
document.head.appendChild(veilStyle)

let rawSend = null
let copyTimer = 0
let lastVeil = false

function setVeil(on) {
  if (on === lastVeil) return
  lastVeil = on
  document.body.classList.toggle('rail-veil', on)
}

function forward(json, next) {
  try {
    const message = JSON.parse(json)
    if (message && message.kind === 'rail-copy') {
      const text = String(message.text ?? '')
      try { navigator.clipboard?.writeText(text) } catch {}
      clearTimeout(copyTimer)
      copyTimer = setTimeout(() => say(['copyoff']), 1500)
      return
    }
  } catch {}
  next(json)
}

const intercept = (next) => (json) => {
  try {
    const message = JSON.parse(json)
    if (message && message.kind === 'rail-cmd') {
      setVeil(Boolean(message.veil))
      if (message.send) forward(String(message.send), next)
      return
    }
  } catch {}
  forward(json, next)
}

Object.defineProperty(globalThis, 'feegaSend', {
  configurable: true,
  get: () => (rawSend ? intercept(rawSend) : undefined),
  set: (fn) => { rawSend = fn },
})
