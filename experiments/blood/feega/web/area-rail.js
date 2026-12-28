export {}

const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const plain = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ')
const say = (rows) => { globalThis.feegaSay?.('rail', rows) }
const sendHost = (message) => { globalThis.feegaSend?.(JSON.stringify(message)) }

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

function fmtCredits(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return ''
  if (value > 0 && value < 1) return '<1'
  return Math.round(value).toLocaleString('en-US')
}

function creditsClock(iso) {
  const until = iso ? Date.parse(iso) : Number.NaN
  if (Number.isNaN(until)) return ''
  const now = Date.now()
  const hour = new Date(until).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })
  return new Date(until).toDateString() === new Date(now).toDateString() ? hour : `tomorrow at ${hour}`
}

function billingMoney(amount, currency) {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return ''
  const code = String(currency || 'EUR').toUpperCase()
  const whole = Number.isInteger(amount)
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: code, minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 }).format(amount)
  } catch {
    return `${amount} ${code}`
  }
}

function billingDay(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
}

function billingTime(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' })} UTC`
}

function billingExpiry(iso) {
  const left = Date.parse(iso ?? '') - Date.now()
  if (Number.isNaN(left)) return { text: '', expired: false }
  if (left <= 0) return { text: 'Expired', expired: true }
  if (left <= 86400000) return { text: 'Expires today', expired: false }
  const days = Math.ceil(left / 86400000)
  return { text: `Expires in ${days} day${days === 1 ? '' : 's'}`, expired: false }
}

function billingSquares(planCredits, monthly, aiUsed, machineUsed) {
  const total = Math.ceil(planCredits / 100)
  const lit = Math.min(Math.max(monthly, 0), planCredits) / 100
  const used = total - lit
  const whole = Math.floor(used)
  const half = used - whole
  const aiSquares = aiUsed + machineUsed > 0 ? Math.round((whole * aiUsed) / (aiUsed + machineUsed)) : 0
  let out = ''
  for (let i = 0; i < total; i += 1) {
    if (i < whole) out += aiUsed + machineUsed <= 0 ? '0' : i < aiSquares ? '2' : '3'
    else if (i === whole && half > 0) out += '4'
    else out += '1'
  }
  return out
}

const BILLING_STATUS_LABEL = { free: 'active', trial: 'trial', active: 'active', past_due: 'payment failed', locked: 'locked', canceled: 'canceled', ending: 'ending' }

function billingBadge(bv) {
  const sub = bv.subscription ?? null
  const state = sub?.entitlements?.state ?? null
  const ending = Boolean(sub?.entitlements?.endsAt) && state !== 'canceled'
  const key = state ? (ending ? 'ending' : state) : bv.pastDue ? 'past_due' : bv.endsAt ? 'ending' : 'active'
  const trial = sub?.entitlements?.trialDaysLeft
  const suffix = trial != null ? ` · ${trial} day${trial === 1 ? '' : 's'} left` : ''
  return {
    badge: `current plan · ${BILLING_STATUS_LABEL[key] ?? key}${suffix}`,
    warn: key === 'past_due' || key === 'locked' || key === 'canceled' || ending || Boolean(bv.pastDue),
  }
}


const QR_ECC_M = [
  null,
  { total: 26, ecc: 10, blocks: 1 },
  { total: 44, ecc: 16, blocks: 1 },
  { total: 70, ecc: 26, blocks: 1 },
  { total: 100, ecc: 18, blocks: 2 },
  { total: 134, ecc: 24, blocks: 2 },
  { total: 172, ecc: 16, blocks: 4 },
  { total: 196, ecc: 18, blocks: 4 },
  { total: 242, ecc: 22, blocks: 4 },
  { total: 292, ecc: 22, blocks: 5 },
  { total: 346, ecc: 26, blocks: 5 },
]
const QR_ALIGN = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]]

function qrGfMul(x, y) {
  let z = 0
  for (let i = 7; i >= 0; i -= 1) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d)
    z ^= ((y >>> i) & 1) * x
  }
  return z
}

function qrDivisor(degree) {
  const result = new Array(degree).fill(0)
  result[degree - 1] = 1
  let root = 1
  for (let i = 0; i < degree; i += 1) {
    for (let j = 0; j < degree; j += 1) {
      result[j] = qrGfMul(result[j], root)
      if (j + 1 < degree) result[j] ^= result[j + 1]
    }
    root = qrGfMul(root, 0x02)
  }
  return result
}

function qrRemainder(data, divisor) {
  const result = new Array(divisor.length).fill(0)
  for (const b of data) {
    const factor = b ^ result.shift()
    result.push(0)
    for (let i = 0; i < divisor.length; i += 1) result[i] ^= qrGfMul(divisor[i], factor)
  }
  return result
}

function qrBch(value, poly, bits) {
  let d = value << bits
  const top = bits + 5
  for (let i = top - 1; i >= bits; i -= 1) {
    if ((d >>> i) & 1) d ^= poly << (i - bits)
  }
  return (value << bits) | (d & ((1 << bits) - 1))
}

function qrFormatBits() {
  return qrBch(0, 0x537, 10) ^ 0x5412
}

function qrVersionBits(version) {
  return qrBch(version, 0x1f25, 12)
}

function qrEncode(text) {
  const bytes = [...new TextEncoder().encode(String(text ?? ''))]
  let version = 1
  let spec = null
  for (let v = 1; v <= 10; v += 1) {
    const info = QR_ECC_M[v]
    const dataCw = info.total - info.ecc * info.blocks
    const countBits = v <= 9 ? 8 : 16
    const needBits = 4 + countBits + bytes.length * 8
    if (needBits <= dataCw * 8) {
      version = v
      spec = { ...info, dataCw, countBits }
      break
    }
  }
  if (!spec) return []
  const bits = []
  const pushBits = (value, n) => { for (let i = n - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1) }
  pushBits(0b0100, 4)
  pushBits(bytes.length, spec.countBits)
  for (const b of bytes) pushBits(b, 8)
  pushBits(0, Math.min(4, spec.dataCw * 8 - bits.length))
  while (bits.length % 8 !== 0) bits.push(0)
  const data = []
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0
    for (let j = 0; j < 8; j += 1) v = (v << 1) | bits[i + j]
    data.push(v)
  }
  let pad = 0xec
  while (data.length < spec.dataCw) {
    data.push(pad)
    pad = pad === 0xec ? 0x11 : 0xec
  }
  const shortLen = Math.floor(spec.dataCw / spec.blocks)
  const longBlocks = spec.dataCw % spec.blocks
  const shortBlocks = spec.blocks - longBlocks
  const blocks = []
  let at = 0
  for (let b = 0; b < spec.blocks; b += 1) {
    const len = shortLen + (b >= shortBlocks ? 1 : 0)
    blocks.push(data.slice(at, at + len))
    at += len
  }
  const divisor = qrDivisor(spec.ecc)
  const eccs = blocks.map((block) => qrRemainder(block, divisor))
  const codewords = []
  const maxLen = shortLen + (longBlocks > 0 ? 1 : 0)
  for (let i = 0; i < maxLen; i += 1) {
    for (let b = 0; b < blocks.length; b += 1) {
      if (i < blocks[b].length) codewords.push(blocks[b][i])
    }
  }
  for (let i = 0; i < spec.ecc; i += 1) {
    for (let b = 0; b < eccs.length; b += 1) codewords.push(eccs[b][i])
  }
  const size = version * 4 + 17
  const modules = Array.from({ length: size }, () => new Array(size).fill(false))
  const func = Array.from({ length: size }, () => new Array(size).fill(false))
  const setFunc = (x, y, dark) => {
    if (x >= 0 && x < size && y >= 0 && y < size) {
      modules[y][x] = Boolean(dark)
      func[y][x] = true
    }
  }
  for (let i = 0; i < size; i += 1) {
    setFunc(6, i, i % 2 === 0)
    setFunc(i, 6, i % 2 === 0)
  }
  const drawFinder = (cx, cy) => {
    for (let dy = -4; dy <= 4; dy += 1) {
      for (let dx = -4; dx <= 4; dx += 1) {
        const dist = Math.max(Math.abs(dx), Math.abs(dy))
        setFunc(cx + dx, cy + dy, dist !== 2 && dist !== 4)
      }
    }
  }
  drawFinder(3, 3)
  drawFinder(size - 4, 3)
  drawFinder(3, size - 4)
  const align = QR_ALIGN[version]
  for (let i = 0; i < align.length; i += 1) {
    for (let j = 0; j < align.length; j += 1) {
      if ((i === 0 && j === 0) || (i === 0 && j === align.length - 1) || (i === align.length - 1 && j === 0)) continue
      const cx = align[i]
      const cy = align[j]
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) setFunc(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
      }
    }
  }
  const fmt = qrFormatBits()
  for (let i = 0; i <= 5; i += 1) setFunc(8, i, (fmt >>> i) & 1)
  setFunc(8, 7, (fmt >>> 6) & 1)
  setFunc(8, 8, (fmt >>> 7) & 1)
  setFunc(7, 8, (fmt >>> 8) & 1)
  for (let i = 9; i < 15; i += 1) setFunc(14 - i, 8, (fmt >>> i) & 1)
  for (let i = 0; i < 8; i += 1) setFunc(size - 1 - i, 8, (fmt >>> i) & 1)
  for (let i = 8; i < 15; i += 1) setFunc(8, size - 15 + i, (fmt >>> i) & 1)
  setFunc(8, size - 8, true)
  if (version >= 7) {
    const ver = qrVersionBits(version)
    for (let i = 0; i < 18; i += 1) {
      const bit = (ver >>> i) & 1
      const a = size - 11 + (i % 3)
      const b = Math.floor(i / 3)
      setFunc(a, b, bit)
      setFunc(b, a, bit)
    }
  }
  let bitIndex = 0
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let vert = 0; vert < size; vert += 1) {
      for (let j = 0; j < 2; j += 1) {
        const x = right - j
        const upward = ((right + 1) & 2) === 0
        const y = upward ? size - 1 - vert : vert
        if (!func[y][x]) {
          const bit = bitIndex < codewords.length * 8 ? (codewords[bitIndex >>> 3] >>> (7 - (bitIndex & 7))) & 1 : 0
          const mask = (x + y) % 2 === 0
          modules[y][x] = Boolean(bit ^ (mask ? 1 : 0))
          bitIndex += 1
        }
      }
    }
  }
  return modules.map((row) => row.map((v) => (v ? '1' : '0')).join(''))
}

const pairQrCache = { text: '', rows: [] }

function pairQrRows(link) {
  if (!link) return []
  if (pairQrCache.text === link) return pairQrCache.rows
  pairQrCache.text = link
  pairQrCache.rows = qrEncode(link)
  return pairQrCache.rows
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

const CLOUD_ENTRIES = [
  { action: 'save-to-github', label: () => 'Save to GitHub', shown: (s) => s.ready && Boolean(s.draft) },
  { action: 'connect-github', label: (s) => (s.refused ? 'Connect GitHub to join this session' : 'Connect GitHub'), shown: (s) => s.signIn === 'signed-out' && !s.draft },
  { action: 'local-agent', label: () => 'Use with local agent', shown: (s) => s.ready && !s.draft },
  { action: 'download-patch', label: () => 'Download patch', shown: (s) => s.ready },
  { action: 'open-pull-request', label: () => 'Open pull request', shown: (s) => s.ready && s.signIn === 'signed-in' && !s.draft },
  { action: 'view-pull-request', label: () => 'View pull request', shown: (s) => s.pullRequest !== undefined },
  { action: 'disconnect-github', label: () => 'Disconnect GitHub', shown: (s) => s.signIn === 'signed-in' },
  { action: 'reboot-vm', label: () => 'Reboot VM', shown: (s) => s.ready },
  { action: 'env-vars', label: () => 'Environment variables', shown: (s) => s.envProject !== undefined },
  { action: 'projects', label: () => 'Back to projects', shown: (s) => !s.standalone },
]

const SUPPORT_LABELS = {
  star: 'Star the repository',
  follow_x: 'Follow Feega on X',
  discord: 'Join the Discord',
  coffee: 'Support with a coffee',
  share: 'Share Feega (copies a text)',
}

const PROBLEM_PRODUCT = (shell) => (shell === 'tauri' ? 'Feega' : 'VS Code')

const model = {
  account: { state: 'signed-out', email: '', visitor: null },
  teams: [],
  teamUrl: '',
  sign: null,
  settings: { loaded: false, values: {}, facts: null, shell: 'none' },
  github: null,
  cloud: null,
  pair: { state: 'closed', link: '', phones: [], loaded: false },
  support: [],
  star: { allowed: false, edited: false, done: false },
  carry: null,
  credits: null,
  profile: null,
  billing: null,
  teamView: null,
  invited: [],
  inviteClear: false,
  prefs: null,
}

let starShownSent = false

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
  return (PROBLEM_TEXT[problem] ?? '').replaceAll('{product}', PROBLEM_PRODUCT(shell))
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

function cloudRows() {
  if (!model.cloud) return []
  return CLOUD_ENTRIES.filter((entry) => entry.shown(model.cloud)).map((entry) => ({ action: entry.action, label: entry.label(model.cloud).toLowerCase() }))
}

function cloudHint() {
  if (!model.cloud) return ''
  const hasConnect = CLOUD_ENTRIES.some((entry) => entry.action === 'connect-github' && entry.shown(model.cloud))
  return hasConnect ? '' : String(model.cloud.refused ?? '')
}

function retryOf(sign) {
  if (!sign) return null
  if (sign.tried) return sign.tried
  if (sign.synced !== null && sign.synced !== undefined && Array.isArray(sign.bounced) && sign.bounced.length > 0) {
    return { browser: sign.synced, origin: null }
  }
  return null
}

const STAR_URL = 'https://github.com/andreabuttarelli/feega'
const DASHBOARD = 'https://oh.feega.app/app'
const PROFILE_URL = `${DASHBOARD}/settings/profile`
const BILLING_URL = `${DASHBOARD}/settings/billing`
const GITHUB_URL = `${DASHBOARD}/settings/github`
const TEAM_URL = `${DASHBOARD}/team`
const HOSTS_URL = `${DASHBOARD}/hosts`
const STUDIOS_URL = `${DASHBOARD}/studios`
const LINKS_URL = `${DASHBOARD}/links`
const EXPORT_URL = 'https://oh.feega.app/account/export'
const SITE_URL = 'https://www.feega.app'
const DOWNLOAD_URL = 'https://www.feega.app/download'

function maybeStar() {
  const visible = model.star.allowed && model.star.edited && !model.star.done
  if (visible && !starShownSent) {
    starShownSent = true
    sendHost({ kind: 'usage', event: 'star_prompt_shown' })
  }
}

function starClick(clicked) {
  model.star.done = true
  model.prefs = { ...(model.prefs ?? {}), starPromptDone: true }
  if (clicked) {
    sendHost({ kind: 'usage', event: 'star_prompt_clicked' })
    sendHost({ kind: 'external', url: STAR_URL })
  }
  if (model.prefs) {
    sendHost({ kind: 'prefs', prefs: model.prefs })
  }
  send()
}

function seenLine(lastUsedAt, now) {
  if (lastUsedAt === null || lastUsedAt === undefined) return 'added, not used yet'
  const ago = now - Number(lastUsedAt)
  if (ago <= 120000) return 'connected now'
  if (ago < 3600000) return `seen ${Math.round(ago / 60000)} min ago`
  return `seen ${Math.round(ago / 3600000)} h ago`
}

function emitCarryRows(rows) {
  const carry = model.carry
  if (!carry) {
    rows.push(['carry', 'unasked', '', '', '', '', '0', '0', '', '0', '0', '', ''].join('\t'))
    return
  }
  const ask = clean(carry.ask ?? '')
  const offer = carry.offer ?? null
  const brought = carry.brought ?? null
  const notice = carry.notice ?? null
  rows.push([
    'carry',
    clean(carry.consent ?? 'unasked'),
    ask,
    clean(offer?.from ?? ''),
    clean(offer?.when ?? ''),
    clean(offer?.summary ?? ''),
    String(offer?.others ?? 0),
    brought ? '1' : '0',
    clean(brought?.from ?? ''),
    brought?.undoRef ? '1' : '0',
    notice ? '1' : '0',
    clean(notice?.message ?? ''),
    clean(notice?.fixUrl ?? ''),
    offer ? '1' : '0',
  ].join('\t'))
  if (offer) {
    for (const one of Array.isArray(offer.names) ? offer.names : []) {
      rows.push(['carryname', clean(one.kind), clean(one.label), clean(one.path)].join('\t'))
    }
  }
  if (brought) {
    for (const clash of Array.isArray(brought.clashes) ? brought.clashes : []) {
      rows.push(['carryclash', clean(clash.path), clean(clash.copy), clean(clash.name), clean(clash.here?.at ?? ''), clean(clash.there?.at ?? '')].join('\t'))
      for (const line of Array.isArray(clash.here?.lines) ? clash.here.lines : []) rows.push(['carryline', '0', clean(clash.path), clean(line)].join('\t'))
      for (const line of Array.isArray(clash.there?.lines) ? clash.there.lines : []) rows.push(['carryline', '1', clean(clash.path), clean(line)].join('\t'))
    }
  }
}

function snapshot() {
  const rows = ['snap']
  const account = model.account
  const visitor = account.visitor
  rows.push(['acct', account.state, fit(clean(account.email), EMAIL_MAX, 13, 500), roleOf(account), visitor ? '1' : '0', clean(visitor?.kind ?? ''), clean(visitor?.url ?? ''), clean(visitor?.host ?? '')].join('\t'))

  const team = teamMenu(model.teams)
  for (const one of model.teams) {
    const active = Boolean(one.active)
    const avail = ROW_CONTENT - ICON - ROW_GAP - (active ? ROW_GAP + CHECK_W : 0)
    rows.push(['team', clean(one.id), fit(clean(one.name), avail), active ? '1' : '0', clean(one.role ?? '')].join('\t'))
  }
  rows.push(['teamfit', team ? padBox(fit(clean(team.current.name), TEAM_VALUE_MAX)) : ''].join('\t'))
  rows.push(['teamurl', clean(model.teamUrl)].join('\t'))

  const sign = model.sign
  const installed = sign && Array.isArray(sign.installed) ? sign.installed : []
  rows.push(['signstat', sign ? padBox(clean(signStatus(sign))) : '', sign && sign.synced !== null && sign.synced !== undefined ? '1' : '0', String(installed.length)].join('\t'))
  for (const browser of installed) {
    rows.push(['signrow', clean(browser), BROWSER_LABEL[browser] ?? clean(browser), sign.defaultBrowser === browser ? '1' : '0', sign.busy === browser ? '1' : '0', sign.synced === browser ? '1' : '0'].join('\t'))
  }
  const hasSign = Boolean(sign)
  rows.push(['signextra', hasSign && sign.synced !== null && sign.synced !== undefined ? '1' : '0', hasSign ? clean(problemText(sign.problem, model.settings.shell)) : '', hasSign && sign.problem === 'full-disk-access' ? '1' : '0'].join('\t'))
  const retry = retryOf(sign)
  rows.push([
    'signinfo',
    hasSign ? '1' : '0',
    clean(sign?.synced ?? ''),
    clean(sign?.defaultBrowser ?? ''),
    clean(sign?.busy ?? ''),
    clean(sign?.chosen ?? ''),
    sign?.asked ? '1' : '0',
    sign?.login ? '1' : '0',
    clean(sign?.problem ?? ''),
    hasSign ? clean(problemText(sign.problem, model.settings.shell)) : '',
    sign?.problem === 'full-disk-access' ? '1' : '0',
    clean(retry?.browser ?? ''),
    clean(retry?.origin ?? ''),
    sign?.synced !== null && sign?.synced !== undefined ? '1' : '0',
  ].join('\t'))

  const facts = model.settings.facts
  rows.push(['fact', 'version', clean(facts?.version ?? ''), clean(model.settings.shell ?? 'none')].join('\t'))

  const github = githubRow(model.github)
  rows.push(['github', github ? clean(github.toLowerCase()) : ''].join('\t'))
  rows.push(['githubstate', clean(model.github?.menu?.link ?? ''), clean(model.github?.menu?.login ?? ''), clean(model.github?.menu?.settingsUrl ?? '')].join('\t'))

  const cloud = model.cloud
  rows.push(['cloud', clean(cloud?.signIn ?? ''), clean(cloud?.login ?? ''), cloud?.ready ? '1' : '0', clean(cloud?.refused ?? ''), clean(cloud?.pullRequest ?? ''), cloud?.draft ? '1' : '0', clean(cloud?.envProject ?? ''), cloud?.standalone ? '1' : '0'].join('\t'))
  for (const row of cloudRows()) rows.push(['cloudrow', row.action, clean(row.label)].join('\t'))
  rows.push(['cloudhint', clean(cloudHint())].join('\t'))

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

  rows.push(['support', model.support.map(clean).join(',')].join('\t'))
  rows.push(['star', model.star.allowed ? '1' : '0', model.star.edited ? '1' : '0', model.star.done ? '1' : '0'].join('\t'))

  emitCarryRows(rows)

  rows.push(['pair', clean(model.pair.state), clean(model.pair.link), model.pair.loaded ? '1' : '0'].join('\t'))
  for (const phone of model.pair.phones) {
    rows.push(['pairphone', clean(phone.id), clean(phone.name), clean(seenLine(phone.lastUsedAt, Date.now()))].join('\t'))
  }
  if (model.pair.loaded && model.pair.state === 'ready' && model.pair.link) {
    for (const bits of pairQrRows(model.pair.link)) rows.push(['pqr', bits].join('\t'))
  }

  rows.push(['profile', model.profile?.canInvite ? '1' : '0', (Array.isArray(model.profile?.roles) ? model.profile.roles : []).map(clean).join('|'), clean(model.profile?.orgId ?? ''), model.profile ? '1' : '0'].join('\t'))
  for (const one of model.invited) rows.push(['invited', clean(one.email), clean(one.message ?? (one.ok ? 'invited' : 'not sent')), one.ok ? '1' : '0'].join('\t'))
  if (model.inviteClear) {
    rows.push(['invitedclear'])
    model.inviteClear = false
  }

  const credits = model.credits
  const balance = credits?.balance
  const low = Boolean(credits?.enabled && balance > 0 && balance <= 100)
  const out = Boolean(credits?.enabled && balance <= 0)
  rows.push(['credits', credits?.enabled ? '1' : '0', fmtCredits(balance), fmtCredits(credits?.monthly), credits?.plan ? '1' : '0', clean(credits?.buyUrl ?? ''), clean(credits?.planUrl ?? ''), clean(credits?.machinesStopAt ?? ''), credits ? '1' : '0', low ? '1' : '0', out ? '1' : '0', clean(creditsClock(credits?.machinesStopAt))].join('\t'))

  const bv = model.billing
  if (bv) {
    const sub = bv.subscription && typeof bv.subscription === 'object' ? bv.subscription : null
    const badge = billingBadge(bv)
    const currencies = Array.isArray(bv.currencies) ? bv.currencies : []
    rows.push(['billingview', clean(bv.plan ?? 'free'), bv.canManage ? '1' : '0', clean(bv.editors ?? 0), clean(bv.seatsPaid ?? 0), billingDay(bv.renewsAt ?? null), billingDay(bv.endsAt ?? null), clean(bv.interval ?? ''), bv.pastDue ? '1' : '0', clean(bv.currency ?? 'EUR'), currencies.map(clean).join('|'), clean(bv.access ?? 'full'), bv.creditsOff ? '1' : '0', sub ? '1' : '0', clean(sub?.editorsBilled ?? ''), clean(sub?.pendingInterval ?? ''), clean(sub?.entitlements?.state ?? ''), clean(badge.badge), badge.warn ? '1' : '0'].join('\t'))
    const bc = bv.credits && typeof bv.credits === 'object' ? bv.credits : null
    if (bc) {
      const cur = String(bc.currency ?? bv.currency ?? 'EUR').toUpperCase()
      const plan = bc.plan && typeof bc.plan === 'object' ? bc.plan : null
      const current = plan?.plan && typeof plan.plan === 'object' ? plan.plan : null
      const planCredits = current ? (current.creditsIn?.[cur.toLowerCase()] ?? current.credits ?? 0) : 0
      const monthly = Number(bc.monthly ?? 0)
      const extra = Number(bc.extra ?? 0)
      const aiUsed = Number(bc.aiUsed ?? 0)
      const machineUsed = Number(bc.machineUsed ?? 0)
      const out = Boolean(current) && monthly + extra <= 0
      const low = Boolean(current) && monthly < planCredits * 0.1
      const ending = plan?.state === 'ending'
      const pastDue = plan?.state === 'past_due'
      const grid = current && planCredits > 0 ? billingSquares(planCredits, monthly, aiUsed, machineUsed) : ''
      const cols = grid.length > 0 ? Math.min(25, Math.ceil(grid.length / 2)) : 0
      rows.push(['billingcredits', '1', fmtCredits(bc.balance), fmtCredits(monthly), fmtCredits(extra), billingDay(bc.monthlyEndsAt ?? null), fmtCredits(aiUsed), fmtCredits(machineUsed), cur, bc.plansOpen ? '1' : '0', clean(plan?.id ?? ''), clean(plan?.state ?? ''), billingDay(plan?.renewsAt ?? bc.monthlyEndsAt ?? null), billingDay(plan?.endsAt ?? null), plan?.plan?.price != null ? billingMoney(plan.plan.price, cur) : '', fmtCredits(planCredits), current ? '1' : '0', billingTime(bv.machinesStopAt ?? null), out ? '1' : '0', low ? '1' : '0', ending ? '1' : '0', pastDue ? '1' : '0', grid, String(cols)].join('\t'))
      for (const one of Array.isArray(bc.plans) ? bc.plans : []) {
        const pc = one.creditsIn?.[cur.toLowerCase()] ?? one.credits ?? 0
        rows.push(['billingplan', clean(one.id), billingMoney(one.price, cur), fmtCredits(pc), String(Math.round(pc / 100)), current && one.id === current.id ? '1' : '0', one.price === 50 ? '1' : '0'].join('\t'))
      }
      for (const one of Array.isArray(bc.packs) ? bc.packs : []) {
        rows.push(['billingpack', fmtCredits(one.credits), billingMoney(one.price, one.currency ?? cur)].join('\t'))
      }
    } else {
      rows.push(['billingcredits', '0', '', '', '', '', '', '', '', '0', '', '', '', '', '', '', '0', billingTime(bv.machinesStopAt ?? null), '0', '0', '0', '0', '', '0'].join('\t'))
    }
  }

  const tv = model.teamView
  if (tv) {
    const cur = String(tv.currency ?? 'EUR').toUpperCase()
    const plan = tv.plan && typeof tv.plan === 'object' ? tv.plan : null
    const can = tv.can && typeof tv.can === 'object' ? tv.can : {}
    const assignable = Array.isArray(tv.assignable) ? tv.assignable : []
    rows.push(['billingteam', clean(tv.org?.name ?? ''), clean(tv.userId ?? ''), clean(tv.role ?? ''), tv.linkActive ? '1' : '0', assignable.map(clean).join('|'), can.invite ? '1' : '0', can.manageMembers ? '1' : '0', can.rename ? '1' : '0', can.transfer ? '1' : '0', can.leave ? '1' : '0', can.billing ? '1' : '0', clean(plan?.plan ?? ''), clean(plan?.editors ?? 0), plan?.pastDue ? '1' : '0', cur, billingMoney(15, cur)].join('\t'))
    for (const one of Array.isArray(tv.members) ? tv.members : []) rows.push(['billingmember', clean(one.userId), clean(one.email), clean(one.name ?? ''), clean(one.role ?? '')].join('\t'))
    for (const one of Array.isArray(tv.invites) ? tv.invites : []) {
      const exp = billingExpiry(one.expiresAt)
      rows.push(['billinginvite', clean(one.id), clean(one.email), clean(one.role ?? ''), clean(exp.text), exp.expired ? '1' : '0'].join('\t'))
    }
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

function hear(message) {
  switch (message.kind) {
    case 'account':
      model.account = { state: message.state ?? 'signed-out', email: message.email ?? '', visitor: message.visitor ?? null }
      send()
      break
    case 'teams':
      model.teams = Array.isArray(message.teams) ? message.teams : []
      model.teamUrl = message.manageUrl ?? ''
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
    case 'profile':
      model.profile = message.profile ?? null
      send()
      break
    case 'billing':
      model.billing = message.billing ?? message.view ?? null
      send()
      break
    case 'team-view':
      model.teamView = message.team ?? message.view ?? null
      send()
      break
    case 'team-invited':
      model.invited = Array.isArray(message.results) ? message.results : []
      model.inviteClear = true
      send()
      break
    case 'support':
      model.support = Array.isArray(message.done) ? message.done : []
      send()
      break
    case 'star-prompt':
      model.star.allowed = Boolean(message.allowed)
      maybeStar()
      send()
      break
    case 'carry':
      model.carry = message.view ?? null
      send()
      break
    case 'pair':
      model.pair = {
        state: message.state ?? 'closed',
        link: message.link ?? '',
        phones: Array.isArray(message.phones) ? message.phones : [],
        loaded: true,
      }
      send()
      break
    case 'cloud-state':
      model.cloud = message.state ?? null
      send()
      break
    case 'ai-credits':
      model.credits = message.credits ?? null
      send()
      break
    case 'history':
      model.star.edited = Array.isArray(message.changes) && message.changes.length > 0
      maybeStar()
      send()
      break
    case 'app':
      if (message.prefs && typeof message.prefs === 'object') {
        model.prefs = message.prefs
        model.star.done = Boolean(message.prefs.starPromptDone)
      }
      send()
      break
  }
}

addEventListener('feega-message', (event) => {
  let message = event.detail
  if (typeof message === 'string') {
    try { message = JSON.parse(message) } catch { return }
  }
  if (!message || typeof message !== 'object') return
  hear(message)
})

const veilStyle = document.createElement('style')
veilStyle.textContent = 'body.rail-veil #access input { pointer-events: none !important } body.rail-veil #talk-composer { visibility: hidden }'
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
    if (message && message.kind === 'rail-desk') {
      globalThis.feegaDesk?.(String(message.act ?? ''))
      return
    }
    if (message && message.kind === 'rail-routines') {
      globalThis.feegaSend?.(JSON.stringify({ kind: 'changes-local', op: 'open' }))
      globalThis.feegaSay?.('changes', ['tool\t3'])
      return
    }
    if (message && message.kind === 'star-done') {
      starClick(Boolean(message.clicked))
      return
    }
    if (message && message.kind === 'rail-link') {
      const url = String(message.url ?? '')
      if (url) globalThis.feegaSend?.(JSON.stringify({ kind: 'external', url }))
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

rawSend = globalThis.feegaSend
globalThis.feegaSend = intercept(rawSend)
