const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const bit = (v) => (v ? '1' : '0')
const row = (...cells) => cells.map(clean).join('\t') + '\t~'
const say = (rows) => { globalThis.feegaSay?.('share', rows) }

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
  const out = [row('share', m.state, bit(m.available), m.name, m.visibility, bit(m.orgSharing), bit(m.linkSharing), m.teamUrl, m.upgradeUrl, m.url, m.expiresAt, bit(m.notice), m.error, m.cloudProject)]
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
  const out = [row('pair', m.state, m.link)]
  for (const p of phones) out.push(row('phone', p.id, p.name, p.lastUsedAt))
  return out
}

function handoffRows(m) {
  const f = m.facts ?? {}
  const out = [row('handoff', f.site, f.code, f.framework, f.headers, f.feega, f.studio, f.role)]
  for (const s of f.sites ?? []) out.push(row('hsite', s.origin, s.source))
  for (const k of f.keyNames ?? []) out.push(row('hkey', k))
  return out
}

addEventListener('feega-message', (event) => {
  const m = event.detail
  if (!m || typeof m !== 'object') return
  if (m.kind === 'share') say(shareRows(m))
  else if (m.kind === 'publish') say(publishRows(m))
  else if (m.kind === 'account') say([row('account', m.state, m.email)])
  else if (m.kind === 'profile') say([row('profile', bit(m.profile?.canInvite), ...(m.profile?.roles ?? []))])
  else if (m.kind === 'teams') say(teamRows(m))
  else if (m.kind === 'pair') say(pairRows(m))
  else if (m.kind === 'handoff-facts') say(handoffRows(m))
  else if (m.kind === 'team-invited') say((m.results ?? []).map((r) => row('invited', r.email, r.message || (r.ok ? 'invited' : 'not sent'), bit(r.ok))))
})
