const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const bit = (v) => (v ? '1' : '0')
const row = (...cells) => cells.map(clean).join('\t') + '\t~'
const say = (rows) => { globalThis.feegaSay?.('share', rows) }

const SHAREGAPS_MINUTE_MS = 60000
const SHAREGAPS_HOUR_MS = 3600000
const SHAREGAPS_LIVE_MS = 120000
const SHAREGAPS_SECONDS_PER_MINUTE = 60

function sharegapsExpiryLabel(expiresAt, now) {
  const end = expiresAt ? Date.parse(expiresAt) : NaN
  if (Number.isNaN(end)) return ''
  const minutes = Math.round((end - now) / SHAREGAPS_MINUTE_MS)
  if (minutes <= 0) return 'now'
  const hours = Math.floor(minutes / SHAREGAPS_SECONDS_PER_MINUTE)
  const rest = minutes % SHAREGAPS_SECONDS_PER_MINUTE
  if (hours === 0) return `in ${rest} min`
  return rest === 0 ? `in ${hours} h` : `in ${hours} h ${rest} min`
}

function sharegapsSeen(lastUsedAt, now) {
  if (lastUsedAt === null || lastUsedAt === undefined || lastUsedAt === '') return { live: false, text: 'added, not used yet' }
  const ago = now - Number(lastUsedAt)
  if (ago <= SHAREGAPS_LIVE_MS) return { live: true, text: 'connected now' }
  return { live: false, text: ago < SHAREGAPS_HOUR_MS ? `seen ${Math.round(ago / SHAREGAPS_MINUTE_MS)} min ago` : `seen ${Math.round(ago / SHAREGAPS_HOUR_MS)} h ago` }
}

function sharegapsUntil(expiresAt) {
  const d = new Date(expiresAt)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString()
}

const SHAREGAPS_ECC_M = [
  null,
  [10, [[1, 16]]],
  [16, [[1, 28]]],
  [26, [[1, 44]]],
  [18, [[2, 32]]],
  [24, [[2, 43]]],
  [16, [[4, 27]]],
  [18, [[4, 31]]],
  [22, [[2, 38], [2, 39]]],
  [22, [[3, 36], [2, 37]]],
  [26, [[4, 43], [1, 44]]]
]
const SHAREGAPS_ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]]
const SHAREGAPS_EXP = new Uint8Array(512)
const SHAREGAPS_LOG = new Uint8Array(256)
{
  let x = 1
  for (let i = 0; i < 255; i++) {
    SHAREGAPS_EXP[i] = x
    SHAREGAPS_LOG[x] = i
    x <<= 1
    if (x & 0x100) x ^= 0x11d
  }
  for (let i = 255; i < 512; i++) SHAREGAPS_EXP[i] = SHAREGAPS_EXP[i - 255]
}

const sharegapsMul = (a, b) => (a && b ? SHAREGAPS_EXP[SHAREGAPS_LOG[a] + SHAREGAPS_LOG[b]] : 0)

function sharegapsDivisor(degree) {
  const d = new Array(degree).fill(0)
  d[degree - 1] = 1
  let root = 1
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      d[j] = sharegapsMul(d[j], root)
      if (j + 1 < degree) d[j] ^= d[j + 1]
    }
    root = sharegapsMul(root, 2)
  }
  return d
}

function sharegapsRemainder(data, div) {
  const res = new Array(div.length).fill(0)
  for (const b of data) {
    const f = b ^ res.shift()
    res.push(0)
    for (let i = 0; i < div.length; i++) res[i] ^= sharegapsMul(div[i], f)
  }
  return res
}

function sharegapsMask(m, x, y) {
  if (m === 0) return (x + y) % 2 === 0
  if (m === 1) return y % 2 === 0
  if (m === 2) return x % 3 === 0
  if (m === 3) return (x + y) % 3 === 0
  if (m === 4) return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0
  if (m === 5) return ((x * y) % 2) + ((x * y) % 3) === 0
  if (m === 6) return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0
  return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0
}

function sharegapsPlates(version) {
  const size = 17 + 4 * version
  const m = new Int8Array(size * size).fill(-1)
  const f = new Uint8Array(size * size)
  const set = (x, y, dark) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return
    m[y * size + x] = dark ? 1 : 0
    f[y * size + x] = 1
  }
  const finder = (cx, cy) => {
    for (let dy = -1; dy <= 7; dy++) {
      for (let dx = -1; dx <= 7; dx++) {
        const inside = dx >= 0 && dx <= 6 && dy >= 0 && dy <= 6
        const dark = inside && (dx === 0 || dx === 6 || dy === 0 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4))
        set(cx + dx, cy + dy, dark)
      }
    }
  }
  finder(0, 0)
  finder(size - 7, 0)
  finder(0, size - 7)
  for (let i = 8; i <= size - 9; i++) {
    set(i, 6, i % 2 === 0)
    set(6, i, i % 2 === 0)
  }
  const pos = SHAREGAPS_ALIGN[version]
  for (let i = 0; i < pos.length; i++) {
    for (let j = 0; j < pos.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === pos.length - 1) || (i === pos.length - 1 && j === 0)) continue
      const cx = pos[i]
      const cy = pos[j]
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) === 2 || (dx === 0 && dy === 0))
      }
    }
  }
  const format = []
  for (let i = 0; i <= 5; i++) format.push([8, i])
  format.push([8, 7], [8, 8], [7, 8])
  for (let i = 9; i <= 14; i++) format.push([14 - i, 8])
  for (let i = 0; i <= 7; i++) format.push([size - 1 - i, 8])
  for (let i = 8; i <= 14; i++) format.push([8, size - 15 + i])
  format.push([8, size - 8])
  for (const [x, y] of format) set(x, y, false)
  if (version >= 7) {
    let rem = version
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25)
    const bits = (version << 12) | rem
    for (let i = 0; i < 18; i++) {
      const a = size - 11 + (i % 3)
      const b = Math.floor(i / 3)
      const dark = ((bits >>> i) & 1) !== 0
      set(a, b, dark)
      set(b, a, dark)
    }
  }
  return { size, m, f }
}

function sharegapsDrawFormat(m, size, mask) {
  let rem = mask
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537)
  const bits = ((mask << 10) | rem) ^ 0x5412
  const set = (x, y, dark) => { m[y * size + x] = dark ? 1 : 0 }
  const at = (i) => (((bits >>> i) & 1) !== 0)
  for (let i = 0; i <= 5; i++) set(8, i, at(i))
  set(8, 7, at(6))
  set(8, 8, at(7))
  set(7, 8, at(8))
  for (let i = 9; i <= 14; i++) set(14 - i, 8, at(i))
  for (let i = 0; i <= 7; i++) set(size - 1 - i, 8, at(i))
  for (let i = 8; i <= 14; i++) set(8, size - 15 + i, at(i))
  set(8, size - 8, true)
}

function sharegapsPenalty(m, size) {
  let p = 0
  const at = (x, y) => m[y * size + x]
  for (let y = 0; y < size; y++) {
    let run = 1
    for (let x = 1; x < size; x++) {
      if (at(x, y) === at(x - 1, y)) run++
      else {
        if (run >= 5) p += 3 + run - 5
        run = 1
      }
    }
    if (run >= 5) p += 3 + run - 5
  }
  for (let x = 0; x < size; x++) {
    let run = 1
    for (let y = 1; y < size; y++) {
      if (at(x, y) === at(x, y - 1)) run++
      else {
        if (run >= 5) p += 3 + run - 5
        run = 1
      }
    }
    if (run >= 5) p += 3 + run - 5
  }
  for (let y = 0; y < size - 1; y++) {
    for (let x = 0; x < size - 1; x++) {
      const v = at(x, y)
      if (v === at(x + 1, y) && v === at(x, y + 1) && v === at(x + 1, y + 1)) p += 3
    }
  }
  const patA = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0]
  const patB = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1]
  const match = (a, b) => a.every((v, i) => v === b[i])
  for (let y = 0; y < size; y++) {
    const line = []
    for (let x = 0; x < size; x++) line.push(at(x, y))
    for (let x = 0; x <= size - 11; x++) {
      const w = line.slice(x, x + 11)
      if (match(w, patA) || match(w, patB)) p += 40
    }
  }
  for (let x = 0; x < size; x++) {
    const line = []
    for (let y = 0; y < size; y++) line.push(at(x, y))
    for (let y = 0; y <= size - 11; y++) {
      const w = line.slice(y, y + 11)
      if (match(w, patA) || match(w, patB)) p += 40
    }
  }
  let dark = 0
  for (const v of m) if (v === 1) dark++
  p += Math.floor(Math.abs((dark * 100) / (size * size) - 50) / 5) * 10
  return p
}

function sharegapsQr(text) {
  if (!text) return []
  const bytes = new TextEncoder().encode(text)
  let version = 1
  while (version <= 10) {
    const blocks = SHAREGAPS_ECC_M[version][1]
    const total = blocks.reduce((n, [c, d]) => n + c * d, 0)
    const countBits = version <= 9 ? 8 : 16
    if (4 + countBits + 8 * bytes.length <= total * 8) break
    version++
  }
  if (version > 10) return []
  const [ecPer, blocks] = SHAREGAPS_ECC_M[version]
  const totalData = blocks.reduce((n, [c, d]) => n + c * d, 0)
  const bits = []
  const push = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1) }
  push(4, 4)
  push(bytes.length, version <= 9 ? 8 : 16)
  for (const b of bytes) push(b, 8)
  const cap = totalData * 8
  for (let i = 0; i < Math.min(4, cap - bits.length); i++) bits.push(0)
  while (bits.length % 8) bits.push(0)
  const data = []
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j]
    data.push(b)
  }
  const pads = [0xec, 0x11]
  let pi = 0
  while (data.length < totalData) data.push(pads[pi++ % 2])
  const div = sharegapsDivisor(ecPer)
  const dataBlocks = []
  const eccBlocks = []
  let off = 0
  for (const [count, len] of blocks) {
    for (let i = 0; i < count; i++) {
      const chunk = data.slice(off, off + len)
      off += len
      dataBlocks.push(chunk)
      eccBlocks.push(sharegapsRemainder(chunk, div))
    }
  }
  const inter = []
  const maxData = Math.max(...dataBlocks.map((b) => b.length))
  for (let i = 0; i < maxData; i++) for (const b of dataBlocks) if (i < b.length) inter.push(b[i])
  for (let i = 0; i < ecPer; i++) for (const e of eccBlocks) inter.push(e[i])
  const size = 17 + 4 * version
  const base = sharegapsPlates(version)
  let best = null
  let bestPen = Infinity
  for (let mask = 0; mask < 8; mask++) {
    const m = base.m.slice()
    const f = base.f
    let bi = 0
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5
      for (let vert = 0; vert < size; vert++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j
          const upward = ((right + 1) & 2) === 0
          const y = upward ? size - 1 - vert : vert
          if (f[y * size + x]) continue
          let v = (inter[bi >>> 3] >>> (7 - (bi & 7))) & 1
          if (sharegapsMask(mask, x, y)) v ^= 1
          m[y * size + x] = v
          bi++
        }
      }
    }
    sharegapsDrawFormat(m, size, mask)
    const pen = sharegapsPenalty(m, size)
    if (pen < bestPen) {
      bestPen = pen
      best = m
    }
  }
  const rows = []
  for (let y = 0; y < size; y++) {
    let s = ''
    for (let x = 0; x < size; x++) s += best[y * size + x] ? '1' : '0'
    rows.push(s)
  }
  return rows
}

function agoOf(at, now) {
  if (!at) return ''
  const age = now - at
  if (age < 60000) return 'just now'
  if (age < 3600000) return Math.floor(age / 60000) + ' min ago'
  if (age < 86400000) return Math.floor(age / 3600000) + ' h ago'
  return Math.floor(age / 86400000) + ' d ago'
}

function shareRows(m) {
  const visitors = Array.isArray(m.visitors) ? m.visitors : []
  const now = Date.now()
  const out = [row('share', m.state, bit(m.available), m.name, m.visibility, bit(m.orgSharing), bit(m.linkSharing), m.teamUrl, m.upgradeUrl, m.url, m.expiresAt, bit(m.notice), m.error, m.cloudProject, sharegapsExpiryLabel(m.expiresAt, now))]
  for (const line of sharegapsQr(m.url)) out.push(row('qrrow', line))
  for (const v of visitors) out.push(row('visitor', v.userId, v.name, v.role, bit(v.guest)))
  return out
}

function publishRows(m) {
  const targets = Array.isArray(m.targets) ? m.targets : []
  const out = [row('publish', m.running, m.failed?.target)]
  for (const t of targets) out.push(row('target', t.target, bit(t.ready), t.url, t.at, agoOf(t.at, Date.now()), t.by, t.changes, t.prompt))
  for (const line of m.failed?.log ?? []) out.push(row('log', line))
  return out
}

function teamRows(m) {
  const teams = Array.isArray(m.teams) ? m.teams : []
  const out = [row('teams', m.manageUrl)]
  for (const t of teams) out.push(row('team', t.id, t.name, t.role, bit(t.active)))
  return out
}

function pairRows(m) {
  const phones = Array.isArray(m.phones) ? m.phones : []
  const now = Date.now()
  const out = [row('pair', m.state, m.link)]
  if (m.state === 'ready' && m.link) for (const line of sharegapsQr(m.link)) out.push(row('pqrow', line))
  for (const p of phones) {
    const seen = sharegapsSeen(p.lastUsedAt, now)
    out.push(row('phone', p.id, p.name, p.lastUsedAt ?? '', seen.text, bit(seen.live)))
  }
  return out
}

function handoffRows(m) {
  const f = m.facts ?? {}
  const out = [row('handoff', f.site, f.code, f.framework, f.headers, f.feega, f.studio, f.role)]
  for (const s of f.sites ?? []) out.push(row('hsite', s.origin, s.source))
  for (const k of f.keyNames ?? []) out.push(row('hkey', k))
  return out
}

function sharegapsTime(time) {
  const d = new Date(Number(time) || 0)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function contentRows(m) {
  const s = m.state ?? {}
  const policy = s.policy ?? {}
  const entries = Array.isArray(s.entries) ? s.entries : []
  const out = [row('cstate', bit((s.problems ?? []).length === 0), s.deploy, s.site, bit(s.remote), policy.text, policy.link, policy.image, policy['data-write'], policy['new-block'])]
  for (const e of entries) {
    out.push(row('centry', e.id, e.status, e.text, sharegapsTime(e.time), e.by, e.commit ?? '', e.branch ?? '', e.note ?? '', (e.fields ?? []).length))
    for (const f of e.fields ?? []) out.push(row('cfield', e.id, f.label, f.was, f.now))
  }
  return out
}

addEventListener('feega-message', (event) => {
  const m = event.detail
  if (!m || typeof m !== 'object') return
  if (m.kind === 'share') say(shareRows(m))
  else if (m.kind === 'publish') say(publishRows(m))
  else if (m.kind === 'account') say([row('account', m.state, m.email, m.visitor?.role, m.visitor?.kind, m.visitor?.url)])
  else if (m.kind === 'profile') say([row('profile', bit(m.profile?.canInvite), ...(m.profile?.roles ?? []))])
  else if (m.kind === 'teams') say(teamRows(m))
  else if (m.kind === 'pair') say(pairRows(m))
  else if (m.kind === 'handoff-facts') say(handoffRows(m))
  else if (m.kind === 'team-invited') say((m.results ?? []).map((r) => row('invited', r.email, r.message || (r.ok ? 'invited' : 'not sent'), bit(r.ok))))
  else if (m.kind === 'cloud-state') say([row('cloud', bit(m.state?.clientPreview !== false))])
  else if (m.kind === 'client-preview-answer') {
    if (m.error) say([row('previewerr', m.error)])
    else if (m.preview) say([row('preview', m.preview.id, m.preview.url, sharegapsUntil(m.preview.expiresAt), ...(m.notices ?? []))])
    else say([row('previewnone')])
  } else if (m.kind === 'invite-prepared') {
    const s = m.state ?? {}
    say([row('inviteprep', bit(Boolean(m.state)), s.repo ?? '', s.branch ?? '', s.site ?? '', (s.keyNames ?? []).join(' '), m.problem?.message ?? '', m.problem?.action ?? '')])
  } else if (m.kind === 'invite-account-state') {
    const a = m.account ?? {}
    say([row('inviteacct', bit(a.ok), a.ok ? a.role ?? '' : a.message ?? '', a.ok ? '' : a.action ?? '')])
  } else if (m.kind === 'invite-step') {
    say([row('invitestep', m.report?.step, m.report?.result, m.report?.text, m.report?.who ?? '')])
  } else if (m.kind === 'invite-done') say([row('invitedone', m.studio ?? '')])
  else if (m.kind === 'content-state') say(contentRows(m))
})
