import {
  PLATFORMS,
  COST_STATUSES,
  INFLUENCER_STAGES,
  INFLUENCER_EVENT_LABELS,
  platformLabel,
  influencerStageLabel
} from './crm-labels.js'

const ADMIN_ROOT = '/app/admin'
const STATS_HOME = `${ADMIN_ROOT}/stats`
const CRM_HOME = `${ADMIN_ROOT}/crm`

const STATS_PAGES = [
  ['', 'Overview'],
  ['/growth', 'Growth'],
  ['/adoption', 'Adoption'],
  ['/collaboration', 'Collaboration'],
  ['/geography', 'Geography'],
  ['/realtime', 'Realtime'],
  ['/retention', 'Retention'],
  ['/usage', 'Usage'],
  ['/projects', 'Projects'],
  ['/billing', 'Billing'],
  ['/sandboxes', 'Sandboxes'],
  ['/traffic', 'Traffic'],
  ['/funnel', 'Funnel'],
  ['/errors', 'Errors'],
  ['/sources', 'Sources'],
  ['/devices', 'Internal devices']
]

const CRM_PAGES = [
  ['', 'Today'],
  ['/contacts', 'Contacts'],
  ['/pipeline', 'Pipeline'],
  ['/influencers', 'Influencers'],
  ['/templates', 'Email templates'],
  ['/import', 'Import']
]

const RANGE_TITLES = { '7d': '7 days', '30d': '30 days', '90d': '90 days' }
const KEEP_PARAMS = ['range', 'from', 'to', 'internal']
const INTERNAL_PARAMS = ['q', 'stage', 'tag', 'score', 'event', 'class', 'surface', 'os', 'framework', 'platform', 'cost_status']
const BUDGET_ALERT_GB = 5
const MICROS_PER_DOLLAR = 1_000_000
const DAYS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTHS_SHORT_DAY = 10
const MAX_LINES = 500

const trimmed = (path) => (path.length > 1 ? path.replace(/\/+$/, '') : path)

export const STAGES = [
  ['lead', 'Lead'],
  ['contacted', 'Contacted'],
  ['replied', 'Replied'],
  ['call_booked', 'Demo'],
  ['call_done', 'Demo done'],
  ['trial', 'Pilot'],
  ['paying', 'Won'],
  ['lost', 'Lost']
]

const CHANNELS = [
  ['email', 'Email'],
  ['linkedin', 'LinkedIn'],
  ['x', 'X'],
  ['contact_form', 'Contact form']
]

const PARTIES = [
  ['person', 'Person'],
  ['company', 'Company']
]

export const EVENT_KINDS = [
  ['email_sent', 'Email sent'],
  ['follow_up', 'Follow-up'],
  ['reply', 'Reply'],
  ['call', 'Demo'],
  ['note', 'Note'],
  ['stage_change', 'Stage']
]

const stageLabel = (id) => STAGES.find((entry) => entry[0] === id)?.[1] ?? id
const channelLabel = (id) => CHANNELS.find((entry) => entry[0] === id)?.[1] ?? id

export const crmStageLabel = stageLabel

function titleFrom(prefix, pages, path) {
  for (const [suffix, label] of pages) {
    if (path === `${prefix}${suffix}`) return label
  }
  return null
}

export function adminTitle(path) {
  const clean = trimmed(path)
  const stats = titleFrom(STATS_HOME, STATS_PAGES, clean)
  if (stats) return stats
  const crm = titleFrom(CRM_HOME, CRM_PAGES, clean)
  if (crm) return crm
  if (clean.startsWith(`${CRM_HOME}/contacts/`)) return 'Contacts'
  if (clean.startsWith(`${CRM_HOME}/influencers/simulate`)) return 'Simulate a budget'
  if (clean.startsWith(`${CRM_HOME}/influencers/`)) return 'Influencers'
  return 'Admin'
}

export function adminSection(path) {
  return trimmed(path).startsWith(CRM_HOME) ? 'crm' : 'stats'
}

const blank = (value) => (value === null || value === undefined ? '' : String(value))
const euro = (value) => `€${Math.round(Number(value) || 0).toLocaleString('en-GB')}`
const shortDay = (value) => {
  if (!value) return '—'
  const [, month, day] = String(value).slice(0, MONTHS_SHORT_DAY).split('-').map(Number)
  return `${DAYS[month - 1]} ${day}`
}
const stamp = (ms) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ')
const dollars = (micros) => `$${(micros / MICROS_PER_DOLLAR).toFixed(2)}`
const percent = (value) => (value === null || value === undefined ? '—' : `${value}%`)
const whole = (value) => Math.round(Number(value) || 0).toLocaleString('en')

const note = (text, tone = 'plain') => ({ kind: 'note', text, tone })
const heading = (text, level = 2) => ({ kind: 'heading', text, level })
const tiles = (items) => ({ kind: 'tiles', items })
const chart = (label, points, extra = {}) => ({
  kind: 'chart',
  label,
  points: points.map((point) => ({
    day: blank(point.day),
    value: Number(point.value) || 0,
    total: point.total === undefined ? null : Number(point.total) || 0,
    partial: Boolean(point.partial),
    note: blank(point.note)
  })),
  valueKind: extra.money ? 'money' : 'count',
  currency: extra.currency ?? '',
  unit: extra.unit ?? 'day',
  valueName: extra.valueName ?? 'Per day',
  totalName: extra.totalName ?? 'Cumulative',
  noteName: extra.noteName ?? ''
})
const cell = (text, href = '', external = false) => ({ text: blank(text), href: blank(href), external: Boolean(external) })
const table = (title, columns, rows) => ({ kind: 'table', title: blank(title), columns: columns.map(blank), rows })
const rowOf = (...cells) => ({ cells: cells.map((one) => (typeof one === 'object' && one !== null ? cell(one.text, one.href, one.external) : cell(one))) })
const bars = (title, rows) => ({ kind: 'bars', title, head: '', rows })
const links = (title, items) => ({ kind: 'links', title, items: items.map((one) => ({ label: one.label, href: one.href, active: Boolean(one.active), external: Boolean(one.external) })) })
const timeline = (items) => ({ kind: 'timeline', items })
const previewBlock = (subject, body) => ({ kind: 'preview', subject, body })
const prepared = (subject, body) => ({ kind: 'prepared', subject, body })

const field = (name, label, type, value = '', extra = {}) => ({
  name,
  label,
  type,
  value: blank(value),
  options: extra.options ?? [],
  optionLabels: extra.optionLabels ?? [],
  placeholder: extra.placeholder ?? '',
  required: Boolean(extra.required),
  checked: Boolean(extra.checked)
})

const select = (name, label, entries, value, extra = {}) => field(name, label, 'select', value, { options: entries.map((entry) => entry[0]), optionLabels: entries.map((entry) => entry[1]), ...extra })
const hidden = (name, value) => field(name, '', 'hidden', value)
const text = (name, label, value = '', extra = {}) => field(name, label, extra.type ?? 'text', value, extra)
const textarea = (name, label, value = '', extra = {}) => field(name, label, 'textarea', value, extra)
const number = (name, label, value = '', extra = {}) => field(name, label, 'number', value, extra)
const date = (name, label, value = '', extra = {}) => field(name, label, 'date', value, extra)
const checkbox = (name, label, checked, extra = {}) => field(name, label, 'checkbox', extra.value ?? '', { ...extra, checked: Boolean(checked) })
const file = (name, label) => field(name, label, 'file')

const form = (id, action, method, submit, fields, extra = {}) => ({
  kind: 'form',
  form: {
    id,
    action,
    method,
    submit,
    auto: Boolean(extra.auto),
    fields: fields.filter(Boolean),
    confirm: extra.confirm ?? ''
  }
})

const linkHref = (path, search = {}) => {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(search)) if (value !== undefined && value !== null && value !== '') params.set(key, String(value))
  const query = params.toString()
  return query ? `${path}?${query}` : path
}

function searchParamsOf(search) {
  return new URLSearchParams(String(search ?? '').replace(/^\?/, ''))
}

export function formQuery(fields) {
  const params = new URLSearchParams()
  for (const one of fields) {
    if (one.type === 'checkbox' && !one.checked) continue
    const value = blank(one.value)
    if (value === '' && one.type !== 'hidden') continue
    params.append(one.name, value)
  }
  return params.toString()
}

function keptQuery(search, names) {
  const params = searchParamsOf(search)
  const kept = new URLSearchParams()
  for (const name of names) {
    for (const value of params.getAll(name)) kept.append(name, value)
  }
  return kept.toString()
}

export function rangeFilter(range, keep = '') {
  const kept = searchParamsOf(keep)
  const linksOut = []
  for (const preset of ['7d', '30d', '90d']) {
    const params = new URLSearchParams([['range', preset], ...kept])
    linksOut.push({ label: RANGE_TITLES[preset], href: `?${params.toString()}`, active: range?.preset === preset, external: false })
  }
  const fields = [hidden('range', 'custom')]
  for (const [name, value] of kept) fields.push(hidden(name, value))
  fields.push(date('from', 'From', range?.from ?? '', { required: true }))
  fields.push(date('to', 'To', range?.to ?? '', { required: true }))
  return {
    links: linksOut,
    form: {
      id: 'range-custom',
      action: '',
      method: 'GET',
      submit: 'Apply',
      auto: false,
      fields,
      confirm: ''
    }
  }
}

function rangeBlock(range, search) {
  if (!range) return null
  const kept = keptQuery(search, KEEP_PARAMS.filter((name) => name !== 'range' && name !== 'from' && name !== 'to' && name !== 'internal'))
  const filter = rangeFilter(range, kept)
  return { kind: 'range', filter }
}

function internalToggle(range, internal, search) {
  if (!internal) return null
  const entries = [['exclude', 'Excluded'], ['include', 'Included']]
  const base = { range: range?.preset ?? '30d' }
  if (range?.preset === 'custom') {
    base.from = range.from
    base.to = range.to
  }
  const extra = keptQuery(search, INTERNAL_PARAMS)
  const linkTo = (choice) => {
    const params = new URLSearchParams(base)
    if (choice === 'include') params.set('internal', 'include')
    const query = `${params.toString()}${extra ? `&${extra}` : ''}`
    return `?${query}`
  }
  return {
    kind: 'links',
    title: 'Internal and bots',
    items: entries.map(([id, label]) => ({ label, href: linkTo(id), active: internal.scope === id, external: false }))
  }
}

export function tableFromRows(title, columns, rows, extra = {}) {
  return table(title, columns, (rows ?? []).map((source) => ({
    cells: columns.map((column, at) => {
      const key = extra.keys?.[at] ?? Object.keys(source ?? {})[at]
      const value = Array.isArray(source) ? source[at] : source?.[key]
      const href = extra.link && extra.link.column === at ? blank(extra.link.href(source)) : ''
      return cell(typeof value === 'object' && value !== null ? value.text ?? '' : value, href, extra.link?.external ?? false)
    })
  })))
}

const FAILED = (what = "Couldn't load this table.") => note(what)
const FAILED_CHART = note("Couldn't load these charts.")

function statsNav(current, search) {
  return { kind: 'side', section: 'stats', current, search }
}

function crmNav(current, search) {
  return { kind: 'side', section: 'crm', current, search }
}

function noteResult(formResult) {
  const out = []
  if (!formResult) return out
  if (formResult.error) out.push(note(String(formResult.error), 'error'))
  if (formResult.added !== undefined) out.push(note(`Added ${formResult.added}. Duplicates ${formResult.duplicates}. Skipped ${formResult.skipped}.`))
  return out
}

function growthTitle(metric) {
  return { installs: 'Installs', devices: 'Devices', users: 'Users', teams: 'Teams' }[metric] ?? metric
}

function metricCharts(items, titles, sources, notes) {
  const out = []
  for (const item of items ?? []) {
    out.push(heading(titles[item.metric] ?? item.metric))
    if (item.series) {
      out.push(chart(`${titles[item.metric] ?? item.metric} per day and cumulative`, item.series.map((point) => ({ day: point.day, value: point.count, total: point.total }))))
      const sourceNote = sources?.[item.metric]
      out.push(note(`${item.metric}: ${item.inRange} in this range, ${item.ever} ever.${sourceNote ? ` ${sourceNote}` : ''}${notes?.[item.metric] ? ` ${notes[item.metric]}` : ''}`))
    } else {
      out.push(note(`${item.metric}: Couldn't load this metric.`))
    }
  }
  return out
}

function statsOverview(data, search) {
  const blocks = []
  const latest = (rows, key) => [...(rows ?? [])].sort((a, b) => blank(key(b)).localeCompare(blank(key(a))))[0]
  const day = latest(data.active?.day, (row) => row.period)
  const week = latest(data.active?.week, (row) => row.period)
  const signup = latest(data.signups, (row) => row.week)
  const items = [
    ['Active now', data.insights?.activeNow?.count],
    ['Active, latest day', day?.installs],
    ['Active, latest week', week?.installs],
    ['Sign-ups, latest week', signup?.total],
    ['Installs, ever', data.reach?.installs],
    ['Devices, ever', data.reach?.devices]
  ].filter(([, value]) => value !== undefined).map(([label, value]) => ({ label, value: whole(value) }))
  if (items.length) blocks.push(tiles(items))
  blocks.push(heading('Active installs per day, last 30 days'))
  if (data.active) {
    blocks.push(table('Active installs per day, last 30 days', ['Day', 'Active', 'Signed in', 'Anonymous'], (data.active.day ?? []).map((row) => rowOf(row.period, row.installs, row.signed_in, row.anonymous))))
    blocks.push(heading('Active installs per week'))
    blocks.push(table('Active installs per week', ['Week', 'Active', 'Signed in', 'Anonymous'], (data.active.week ?? []).map((row) => rowOf(row.period, row.installs, row.signed_in, row.anonymous))))
  } else {
    blocks.push(FAILED_CHART)
  }
  blocks.push(heading('Returning installs and edits per week'))
  if (data.engagement) {
    blocks.push(table('Returning installs and edits per week', ['Week', 'Active', 'Returning', 'Returning %', 'Edits', 'Edits per active', 'Installs editing'], data.engagement.map((row) => rowOf(row.week, row.active, row.returning_installs, `${row.returningShare}%`, row.edits, row.editsPerInstall, row.editors))))
    blocks.push(note('Returning: active in an earlier week or on 2+ days. Installs with over 200 edits in a day are excluded.'))
  } else {
    blocks.push(FAILED_CHART)
  }
  return blocks
}

function statsGrowth(data) {
  const blocks = [
    ...metricCharts(data.growth, { installs: 'Installs', devices: 'Devices', users: 'Users', teams: 'Teams' }),
    heading('Sign-ups per week')
  ]
  if (data.signups) {
    blocks.push(table('Sign-ups per week', ['Week', 'Real', 'Confirmed', 'Blocked domains'], data.signups.map((row) => rowOf(row.week, row.total, row.confirmed, row.blocked ?? '-'))))
  } else {
    blocks.push(FAILED())
  }
  return blocks
}

const ADOPTION_TITLES = {
  relayShares: 'Shared a relay link',
  collaborations: 'Collaborated in real time',
  cloudProjects: 'Opened a Cloud project',
  firstEdits: 'Made a first edit',
  signIns: 'Signed in',
  githubConnections: 'Connected GitHub'
}

const ADOPTION_SOURCES = {
  relayShares: 'Distinct people who started a relay share, by the day of their first one.',
  collaborations: 'Relay sessions a guest joined, by the day of the first join.',
  cloudProjects: 'Teams that created a Cloud project, by the day of their first.',
  firstEdits: 'Installs with a first edit event.',
  signIns: 'Installs with a sign in event.',
  githubConnections: 'People who connected GitHub.'
}

function statsAdoption(data) {
  const blocks = metricCharts(data.adoption, ADOPTION_TITLES, ADOPTION_SOURCES, null)
  blocks.push(heading('Not tracked yet'))
  for (const item of data.notTracked ?? []) blocks.push(note(`${item.label}. Add event: ${item.event}`))
  return blocks
}

const COLLAB_SECTIONS = [
  {
    id: 'invites',
    title: 'Team invites',
    charts: [
      ['invitesEmail', 'Invites sent by email', 'Email invites created. A revoked invite is deleted, so it is not counted.'],
      ['invitesLink', 'Invite links created', 'Team invite links created.'],
      ['invitesAccepted', 'Email invites accepted', 'By the day of acceptance. Link joins are not recorded.'],
      ['invitesActive', 'Accepted invites who are still team members', 'Accepted email invites whose address matches a current member of that team.']
    ],
    tiles: (collab) => [
      [collab.series.invitesEmail?.inRange, 'Email invites sent'],
      [collab.series.invitesLink?.inRange, 'Invite links created'],
      [collab.series.invitesAccepted?.inRange, 'Accepted'],
      [collab.figures.inviteAcceptance === null || collab.figures.inviteAcceptance === undefined ? '-' : `${collab.figures.inviteAcceptance}%`, 'Acceptance of invites sent in range'],
      [collab.figures.invitesPending, 'Pending now']
    ]
  },
  {
    id: 'shares',
    title: 'Live share links',
    charts: [
      ['shares', 'Share links created', 'Relay sessions started.'],
      ['sharesLink', 'Anyone with the link', 'Visibility link.'],
      ['sharesOrg', 'Collaborators only', 'Visibility org.'],
      ['sharesCloud', 'From Cloud', 'Sessions of a Cloud team project.'],
      ['sharesEditor', 'From the editor', 'Every other session: extension, npx or desktop.']
    ],
    tiles: (collab) => [
      [collab.series.shares?.inRange, 'Share links created'],
      [collab.series.sharesLink?.inRange, 'Anyone with the link'],
      [collab.series.sharesOrg?.inRange, 'Collaborators only'],
      [collab.series.sharesCloud?.inRange, 'From Cloud']
    ]
  },
  {
    id: 'visitors',
    title: 'Visitors of shared projects',
    charts: [
      ['visitors', 'Unique signed-in visitors', 'Each person once, on the day of their first join. The host is not a visitor.'],
      ['visitsViewer', 'Opened as viewer', 'Joins with the viewer role.'],
      ['visitsEditor', 'Opened as editor', 'Joins with the editor role.'],
      ['promotions', 'Promoted to editor', 'Inferred: an editor in a session opened for viewers.']
    ],
    tiles: (collab) => [
      [collab.series.visitors?.inRange, 'Unique visitors'],
      [collab.series.visitsViewer?.inRange, 'Viewer joins'],
      [collab.series.visitsEditor?.inRange, 'Editor joins'],
      [collab.series.promotions?.inRange, 'Promoted to editor'],
      [collab.figures.visitsPerSession ?? '-', 'Visits per visited session']
    ]
  },
  {
    id: 'collaboration',
    title: 'Real collaboration',
    charts: [['collaborations', 'Sessions with someone else in', 'Sessions where at least one person other than the host joined, by start day.']],
    tiles: (collab) => [
      [collab.series.collaborations?.inRange, 'Sessions with someone else'],
      [collab.figures.avgParticipants ?? '-', 'People per session, host included'],
      [collab.figures.medianMinutes === null || collab.figures.medianMinutes === undefined ? '-' : `${collab.figures.medianMinutes} min`, 'Median session length']
    ]
  },
  {
    id: 'virality',
    title: 'Virality',
    charts: [['signedUpToJoin', 'Signed up to join a share', 'Visitors whose account was created less than a day before they joined. A proxy for guests who made an account.']],
    tiles: (collab) => [[collab.series.signedUpToJoin?.inRange, 'Signed up to join']]
  },
  {
    id: 'comments',
    title: 'Comments',
    charts: [['comments', 'Comments added in shared sessions', 'Comments and replies.']],
    tiles: (collab) => [[collab.series.comments?.inRange, 'Comments added']]
  }
]

function statsCollaboration(data) {
  const collab = data.collab
  if (!collab) return [note("Couldn't load the collaboration metrics.")]
  const blocks = []
  for (const section of COLLAB_SECTIONS) {
    blocks.push(heading(section.title))
    blocks.push(tiles(section.tiles(collab).map(([value, label]) => ({ value: whole(value ?? 0), label }))))
    for (const [metric, title, textNote] of section.charts) {
      const item = collab.series?.[metric] ?? { series: [], inRange: 0, ever: 0 }
      blocks.push(heading(title, 3))
      blocks.push(chart(`${title} per day and cumulative`, (item.series ?? []).map((point) => ({ day: point.day, value: point.count, total: point.total }))))
      blocks.push(note(`${item.inRange} in this range, ${item.ever} ever. ${textNote}`))
    }
    for (const item of (collab.notTracked ?? []).filter((one) => one.section === section.id)) {
      blocks.push(note(`Not tracked yet: ${item.label}. ${item.event}`, 'unavailable'))
    }
  }
  return blocks
}

function statsGeography(data) {
  if (!data.insights) return [heading('Where installs are'), FAILED_CHART]
  const names = new Intl.DisplayNames(['en'], { type: 'region' })
  const countryName = (code) => {
    if (code === 'Unknown') return 'Unknown'
    try { return names.of(code) ?? code } catch { return code }
  }
  const top = Math.max(1, ...(data.insights.countries ?? []).map((row) => row.installs))
  return [
    heading('Where installs are'),
    ...(data.insights.countries?.length
      ? [bars('', data.insights.countries.map((row) => ({ label: countryName(row.country), count: whole(row.installs), share: `${row.share}%`, rate: '', width: row.installs / top, active: -1, detail: `${countryName(row.country)}: ${row.installs} installs, ${row.share}% of the total` })))]
      : [note('No activity in this range.')]),
    note('Distinct installs seen in the range, by the country of their latest event.')
  ]
}

function statsRealtime(data) {
  if (!data.insights) return [FAILED_CHART]
  const minutes = 30
  const series = data.insights.activeNow?.series ?? []
  return [
    tiles([{ label: 'Active now', value: whole(data.insights.activeNow?.count ?? 0) }]),
    heading('Installs seen per minute, last 30 minutes'),
    chart('Installs seen per minute', series.map((value, index) => ({ day: `-${minutes - 1 - index}m`, value })), { unit: 'minute', valueName: 'Installs per minute' }),
    note('Active now: installs with an event in the last 5 minutes. Reload the page to refresh.')
  ]
}

function statsRetention(data, search) {
  const blocks = []
  if (data.insights) {
    const activated = data.insights.activated
    blocks.push(heading('Activated retention', 2))
    if (activated) {
      blocks.push(...retentionActivated(activated))
    } else {
      blocks.push(note('Activated retention needs the database update that is not applied yet.', 'unavailable'))
    }
  }
  blocks.push(heading('Stickiness'))
  if (data.insights?.stickiness) {
    blocks.push(table('Stickiness', ['Metric', 'Value'], data.insights.stickiness.map((row) => rowOf(row.label ?? row.metric ?? '', row.value ?? row.rate ?? ''))))
  } else {
    blocks.push(note('Stickiness needs the admin_stickiness database function.', 'unavailable'))
  }
  blocks.push(heading('All installs, any activity'))
  if (data.insights?.retention) {
    const fields = []
    fields.push(hidden('range', data.range?.preset ?? '30d'))
    if (data.range?.preset === 'custom') { fields.push(hidden('from', data.range.from), hidden('to', data.range.to)) }
    if (data.internal?.scope && data.internal.scope !== 'exclude') fields.push(hidden('internal', data.internal.scope))
    for (const item of retentionFilterFields(data.insights.retention)) fields.push(select(item.name, item.label, item.options.map((option) => [option.value, option.label]), item.value, { disabled: !data.insights.retention.extended }))
    blocks.push(form('retention-filters', '', 'GET', '', fields))
    blocks.push(note(`Measured on: ${summaryOf(data.insights.retention.applied)}.`))
    if (data.internal?.scope === 'exclude' && !data.insights.retention.internal) blocks.push(note('Internal devices are not left out yet: the database update is not applied.', 'unavailable'))
  }
  blocks.push(heading('Daily retention'))
  if (data.insights) {
    const daily = data.insights.dailyRetention ?? []
    blocks.push(table('Daily retention', ['Day', 'Eligible', 'Retained', 'Rate'], daily.map((row) => rowOf(row.day, row.eligible, row.retained, `${row.rate}%`))))
    blocks.push(...retentionTiles(data.insights.dailyRetention ?? [], data.insights.weeklyCohorts ?? []))
    blocks.push(note('Cohort members seen again exactly N days after their cohort day. Those too young for day N are left out.'))
    blocks.push(heading('Weekly cohorts'))
    blocks.push(cohortRows(data.insights.weeklyCohorts ?? []))
    blocks.push(note('Share of the cohort active in the Nth week after its first week. A week shows once it is over.'))
    blocks.push(heading('Benchmarks'))
    if (data.insights.retention) blocks.push(note(`Graded on: ${summaryOf(data.insights.retention.applied)}.`))
  } else {
    blocks.push(FAILED_CHART)
  }
  blocks.push(heading('Funnel, installs first seen in the last 30 days'))
  if (data.funnel) blocks.push(table('Funnel', ['Step', 'Installs', 'Of first seen'], data.funnel.map((row) => rowOf(row.step, row.installs, `${row.percent}%`))))
  else blocks.push(FAILED())
  blocks.push(heading('Retention by weekly cohort'))
  if (data.retention) blocks.push(table('Retention by weekly cohort', ['Cohort', 'Installs', '+1', '+2', '+4', '+8'], data.retention.map((row) => rowOf(row.cohort, row.installs, `${row.w1}%`, `${row.w2}%`, `${row.w4}%`, `${row.w8}%`))))
  else blocks.push(FAILED())
  return blocks
}

function retentionActivated(activated) {
  const out = [note('Activated retention is the share of installs that edit again in their first weeks.')]
  if (!activated.internal) out.push(note('Internal devices are not left out yet: the database update is not applied.', 'unavailable'))
  const counted = (activated.cohorts ?? []).reduce((sum, cohort) => sum + cohort.installs, 0)
  if (counted === 0) out.push(note('No device has made a first edit with a device id yet. Device ids reach events from 5 December 2026, so this fills up as people update.'))
  const weeks = activated.weeks ?? []
  if (weeks.length) {
    out.push(tiles(weeks.map((week) => ({ label: `W${week}`, value: `${cohortAverage(activated.cohorts ?? [], week) ?? 'No data'}%` }))))
  }
  out.push(table('Activated retention cohorts', ['Week', 'Devices', 'W1', 'W2'], (activated.cohorts ?? []).map((cohort) => rowOf(cohort.week, cohort.installs, ...(cohort.cells ?? []).slice(0, 2).map((item) => (item.rate === null ? '-' : `${item.rate}%`))))))
  return out
}

function cohortAverage(cohorts, week) {
  const values = cohorts.map((cohort) => cohort.cells?.find((item) => item.week === week)?.rate).filter((rate) => rate !== null && rate !== undefined)
  if (!values.length) return null
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)
}

const RETENTION_FILTERS = [
  { name: 'unit', label: 'Count', options: [['installs', 'Installs'], ['devices', 'Devices']] },
  { name: 'population', label: 'Who', options: [['all', 'Everyone'], ['signed_in', 'Signed in'], ['anonymous', 'Anonymous']] },
  { name: 'entry', label: 'Becomes a user', options: [['any', 'First seen'], ['project', 'Project detected'], ['element', 'Element selected'], ['edit', 'First edit']] },
  { name: 'return', label: 'Came back', options: [['any', 'Any event'], ['opened', 'Opened the editor'], ['edit', 'Made an edit']] },
  { name: 'ci', label: 'CI runs', options: [['exclude', 'Excluded'], ['include', 'Included']] }
]

function retentionFilterFields(retention) {
  const requested = retention.requested ?? {}
  const applied = retention.applied ?? requested
  return RETENTION_FILTERS.map((entry) => ({
    name: entry.name,
    label: entry.label,
    value: applied[entry.name] ?? requested[entry.name] ?? entry.options[0][0],
    options: entry.options
  }))
}

const RETENTION_SUMMARY = {
  unit: { installs: 'installs', devices: 'devices' },
  population: { all: 'all installs', signed_in: 'signed in', anonymous: 'anonymous' },
  entry: { any: 'cohort from first seen', project: 'cohort from project detected', element: 'cohort from element selected', edit: 'cohort from first edit' },
  return: { any: 'return on any event', opened: 'return on opening the editor', edit: 'return on an edit' },
  ci: { exclude: 'CI excluded', include: 'CI included' }
}

function summaryOf(applied) {
  const parts = RETENTION_FILTERS.map((entry) => RETENTION_SUMMARY[entry.name]?.[applied?.[entry.name]] ?? null).filter(Boolean).join(', ')
  return parts ? parts.charAt(0).toUpperCase() + parts.slice(1) : 'Defaults'
}

function retentionTiles(daily, cohorts) {
  const rates = daily.map((row) => row.rate).filter((rate) => typeof rate === 'number')
  const items = rates.length ? [{ label: 'Daily retention', value: `${Math.round(rates.reduce((a, b) => a + b, 0) / rates.length)}%` }] : []
  if (cohorts.length) items.push({ label: 'Cohorts', value: whole(cohorts.length) })
  return items.length ? [tiles(items)] : []
}

function cohortRows(cohorts) {
  const weeks = cohorts[0]?.cells?.map((item) => item.week) ?? []
  const columns = ['Cohort', 'Installs', ...weeks.map((week) => `+${week} ${week === 1 ? 'week' : 'weeks'}`)]
  return table('Weekly cohorts', columns, cohorts.map((cohort) => rowOf(cohort.week, cohort.installs, ...(cohort.cells ?? []).map((item) => (item.rate === null ? '-' : `${item.rate}%`)))))
}

function statsUsage(data) {
  const blocks = []
  blocks.push(heading('By surface, last 30 days'))
  if (data.bySurface) blocks.push(table('By surface, last 30 days', ['Surface', 'Installs', 'Active, last 7 days'], data.bySurface.map((row) => rowOf(row.surface, row.installs, row.active_7d))))
  else blocks.push(FAILED())
  blocks.push(note('Desktop app events before 30/11/2026 count as npx feega.'))
  blocks.push(heading('Weekly active installs by editor'))
  if (data.weekly) blocks.push(table('Weekly active installs by editor', ['Week', 'Editor', 'Installs'], data.weekly.map((row) => rowOf(row.week, row.editor, row.installs))))
  else blocks.push(FAILED())
  blocks.push(heading('Surface, last 30 days'))
  if (data.surfaces) blocks.push(table('Surface, last 30 days', ['Host', 'OS', 'Version', 'Installs'], data.surfaces.map((row) => rowOf(row.editor, row.os, row.ext_version, row.installs))))
  else blocks.push(FAILED())
  blocks.push(heading('Onboarding by step'))
  if (data.onboarding) blocks.push(table('Onboarding by step', ['Step', 'Viewed', 'Completed', 'Skipped'], data.onboarding.map((row) => rowOf(row.step, row.viewed, row.completed, row.skipped))))
  else blocks.push(FAILED())
  blocks.push(heading('Diffs per day, last 30 days'))
  if (data.diffs) blocks.push(table('Diffs per day, last 30 days', ['Day', 'Diffs', 'AI', 'Reverted', 'Lines +', 'Lines -'], data.diffs.map((row) => rowOf(row.day, row.diffs, `${row.aiShare}%`, `${row.revertRate}%`, row.lines_added, row.lines_removed))))
  else blocks.push(FAILED())
  if (data.editDims) {
    for (const [dim, title] of [['prop_category', 'Property category'], ['target', 'Edit target'], ['file_ext', 'File type'], ['breakpoint', 'Breakpoint'], ['state', 'State']]) {
      blocks.push(heading(`${title}, last 30 days`))
      blocks.push(table(`${title}, last 30 days`, ['Value', 'Diffs'], (data.editDims[dim] ?? []).map((row) => rowOf(row.value, row.diffs))))
    }
  } else {
    blocks.push(heading('Edit breakdown'))
    blocks.push(FAILED())
  }
  blocks.push(heading('Feature usage, last 30 days'))
  if (data.features) blocks.push(table('Feature usage, last 30 days', ['Event', 'Count', 'Installs'], data.features.map((row) => rowOf(row.event, row.events, row.installs))))
  else blocks.push(FAILED())
  blocks.push(heading('AI agents, last 30 days'))
  if (data.agents) blocks.push(table('AI agents, last 30 days', ['Agent', 'Sessions', 'Messages', 'Tool calls', 'Allowed', 'Rejected', 'Cancels', 'Errors', 'Diffs', 'Reverted'], data.agents.map((row) => rowOf(row.agent, row.sessions, row.messages, row.tool_calls, row.allowed, row.rejected, row.cancels, row.errors, row.diffs, row.reverted))))
  else blocks.push(FAILED())
  blocks.push(heading('Errors, last 30 days'))
  if (data.errors) blocks.push(table('Errors, last 30 days', ['Event', 'Class', 'Area', 'Count', 'Installs'], data.errors.map((row) => rowOf(row.event, row.error_class, row.area, row.events, row.installs))))
  else blocks.push(FAILED())
  blocks.push(heading('Frameworks and styling, last 30 days'))
  if (data.frameworks) blocks.push(table('Frameworks and styling, last 30 days', ['Framework', 'Styling', 'Installs'], data.frameworks.map((row) => rowOf(row.framework, row.styling, row.installs))))
  else blocks.push(FAILED())
  return blocks
}

function statsProjects(data) {
  if (!data.projects) return [FAILED()]
  const p = data.projects
  const blocks = [
    tiles([{ label: 'Installs', value: whole(p.distinct?.installs ?? 0) }, { label: 'Devices', value: whole(p.distinct?.devices ?? 0) }])
  ]
  if (p.empty) {
    blocks.push(note('No project data yet. It appears once installs send project details.'))
  } else {
    const countTable = (title, rows) => {
      blocks.push(heading(title))
      blocks.push(rows?.length ? table(title, ['Value', 'Installs'], rows.map((row) => rowOf(row.value, row.installs))) : note('No data yet.'))
    }
    for (const [title, rows] of [['Frameworks', p.frameworks], ['Framework major versions', p.frameworkVersions], ['Package managers', p.packageManagers], ['Public or private', p.visibility], ['Remote hosts', p.hosts], ['Project size, files', p.sizes], ['Monorepo', p.monorepo], ['TypeScript', p.typescript], ['Distinct projects per install', p.projectsPerInstall]]) countTable(title, rows)
    blocks.push(heading('Public repos using Feega'))
    blocks.push(p.publicRepos?.length ? table('Public repos using Feega', ['Repo', 'First seen', 'Last seen', 'Installs'], p.publicRepos.map((row) => rowOf(row.name, row.first, row.last, row.installs))) : note('No public repos yet.'))
    blocks.push(heading('Devices'))
    for (const [title, rows] of [['Operating systems', p.devices?.os], ['Editors', p.devices?.editors], ['Browsers', p.devices?.browsers], ['Form factor', p.devices?.formFactors], ['Viewport width', p.devices?.viewports], ['Node major', p.devices?.nodeMajors], ['CPU count', p.devices?.cpus], ['Memory, GB', p.devices?.rams], ['VS Code version', p.devices?.hostVersions]]) countTable(title, rows)
  }
  return blocks
}

function statsBilling(data) {
  const blocks = []
  const sandbox = data.sandbox
  if (sandbox) {
    blocks.push(heading('Sandbox cost'))
    blocks.push(tiles([
      { label: 'Sandbox this month', value: `$${(sandbox.monthToDateMicros / MICROS_PER_DOLLAR).toFixed(2)}` },
      { label: 'Projected month', value: `$${(sandbox.projectedMicros / MICROS_PER_DOLLAR).toFixed(2)}` },
      { label: 'Running now', value: whole(sandbox.running) },
      { label: 'Booked at worst case', value: whole(sandbox.worstCaseBooked) }
    ]))
  }
  const billing = data.billing
  if (billing) {
    const cash = (cents) => euro((Number(cents) || 0) / 100)
    blocks.push(tiles([
      { label: 'MRR', value: cash(billing.mrrCents) },
      { label: 'Active subscriptions', value: whole(billing.activeSubscriptions) },
      { label: 'ARPU', value: cash(billing.arpuCents) },
      { label: 'Revenue in range', value: cash(billing.revenueInRangeCents) }
    ]))
    blocks.push(heading('MRR'))
    blocks.push(chart('MRR per day', billing.mrrTrend.map((point) => ({ day: point.day, value: point.mrrCents })), { money: true, currency: billing.currency, valueName: 'MRR' }))
    blocks.push(heading('Revenue'))
    blocks.push(chart('Paid invoices per day and cumulative', billing.revenue.map((point) => ({ day: point.day, value: point.cents, total: point.totalCents })), { money: true, currency: billing.currency, valueName: 'Paid per day' }))
    blocks.push(heading('Active subscriptions by plan'))
    blocks.push(table('Active subscriptions by plan', ['Plan', 'Subscriptions', 'MRR'], billing.byPlan.map((row) => rowOf(row.plan, row.subscriptions, cash(row.mrrCents)))))
    blocks.push(heading('New subscriptions'))
    blocks.push(chart('New subscriptions per day', billing.movement.map((point) => ({ day: point.day, value: point.created })), { valueName: 'New' }))
    blocks.push(heading('Cancelled'))
    blocks.push(chart('Cancelled subscriptions per day', billing.movement.map((point) => ({ day: point.day, value: point.cancelled })), { valueName: 'Cancelled' }))
    blocks.push(heading('Churned'))
    blocks.push(chart('Churned subscriptions per day', billing.movement.map((point) => ({ day: point.day, value: point.churned })), { valueName: 'Churned' }))
    blocks.push(note('Churned: ended because a payment failed. Cancelled: ended any other way.'))
    blocks.push(heading('Trials'))
    blocks.push(table('Trials', ['Started', 'Ended', 'Converted', 'Conversion'], [rowOf(billing.trials.started, billing.trials.ended, billing.trials.converted, `${billing.trials.conversionPercent}%`)]))
    blocks.push(note('All time. Converted: the trial ended and the subscription kept going.'))
    blocks.push(heading('Failed payments and refunds'))
    blocks.push(table('Failed payments and refunds', ['', 'Count', 'Amount'], [rowOf('Failed payments', billing.failed.count, cash(billing.failed.cents)), rowOf('Refunds', billing.refunded.count, cash(billing.refunded.cents))]))
  } else {
    blocks.push(note("Couldn't read Stripe."))
  }
  return blocks
}

function statsSandboxes(data, formResult) {
  const view = data.view
  if (!view) return [note('The sandbox tables are not in the database yet.', 'unavailable')]
  const blocks = []
  const stats = view.stats
  const storage = view.snapshots
  if (storage.alert) blocks.push(note(`Snapshot storage is ${storage.gigabytes.toFixed(1)} GB, over ${BUDGET_ALERT_GB} GB. Only the base snapshot should be kept.`, 'error'))
  blocks.push(heading('Snapshot storage'))
  blocks.push(table('Snapshot storage', ['Live snapshots', 'GB', 'Estimated per month'], [rowOf(storage.count, storage.gigabytes.toFixed(1), dollars(storage.monthlyMicros))]))
  blocks.push(note('Priced at $0.08 per GB-month, the Vercel Sandbox snapshot storage rate. The reaper deletes every snapshot but the base one.'))
  blocks.push(heading('Sandbox spend'))
  if (stats.alert) {
    const parts = []
    if (stats.overTwoHours.length) parts.push(`${stats.overTwoHours.length} running over 2 h.`)
    if (stats.stopFailed) parts.push(`${stats.stopFailed} would not stop.`)
    if (stats.orphansToday) parts.push(`${stats.orphansToday} orphan${stats.orphansToday === 1 ? '' : 's'} stopped today.`)
    blocks.push(note(parts.join(' '), 'error'))
  }
  blocks.push(table('Sandbox spend', ['', 'Sandbox hours', 'Cost', 'Orphans stopped'], [
    rowOf('Today (UTC)', stats.today.hours.toFixed(1), dollars(stats.today.costMicros), stats.orphansToday),
    rowOf('Last 7 days', stats.week.hours.toFixed(1), dollars(stats.week.costMicros), stats.orphansWeek)
  ]))
  blocks.push(note('Cost is booked from provider sessions; a session still running is priced at the worst case. An orphan is a provider sandbox the ledger did not expect to be running.'))
  if (stats.overTwoHours.length) {
    blocks.push(heading('Running over 2 hours'))
    blocks.push(table('Running over 2 hours', ['Repo', 'Hours'], stats.overTwoHours.map((one) => rowOf(one.repo, one.hours.toFixed(1)))))
  }
  blocks.push(heading('Reaper actions'))
  blocks.push(table('Reaper actions', ['When', 'Action', 'Sandbox', 'Why'], stats.recent.length ? stats.recent.map((one) => rowOf(stamp(one.atMs), one.action, one.providerName, one.reason)) : [rowOf('', '', '', 'The reaper has done nothing yet.')]))
  blocks.push(heading('Paused for review'))
  blocks.push(table('Paused for review', ['Since', 'Kind', 'Id', 'Why', ''], view.flags.length ? view.flags.map((flag) => rowOf(stamp(flag.atMs), flag.subject, flag.who, flag.reason, '')) : [rowOf('', '', '', 'Nobody is paused.', '')]))
  for (const flag of view.flags) {
    blocks.push(form(`unpause-${flag.id}`, '?/unpause', 'POST', `Unpause ${flag.subject} ${flag.who}`, [hidden('flag_id', flag.id)]))
  }
  blocks.push(heading('Last 50 sandboxes'))
  blocks.push(table('Last 50 sandboxes', ['Opened', 'State', 'User', 'Org', 'Project', 'Repo', ''], view.recent.length ? view.recent.map((one) => rowOf(stamp(one.atMs), one.state, one.user, one.org, one.project, one.repo, '')) : [rowOf('', '', '', '', '', '', 'No sandbox opened yet.')]))
  for (const one of view.recent) {
    blocks.push(form(`reveal-${one.id}`, '?/reveal', 'POST', `Show the email of ${one.user}`, [hidden('user_id', one.userId)]))
  }
  if (formResult?.userId) blocks.push(note(`${String(formResult.userId).slice(0, 8)}: ${formResult.email ?? 'no account found'}`))
  blocks.push(...noteResult(formResult))
  return blocks
}

function statsTraffic(data) {
  const traffic = data.traffic
  if (!traffic) return [FAILED_CHART]
  if (traffic.status === 'no-token') return [note(`Traffic needs a Vercel access token. Set ${traffic.envVar} on the server and reload.`)]
  if (traffic.status !== 'ok') return [note("Couldn't read Vercel Analytics.")]
  const blocks = []
  const name = traffic.metric === 'visitors' ? 'Visitors' : 'Pageviews'
  if (traffic.header?.title) blocks.push(heading(traffic.header.title))
  blocks.push(links('Sites', traffic.sites ?? []))
  blocks.push(links('Metric', traffic.metrics ?? []))
  for (const notice of traffic.notices ?? []) blocks.push(note(`${notice.label}: ${notice.state === 'disabled' ? 'Analytics not enabled for this project' : "Couldn't read Vercel Analytics."}`))
  if (traffic.series) {
    const series = traffic.series
    const signed = (change) => (change === null || change === undefined ? '-' : `${change > 0 ? '+' : ''}${change}%`)
    blocks.push(tiles([
      { label: `${name}, last full week`, value: whole(series.last) },
      { label: 'Week over week', value: signed(series.change) },
      { label: `Avg ${name.toLowerCase()} per week`, value: whole(series.average) },
      { label: 'Avg weekly growth', value: signed(series.avgGrowth) }
    ]))
    blocks.push(chart(`${name} per week`, series.points.map((point) => ({ day: point.day, value: point.value, total: point.total, partial: point.partial, note: point.growth === null ? '' : signed(point.growth) })), { unit: 'week', valueName: `${name} per week`, totalName: 'Cumulative', noteName: 'Week over week' }))
    blocks.push(heading('Week over week', 3))
    blocks.push(table('Week over week', ['Week', name, 'Growth'], series.points.map((point) => rowOf(String(point.day).slice(5), point.value, point.partial ? 'partial' : signed(point.growth)))))
    blocks.push(note('Avg weekly growth is the compounded weekly rate, from the first week with traffic to the last full week. The average per week covers the same weeks. The week in progress is greyed out and left out.'))
    for (const [title, head, rows] of [['Top pages', 'Page', traffic.pages], ['Top referrers', 'Referrer', traffic.referrers], ['Devices', 'Device', traffic.devices]]) {
      blocks.push(heading(title, 3))
      blocks.push(rows?.length ? table(title, [head, 'Visitors', 'Pageviews'], rows.map((row) => rowOf(row.name, row.visitors, row.pageviews))) : note(rows ? 'No traffic in this range.' : "Couldn't read Vercel Analytics."))
    }
    blocks.push(heading('Top countries', 3))
    if (traffic.countries?.length) {
      const top = Math.max(1, ...traffic.countries.map((row) => row.installs))
      blocks.push(bars('Top countries', traffic.countries.map((row) => ({ label: row.country, count: whole(row.installs), share: `${row.share}%`, rate: '', width: row.installs / top, active: -1, detail: `${row.country}: ${row.installs} installs, ${row.share}% of the total` }))))
    } else {
      blocks.push(note('No traffic in this range.'))
    }
    blocks.push(note('Top ten of each list for the selected range, summed over the selected sites.'))
  }
  return blocks
}

function statsFunnel(data, search) {
  const blocks = []
  const funnel = data.funnel
  const fields = [
    select('surface', 'Surface', (funnel?.options?.surface ?? []).map((one) => [one, one]), data.filters?.surface ?? '', { allowEmpty: true }),
    select('os', 'OS', (funnel?.options?.os ?? []).map((one) => [one, one]), data.filters?.os ?? '', { allowEmpty: true }),
    select('framework', 'Framework', (funnel?.options?.framework ?? []).map((one) => [one, one]), data.filters?.framework ?? '', { allowEmpty: true })
  ]
  for (const item of usageFilters(data.range, data.filters, funnel?.options, 'funnel-filters')) blocks.push(item)
  blocks.push(heading('From site visit to a week later'))
  if (data.visitFunnel) {
    const steps = [['visits', 'Site visits'], ['installs', 'Installs'], ['opened', 'Editor opened'], ['first_edit', 'First edit'], ['retained_d7', 'Retained D7']]
    const periods = [...(data.visitFunnel.week ?? [])].reverse()
    if (periods.length) {
      const cellText = (cell) => (cell?.count === null || cell?.count === undefined ? 'n/a' : `${cell.count.toLocaleString('en')}${cell.percent === null || cell.percent === undefined ? '' : ` (${cell.percent}%)`}`)
      blocks.push(table('From site visit to a week later', ['Week of', ...steps.map((entry) => entry[1]), 'Agent-only installs'], periods.map((period) => rowOf(period.start, ...steps.map(([id]) => cellText(period.cells?.[id])), period.agentOnly))))
    } else {
      blocks.push(note('No visits in this range.'))
    }
    blocks.push(note('Percent is the share of the step before. Visits are landing visitors. D7 counts first editors seen at least seven days after install, and only once they are that old.'))
  } else {
    blocks.push(FAILED_CHART)
  }
  blocks.push(heading('Where installs go'))
  blocks.push(note('Installs whose first event falls in the range, followed through everything they did since. Height of a node is the number of installs.'))
  if (funnel) {
    const details = funnel.details ?? {}
    const reach = (step) => details[step]?.count ?? 0
    const share = (step) => (funnel.total === 0 ? '0%' : `${details[step]?.ofTotal ?? 0}%`)
    blocks.push(tiles([
      { label: 'Installs', value: whole(funnel.total) },
      { label: 'Project detected', value: share('project_detected') },
      { label: 'Preview ready', value: share('preview_ready') },
      { label: 'First edit', value: share('first_edit') },
      { label: 'Edited again or came back', value: whole(reach('repeat')) }
    ]))
    if (funnel.total === 0) blocks.push(note('No installs in this range.'))
    const rows = Object.entries(details).map(([step, detail]) => rowOf(step, detail.count ?? 0, `${detail.ofTotal ?? 0}%`))
    if (rows.length) blocks.push(table('Funnel steps', ['Step', 'Installs', 'Of total'], rows))
  } else {
    blocks.push(FAILED_CHART)
  }
  return blocks
}

function usageFilters(range, filters, options, id) {
  const fields = [hidden('range', range?.preset ?? '30d')]
  if (range?.preset === 'custom') fields.push(hidden('from', range.from), hidden('to', range.to))
  for (const [name, label, value, list] of [
    ['event', 'Event', filters?.event, options?.event],
    ['class', 'Class', filters?.errorClass, options?.errorClass],
    ['surface', 'Surface', filters?.surface, options?.surface],
    ['os', 'OS', filters?.os, options?.os],
    ['framework', 'Framework', filters?.framework, options?.framework]
  ]) {
    if (list === undefined) continue
    fields.push(select(name, label, [['', 'Any'], ...list.map((item) => [item, item])], value ?? ''))
  }
  return [form(id, '', 'GET', '', fields)]
}

function statsErrors(data, search) {
  const blocks = []
  blocks.push(tiles([
    { label: 'Incidents', value: whole(data.totals?.incidents ?? 0) },
    { label: 'Error events', value: whole(data.totals?.events ?? 0) },
    { label: 'Installs affected', value: whole(data.totals?.installs ?? 0) }
  ]))
  blocks.push(note('An incident is one install, one session and one class. A flood of the same error counts once and shows its event count as ×N.'))
  blocks.push(heading('Errors per day'))
  if ((data.totals?.incidents ?? 0) === 0) {
    blocks.push(note('No errors in this range.'))
  } else {
    const days = data.chart?.days ?? []
    const classes = data.chart?.classes ?? []
    const totalsByDay = days.map((day, index) => classes.reduce((sum, one) => sum + (one.values?.[index] ?? 0), 0))
    blocks.push(chart('Errors per day', days.map((day, index) => ({ day, value: totalsByDay[index] }))))
  }
  blocks.push(heading('Top classes'))
  if ((data.classes ?? []).length) {
    blocks.push(table('Top classes', ['Class', 'Incidents', 'Events', 'Installs', 'First seen', 'Last seen', 'Vs previous', 'Main surface', 'OS', 'Framework'], data.classes.map((row) => rowOf(
      row.errorClass, row.incidents, row.events, row.installs, String(row.firstAt).slice(0, 10), String(row.lastAt).slice(0, 10),
      row.trend === null ? 'new' : `${row.trend > 0 ? '+' : ''}${row.trend}%`, row.surface, row.os, row.framework
    ))))
  } else {
    blocks.push(note('No errors in this range.'))
  }
  blocks.push(heading('Log'))
  for (const item of usageFilters(data.range, data.filters, data.options, 'error-filters')) blocks.push(item)
  blocks.push(table('Log', ['When', 'Event', 'Class', 'Surface', 'OS', 'Framework', 'Message'], (data.log ?? []).map((row) => rowOf(stamp(new Date(row.at).getTime()), row.event, row.errorClass ?? row.error_class ?? '', row.surface, row.os, row.framework, row.message))))
  return blocks
}

const SOURCES = (rows) => rows.map((line) => ({ ...line, count: line.installs ?? line.sessions ?? line.count ?? 0 }))

function statsSources(data) {
  const sources = data.sources
  if (!sources) return [FAILED_CHART]
  const blocks = [
    tiles([
      { label: 'New installs', value: whole(sources.installs ?? 0) },
      { label: 'Sources seen', value: whole((sources.hosts?.length ?? 0) + (sources.launchers?.length ?? 0)) },
      { label: 'MCP sessions', value: whole(sources.sessions ?? 0) },
      { label: 'Agent (MCP) launches', value: whole(sources.launches ?? 0) }
    ])
  ]
  const sourceBars = (title, rows, unit, empty, noteText) => {
    blocks.push(heading(title))
    blocks.push(rows.length
      ? bars(title, rows.map((row) => ({ label: row.label, count: whole(row.count), share: `${row.share}%`, rate: row.rate === null || row.rate === undefined ? '—' : `${row.rate}%`, width: row.count / Math.max(1, ...rows.map((one) => Math.max(one.count, one.active ?? 0))), active: row.active === null || row.active === undefined ? -1 : row.active / Math.max(1, ...rows.map((one) => Math.max(one.count, one.active ?? 0))), detail: `${row.label}: ${row.count} ${unit}` })))
      : note(empty))
    blocks.push(note(noteText))
  }
  sourceBars('Editors', SOURCES(sources.hosts ?? []), 'Installs', 'No editor installs in this range.', 'The app the extension runs in, from its name and URL scheme. Activation is the share of new installs that made a first edit.')
  sourceBars('Launched from', SOURCES(sources.launchers ?? []), 'Installs', 'No terminal installs in this range.', 'The agent or app that started npx feega or the desktop app. FEEGA_SOURCE, when set, wins over detection.')
  sourceBars('MCP clients', SOURCES(sources.clients ?? []), 'Sessions', 'No MCP sessions in this range.', 'One session per initialize, from the remote server and from npx feega mcp. Remote sessions carry no install, so they have no activation.')
  return blocks
}

function statsDevices(data, formResult) {
  const blocks = []
  if (data.devices) {
    blocks.push(heading('Internal devices'))
    blocks.push(note('Events from these devices, and from npm scanner bots (installs that are all linux, npx, no terminal and never detected a project), are left out of the admin numbers by default: retention, installs, devices and countries. Switch a page to Included to see them.'))
    blocks.push(table('Internal devices', ['Label', 'Device id', 'Events', 'Added', ''], data.devices.map((device) => rowOf(device.label, device.deviceId, whole(device.events), String(device.addedAt).slice(0, 10), ''))))
    for (const device of data.devices) blocks.push(form(`remove-${device.deviceId}`, '?/remove', 'POST', `Remove ${device.label}`, [hidden('device_id', device.deviceId)]))
    blocks.push(heading('Add a device'))
    blocks.push(form('add-device', '?/add', 'POST', 'Add device', [
      text('label', 'Label', '', { placeholder: 'Andrea, MacBook', required: true }),
      text('device_id', 'Device id', '', { placeholder: '32 hex characters', required: true })
    ]))
    blocks.push(...noteResult(formResult))
    blocks.push(heading('Find your device id'))
    blocks.push(note('Run npx feega device-id on the computer. It prints the id that usage events carry: a salted hash of the machine id, the same in the VS Code extension, npx feega and the desktop app. The raw machine id never leaves the computer.'))
  } else {
    blocks.push(note('The internal devices list needs the database update that is not applied yet.', 'unavailable'))
    blocks.push(heading('Find your device id'))
    blocks.push(note('Run npx feega device-id on the computer, and keep the id: it goes in the list once the database update is applied.'))
  }
  return blocks
}

function crmUnavailable(data) {
  return Boolean(data.unavailable)
}

function contactRow(contact, today) {
  const kind = contact.kind === 'company' ? 'Company' : ''
  const company = contact.company && contact.company !== contact.name ? contact.company : ''
  const sub = [kind, company].filter(Boolean).join(' · ')
  const name = sub ? `${contact.name} (${sub})` : contact.name
  const overdue = contact.nextActionAt && today && contact.nextActionAt < today
  const next = contact.nextActionAt || contact.nextAction ? `${contact.nextAction ?? 'Follow up'} ${shortDay(contact.nextActionAt)}${overdue ? ' (overdue)' : ''}` : '—'
  const score = contact.score ? `${contact.score}/5` : '—'
  return rowOf(
    cell(name, `${CRM_HOME}/contacts/${contact.id}`),
    stageLabel(contact.stage),
    contact.channel ? channelLabel(contact.channel) : '—',
    contact.hook ?? '—',
    next,
    score,
    shortDay(contact.lastContactedAt)
  )
}

function crmToday(data) {
  if (crmUnavailable(data)) return [note('The CRM needs the database update that is not applied yet.', 'unavailable')]
  const board = data.board ?? {}
  const blocks = [{
    kind: 'today',
    title: 'Today',
    count: (board.due ?? []).length,
    items: (board.due ?? []).map((contact) => ({
      label: `${contact.name}${contact.company && contact.company !== contact.name ? ` · ${contact.company}` : ''}`,
      text: contact.nextAction ?? 'Follow up',
      when: `${shortDay(contact.nextActionAt)}${contact.nextActionAt && board.today && contact.nextActionAt < board.today ? ' (overdue)' : ''}`,
      href: `${CRM_HOME}/contacts/${contact.id}`
    })),
    empty: 'Nothing due. Add a next action to a contact.'
  }]
  blocks.push(note(`${board.total ?? 0} contacts. Open the list.`))
  blocks.push(links('Open the list', [{ label: 'Open the list', href: `${CRM_HOME}/contacts` }]))
  return blocks
}

function crmContacts(data, search, formResult) {
  if (crmUnavailable(data)) return [note('The CRM needs the database update that is not applied yet.', 'unavailable')]
  const board = data.board ?? {}
  const params = searchParamsOf(search)
  const blocks = [
    heading('Add contact', 3),
    form('add-contact', '?/create', 'POST', 'Add', [
      text('name', 'Name', '', { required: true }),
      text('company', 'Company'),
      text('role', 'Role'),
      text('email', 'Email', '', { type: 'email' }),
      text('website', 'Website'),
      text('source_url', 'Source URL'),
      text('country', 'Country'),
      text('tags', 'Tags', '', { placeholder: 'agency, it' })
    ]),
    ...noteResult(formResult),
    form('crm-filters', '', 'GET', 'Filter', [
      text('q', 'Search', params.get('q') ?? '', { type: 'search', placeholder: 'Name, company, tag' }),
      select('stage', 'Stage', [['', 'All'], ...STAGES], params.get('stage') ?? ''),
      select('tag', 'Tag', [['', 'All'], ...(board.tags ?? []).map((tag) => [tag, tag])], params.get('tag') ?? ''),
      select('score', 'Score', [['', 'Any'], ...['1', '2', '3', '4', '5'].map((score) => [score, `${score}+`])], params.get('score') ?? '')
    ], { extra: { reset: true } }),
    links('Clear', [{ label: 'Clear', href: `${CRM_HOME}/contacts` }]),
    table('Contacts', ['Contact', 'Stage', 'Channel', 'Hook', 'Next action', 'Score', 'Last contact'], (board.contacts ?? []).length ? (board.contacts ?? []).map((contact) => contactRow(contact, board.today)) : [rowOf('No contacts match.', '', '', '', '', '', '')])
  ]
  return blocks
}

const CONTACT_TEXT_FIELDS = [
  ['name', 'Name'], ['company', 'Company'], ['role', 'Role'], ['email', 'Email'], ['website', 'Website'],
  ['contact_form_url', 'Contact form URL'], ['source_url', 'Source URL'], ['profile_url', 'Profile URL'],
  ['country', 'Country'], ['stack', 'Stack'], ['hook', 'Hook'], ['hook_source', 'Hook source'],
  ['fit_reason', 'Fit reason'], ['lost_reason', 'Lost reason']
]

function crmContactDetail(data, formResult) {
  if (crmUnavailable(data)) return [note('The CRM needs the database update that is not applied yet.', 'unavailable')]
  const contact = data.selected?.contact
  if (!contact) return [note('That contact no longer exists.')]
  const events = data.selected?.events ?? []
  const templates = data.templates ?? []
  const emails = events.filter((event) => event.kind === 'email_sent').length
  const followUps = events.filter((event) => event.kind === 'follow_up').length
  const blocks = [
    links('All contacts', [{ label: 'All contacts', href: `${CRM_HOME}/contacts` }]),
    heading(contact.name, 2),
    note(`1 email · 0 follow-ups · ${contact.channel ? channelLabel(contact.channel) : 'No channel'}${contact.dealValueEur !== null && contact.dealValueEur !== undefined ? ` · ${euro(contact.dealValueEur)}` : ''}`.replace(/^1 email/, `${emails} ${emails === 1 ? 'email' : 'emails'}`).replace(/0 follow-ups/, `${followUps} ${followUps === 1 ? 'follow-up' : 'follow-ups'}`)),
    ...noteResult(formResult)
  ]
  blocks.push(heading('Quick actions', 3))
  blocks.push(form('log-email', '?/log', 'POST', 'Log email sent', [hidden('kind', 'email_sent'), hidden('channel', 'email')]))
  blocks.push(form('log-followup', '?/log', 'POST', 'Log follow-up', [hidden('kind', 'follow_up'), hidden('channel', 'email')]))
  blocks.push(form('log-reply', '?/log', 'POST', 'Log reply', [hidden('kind', 'reply')]))
  blocks.push(form('book-call', '?/book', 'POST', 'Book demo', [date('next_action_at', 'Demo date', '', { required: true })]))
  blocks.push(form('move-stage', '?/move', 'POST', 'Move', [select('stage', 'Move to stage', STAGES.filter((entry) => entry[0] !== contact.stage).map((entry) => [entry[0], entry[1]]), '', { placeholder: 'Move to stage…' })], { auto: true }))
  const valueOf = (name) => ({
    name: contact.name, company: contact.company, role: contact.role, email: contact.email, website: contact.website,
    contact_form_url: contact.contactFormUrl, source_url: contact.sourceUrl, profile_url: contact.profileUrl,
    country: contact.country, stack: contact.stack, hook: contact.hook, hook_source: contact.hookSource,
    fit_reason: contact.fitReason, lost_reason: contact.lostReason
  }[name] ?? '')
  blocks.push(form('contact-update', '?/update', 'POST', 'Save', [
    ...CONTACT_TEXT_FIELDS.map(([name, label]) => text(name, label, valueOf(name))),
    select('kind', 'Kind', PARTIES, contact.kind),
    select('channel', 'Channel', [['', '—'], ...CHANNELS], contact.channel ?? ''),
    text('tags', 'Tags', (contact.tags ?? []).join(', '), { placeholder: 'agency, it' }),
    select('score', 'Score', [['', '—'], ...[1, 2, 3, 4, 5].map((score) => [String(score), String(score)])], contact.score === null || contact.score === undefined ? '' : String(contact.score)),
    date('hook_at', 'Hook date', contact.hookAt ?? ''),
    number('deal_value_eur', 'Deal value (€)', contact.dealValueEur ?? '', { min: 0, step: 'any' }),
    text('next_action', 'Next action', contact.nextAction ?? ''),
    date('next_action_at', 'Due', contact.nextActionAt ?? ''),
    textarea('notes', 'Notes', contact.notes ?? '', { rows: 6 })
  ]))
  blocks.push(heading('Timeline', 3))
  blocks.push(form('add-event', '?/log', 'POST', 'Add', [
    select('kind', 'Kind', EVENT_KINDS.filter(([id]) => id !== 'stage_change'), 'note'),
    select('channel', 'Channel', [['', 'Channel'], ...CHANNELS], ''),
    select('template_id', 'Template', [['', 'Template'], ...templates.map((template) => [template.id, template.name])], ''),
    text('body', 'What happened', '', { placeholder: 'What happened' })
  ]))
  const templateName = (id) => templates.find((template) => template.id === id)?.name ?? ''
  blocks.push(timeline(events.length ? events.map((item) => ({
    kind: EVENT_KINDS.find(([id]) => id === item.kind)?.[1] ?? item.kind,
    body: item.body ?? '',
    sub: [item.channel ? channelLabel(item.channel) : '', templateName(item.templateId)].filter(Boolean).join(' · '),
    time: `${shortDay(item.at)} ${String(item.at ?? '').slice(11, 16)}`
  })) : [{ kind: '', body: 'No history yet.', sub: '', time: '' }]))
  return blocks
}

function crmPipeline(data) {
  if (crmUnavailable(data)) return [note('The CRM needs the database update that is not applied yet.', 'unavailable')]
  const funnel = data.board?.funnel ?? { steps: [] }
  const total = data.board?.total ?? 0
  const widest = Math.max(1, ...(funnel.steps ?? []).map((step) => step.reached ?? step.count ?? 0))
  const blocks = [
    tiles([
      { label: 'Contacts', value: whole(total) },
      { label: 'Replies ÷ contacted', value: percent(funnel.replyRate) },
      { label: 'Demos this week', value: whole(funnel.callsThisWeek ?? 0) },
      { label: 'In pilot', value: euro(funnel.pilotEur ?? 0) },
      { label: 'Won value', value: euro(funnel.wonEur ?? 0) }
    ]),
    heading('Funnel'),
    bars('Funnel', (funnel.steps ?? []).map((step) => {
      const size = step.reached ?? step.count ?? 0
      return { label: stageLabel(step.stage), count: whole(size), share: step.reached === null ? '' : percent(step.conversion), rate: '', width: size / widest, active: -1, detail: `${stageLabel(step.stage)}: ${size}` }
    })),
    note('Bars count contacts that reached each stage or went past it, lost ones left out. The percentage is the conversion from the stage above.')
  ]
  return blocks
}

function influencerRow(row) {
  const valueScore = (one) => {
    const reach = one.reach ?? one.avgViews ?? null
    if (one.costEur === null || one.costEur === undefined || !reach) return null
    const perK = (one.costEur / reach) * 1000
    const parts = [{ weight: 0.5, score: 100 / (1 + perK / 20) }]
    if (one.engagementRate !== null && one.engagementRate !== undefined) parts.push({ weight: 0.2, score: Math.min(100, Math.max(0, (one.engagementRate / 8) * 100)) })
    if (one.fitScore !== null && one.fitScore !== undefined) parts.push({ weight: 0.3, score: Math.min(100, Math.max(0, ((one.fitScore - 1) / 4) * 100)) })
    const weights = parts.reduce((sum, part) => sum + part.weight, 0)
    return parts.reduce((sum, part) => sum + part.weight * part.score, 0) / weights
  }
  const costPer1k = (one) => {
    const reach = one.reach ?? one.avgViews ?? null
    return one.costEur === null || one.costEur === undefined || !reach ? null : (one.costEur / reach) * 1000
  }
  const score = valueScore(row)
  const perK = costPer1k(row)
  const sub = [row.handle ? `@${String(row.handle).replace(/^@/, '')}` : '', row.topic ?? ''].filter(Boolean).join(' · ')
  const creator = sub ? `${row.name} (${sub})` : row.name
  const contact = row.contactEmail ? `${row.contactEmail}` : row.contactUrl ? 'Contact page' : '—'
  return rowOf(
    cell(creator, `${CRM_HOME}/influencers/${row.id}`),
    score === null ? '?' : score.toFixed(0),
    row.fitScore ? `${row.fitScore}/5` : '—',
    row.costEur === null || row.costEur === undefined ? '?' : `${row.costStatus === 'estimated' ? '~' : ''}€${row.costEur} (${row.costStatus})`,
    perK === null ? '?' : perK.toFixed(1),
    platformLabel(row.platform),
    row.audience ?? '—',
    influencerStageLabel(row.stage),
    contact
  )
}

function crmInfluencers(data, search, formResult) {
  if (crmUnavailable(data)) return [note('The CRM needs the database update that is not applied yet.', 'unavailable')]
  const board = data.board ?? {}
  const budget = board.budget ?? { spent: 0, limit: 150, left: 150, over: false }
  const params = searchParamsOf(search)
  const blocks = [
    note(`€${budget.spent} booked of €${budget.limit}. ${budget.over ? `€${-budget.left} over` : `€${budget.left} left`}`),
    links('Simulate', [{ label: 'Simulate a budget', href: `${CRM_HOME}/influencers/simulate` }]),
    heading('Import influencers', 3),
    form('influencer-import', '?/import', 'POST', 'Import', [
      textarea('json', 'JSON array', '', { placeholder: '[{"name": "…", "platform": "podcast", "cost_eur": 100, "cost_status": "public", "fit_score": 4}]' }),
      file('file', 'Or a JSON file')
    ]),
    note('Fields: name, platform (youtube, newsletter, podcast, x, linkedin, tiktok, instagram, marketplace), url, audience, topic, cost_eur, avg_views, reach, avg_comments, engagement_rate, metrics_source_url, metrics_note, cost_note, cost_status, cost_source_url, contact_email, contact_url, country, fit_score, why, notes, stage. Rows without a name or a known platform are skipped, and so are rows whose url (or name on that platform) is already in the list.'),
    ...noteResult(formResult),
    form('influencer-filters', '', 'GET', 'Filter', [
      select('platform', 'Platform', [['', 'All'], ...PLATFORMS.map((entry) => [entry[0], entry[1]])], params.get('platform') ?? ''),
      select('cost_status', 'Cost', [['', 'All'], ...COST_STATUSES.map((entry) => [entry[0], entry[1]])], params.get('cost_status') ?? '')
    ]),
    links('Clear', [{ label: 'Clear', href: `${CRM_HOME}/influencers` }]),
    table('Influencers', ['Creator', 'Score', 'Fit', 'Rate', '€ / 1k reach', 'Platform', 'Audience', 'Stage', 'Contact'], (board.influencers ?? []).length ? (board.influencers ?? []).map(influencerRow) : [rowOf('No influencers match.', '', '', '', '', '', '', '', '')])
  ]
  for (const row of board.influencers ?? []) {
    blocks.push(form(`cost-${row.id}`, '?/cost', 'POST', 'Save cost', [
      hidden('id', row.id),
      number('cost_eur', 'Rate in euro', row.costEur ?? '', { min: 0, step: 'any', placeholder: '€' }),
      select('cost_status', 'Cost status', COST_STATUSES.map((entry) => [entry[0], entry[1]]), row.costStatus)
    ], { auto: true }))
    blocks.push(form(`stage-${row.id}`, '?/stage', 'POST', 'Save stage', [
      hidden('id', row.id),
      select('stage', 'Stage', INFLUENCER_STAGES.map((entry) => [entry[0], entry[1]]), row.stage)
    ], { auto: true }))
  }
  return blocks
}

function crmInfluencerDetail(data, formResult) {
  if (crmUnavailable(data)) return [note('The CRM needs the database update that is not applied yet.', 'unavailable')]
  const row = data.selected?.influencer
  if (!row) return [note('That influencer no longer exists.')]
  const events = data.selected?.events ?? []
  const templates = data.templates ?? []
  const blocks = [
    links('All influencers', [{ label: 'All influencers', href: `${CRM_HOME}/influencers` }]),
    heading(row.name, 2),
    ...noteResult(formResult)
  ]
  blocks.push(heading('Quick actions', 3))
  blocks.push(form('inf-log-email', '?/log', 'POST', 'Log email sent', [hidden('kind', 'email_sent')]))
  blocks.push(form('inf-log-reply', '?/log', 'POST', 'Log reply', [hidden('kind', 'reply')]))
  const valueOf = (name) => ({
    name: row.name, handle: row.handle, url: row.url, audience: row.audience, topic: row.topic, cost_note: row.costNote,
    cost_source_url: row.costSourceUrl, contact_email: row.contactEmail, contact_url: row.contactUrl, country: row.country
  }[name] ?? '')
  blocks.push(form('influencer-update', '?/update', 'POST', 'Save', [
    ...[['name', 'Name'], ['handle', 'Handle'], ['url', 'URL'], ['audience', 'Audience'], ['topic', 'Niche'], ['cost_note', 'Cost note'], ['cost_source_url', 'Cost source URL'], ['contact_email', 'Contact email'], ['contact_url', 'Contact URL'], ['country', 'Country']].map(([name, label]) => text(name, label, valueOf(name))),
    select('platform', 'Platform', PLATFORMS, row.platform),
    number('cost_eur', 'Rate (€)', row.costEur ?? '', { min: 0, step: 'any' }),
    select('cost_status', 'Cost status', COST_STATUSES, row.costStatus),
    select('fit_score', 'Fit', [['', '—'], ...[1, 2, 3, 4, 5].map((score) => [String(score), String(score)])], row.fitScore == null ? '' : String(row.fitScore)),
    number('avg_views', 'Avg views or opens', row.avgViews ?? '', { min: 0, step: '1' }),
    number('reach', 'Reach per placement', row.reach ?? '', { min: 0, step: '1' }),
    number('avg_comments', 'Avg comments', row.avgComments ?? '', { min: 0, step: '1' }),
    number('engagement_rate', 'Engagement (%)', row.engagementRate ?? '', { min: 0, max: 100, step: 'any' }),
    text('metrics_source_url', 'Metrics source URL', row.metricsSourceUrl ?? ''),
    text('metrics_note', 'Metrics note', row.metricsNote ?? ''),
    textarea('why', 'Why', row.why ?? '', { rows: 3 }),
    textarea('notes', 'Notes', row.notes ?? '', { rows: 6 })
  ]))
  blocks.push(heading('Email', 3))
  blocks.push(form('prepare-email', '?/prepare', 'POST', 'Prepare email', [
    select('template_id', 'Template', templates.map((template) => [template.id, template.name]), templates[0]?.id ?? '', { required: true })
  ]))
  if (!templates.length) blocks.push(note('No templates yet. Add them in Email templates.'))
  if (formResult?.email) {
    blocks.push(prepared(formResult.email.subject, formResult.email.body))
    blocks.push(note('Copy the prepared email.'))
    blocks.push(form('mark-sent', '?/sent', 'POST', 'Mark as sent', [hidden('subject', formResult.email.subject), hidden('body', formResult.email.body)]))
  }
  blocks.push(heading('Events', 3))
  blocks.push(form('inf-add-event', '?/log', 'POST', 'Add', [
    select('kind', 'Kind', [['email_sent', 'Email sent'], ['reply', 'Reply'], ['note', 'Note']], 'note'),
    text('body', 'What happened', '', { placeholder: 'What happened' })
  ]))
  blocks.push(timeline(events.length ? events.map((item) => ({
    kind: INFLUENCER_EVENT_LABELS[item.kind] ?? item.kind,
    body: item.body ?? '',
    sub: '',
    time: `${shortDay(item.at)} ${String(item.at ?? '').slice(11, 16)}`
  })) : [{ kind: '', body: 'No history yet.', sub: '', time: '' }]))
  return blocks
}

const ASSUMPTIONS = {
  youtube: { viewRate: 0.03, ctr: 0.02, signupRate: 0.05 },
  newsletter: { viewRate: 0.4, ctr: 0.03, signupRate: 0.05 },
  podcast: { viewRate: 0.15, ctr: 0.01, signupRate: 0.04 },
  x: { viewRate: 0.05, ctr: 0.01, signupRate: 0.03 },
  linkedin: { viewRate: 0.05, ctr: 0.015, signupRate: 0.04 },
  tiktok: { viewRate: 0.1, ctr: 0.01, signupRate: 0.02 },
  instagram: { viewRate: 0.08, ctr: 0.01, signupRate: 0.02 },
  marketplace: { viewRate: 0.02, ctr: 0.05, signupRate: 0.05 }
}

function crmSimulate(data, search) {
  if (crmUnavailable(data)) return [note('The CRM needs the database update that is not applied yet.', 'unavailable')]
  const options = data.options ?? { budget: 150, includeEstimated: false, pins: {} }
  const result = data.result ?? { candidates: [], chosen: [], totals: { cost: 0, reach: 0, clicks: 0, signups: { low: 0, mid: 0, high: 0 } }, left: 0 }
  const params = searchParamsOf(search)
  const range = (value) => `${Number(value?.mid ?? 0).toFixed(1)} (${Number(value?.low ?? 0).toFixed(1)} to ${Number(value?.high ?? 0).toFixed(1)})`
  const chosenIds = new Set((result.chosen ?? []).map((picked) => picked.id))
  const maxBudget = 100000
  return [
    links('All influencers', [{ label: 'All influencers', href: `${CRM_HOME}/influencers` }]),
    form('simulate', '?/simulate', 'GET', 'Simulate', [
      number('budget', 'Budget (€)', options.budget, { min: 0, max: maxBudget, step: '1' }),
      checkbox('estimated', 'Include estimated prices', options.includeEstimated),
      ...(result.candidates ?? []).flatMap((row) => [
        checkbox('in', `Pin ${row.name} in`, row.pinned === 'in', { value: row.id }),
        checkbox('out', `Pin ${row.name} out`, row.pinned === 'out', { value: row.id })
      ])
    ], { auto: true }),
    note(`€${result.totals.cost} of €${options.budget}. ${result.left < 0 ? `€${-result.left} over` : `€${result.left} left`} · reach ${whole(result.totals.reach)} · clicks ${whole(result.totals.clicks)} · signups ${range(result.totals.signups)}`),
    table('Candidates', ['Creator', 'Platform', 'Cost', 'Reach', 'Signups', 'Picked', 'Pin in', 'Pin out'], (result.candidates ?? []).length ? result.candidates.map((row) => rowOf(
      cell(row.name, `${CRM_HOME}/influencers/${row.id}`),
      platformLabel(row.platform),
      `€${row.costEur}`,
      whole(row.reach),
      range(row.signups),
      chosenIds.has(row.id) ? 'Yes' : '—',
      row.pinned === 'in' ? 'Yes' : '—',
      row.pinned === 'out' ? 'Yes' : '—'
    )) : [rowOf('No influencer has a known cost yet.', '', '', '', '', '', '', '')]),
    heading('Assumptions', 3),
    note('Reach is the reach field, else average views, else audience × view rate. Clicks = reach × click rate. Signups = clicks × signup rate, shown as a range of ×0.5 to ×1.5. Only placements with a known cost count: public prices, plus estimated ones when the toggle is on. Declined creators are left out. The best set is the one with the most expected signups inside the budget.'),
    table('Platform assumptions', ['Platform', 'View rate', 'Click rate', 'Visit to signup'], PLATFORMS.map(([id, label]) => rowOf(label, `${+(ASSUMPTIONS[id].viewRate * 100).toFixed(1)}%`, `${+(ASSUMPTIONS[id].ctr * 100).toFixed(1)}%`, `${+(ASSUMPTIONS[id].signupRate * 100).toFixed(1)}%`))),
    note('Value score, 0 to 100: cost per 1k reach (weight 0.5, 50 at €20 per 1k), engagement (weight 0.2, full at 8%) and fit (weight 0.3). A missing engagement or fit is left out and the weights are rescaled.')
  ]
}

function renderPreview(template, variables) {
  const substitute = (value) => ['name', 'format', 'channel'].reduce((result, key) => result.split(`{${key}}`).join(variables[key] ?? `{${key}}`), String(value ?? ''))
  return { subject: substitute(template.subject), body: substitute(template.body) }
}

function templateVariables(row) {
  if (!row) return { name: 'Alex', format: 'video', channel: 'YouTube' }
  const formats = { youtube: 'video', newsletter: 'newsletter mention', podcast: 'podcast ad', x: 'post', linkedin: 'post', tiktok: 'video', instagram: 'post', marketplace: 'listing' }
  return { name: row.name, format: formats[row.platform] ?? row.platform, channel: platformLabel(row.platform) }
}

function crmTemplates(data, search, formResult) {
  if (crmUnavailable(data)) return [note('The CRM needs the database update that is not applied yet.', 'unavailable')]
  const templates = data.templates ?? []
  const blocks = []
  blocks.push(note('Placeholders: {name}, {format} and {channel}. Plain text substitution. Nothing is sent from here.'))
  blocks.push(...noteResult(formResult))
  if (!templates.length) blocks.push(form('seed-templates', '?/seed', 'POST', 'Add the 3 starting templates', []))
  const variables = templateVariables(null)
  for (const template of templates) {
    blocks.push(heading(template.name, 3))
    blocks.push(form(template.id, '?/update', 'POST', 'Save', [
      hidden('id', template.id),
      text('name', 'Name', template.name, { required: true }),
      select('audience', 'Audience', [['influencer', 'influencer'], ['lead', 'lead']], template.audience),
      text('subject', 'Subject', template.subject, { required: true }),
      textarea('body', 'Body', template.body, { rows: 10, required: true })
    ]))
    blocks.push(form(`delete-${template.id}`, '?/delete', 'POST', 'Delete', [hidden('id', template.id)]))
    const preview = renderPreview(template, variables)
    blocks.push(previewBlock(preview.subject, preview.body))
  }
  blocks.push(heading('New template', 3))
  blocks.push(form('new-template', '?/create', 'POST', 'Add template', [
    text('name', 'Name', '', { required: true }),
    select('audience', 'Audience', [['influencer', 'influencer'], ['lead', 'lead']], 'influencer'),
    text('subject', 'Subject', '', { required: true }),
    textarea('body', 'Body', '', { rows: 10, required: true })
  ]))
  blocks.push(previewBlock('', ''))
  blocks.push(note('Preview with: Sample (Alex, video, YouTube)'))
  return blocks
}

function crmImport(data, formResult) {
  return [
    form('crm-import', '?/import', 'POST', 'Import', [
      file('file', 'CSV file'),
      date('next_action_at', 'First action day', data.firstDay ?? '')
    ]),
    note('Known columns: name, company, role, email, website, source_url, profile_url, country, tags, score, notes, next_action, next_action_at, and the leads and intent leads sheets (name_handle, pain_quote, contact_route, flags, fit_1_5, email_first_line, email_subject). Anything else goes into notes. A route with an @ becomes the email, any other route the profile URL. Rows with an email or website already in the list are skipped. Every new row starts as a lead.'),
    ...noteResult(formResult)
  ]
}

function crmDetailSection(path) {
  if (trimmed(path).startsWith(`${CRM_HOME}/contacts/`)) return 'contact'
  if (trimmed(path).startsWith(`${CRM_HOME}/influencers/simulate`)) return 'simulate'
  if (trimmed(path).startsWith(`${CRM_HOME}/influencers/`)) return 'influencer'
  return ''
}

export function adminModel(path, data, options = {}) {
  const clean = trimmed(path)
  const search = options.search ?? ''
  const formResult = options.form ?? null
  const title = adminTitle(clean)
  const section = adminSection(clean)
  const body = []
  const ranged = ['/app/admin/stats', '/app/admin/stats/growth', '/app/admin/stats/adoption', '/app/admin/stats/collaboration', '/app/admin/stats/geography', '/app/admin/stats/retention', '/app/admin/stats/billing', '/app/admin/stats/traffic', '/app/admin/stats/funnel', '/app/admin/stats/errors', '/app/admin/stats/sources'].includes(clean)
  if (ranged && data?.range) body.push(rangeBlock(data.range, search))
  if (data?.internal) body.push(internalToggle(data.range, data.internal, search))
  if (section === 'crm') {
    const page = clean === CRM_HOME ? 'today' : clean.replace(`${CRM_HOME}/`, '').split('/')[0]
    body.push(crmNav(CRM_HOME, search))
    if (page === 'contacts') {
      if (crmDetailSection(clean)) body.push(...crmContactDetail(data, formResult))
      else body.push(...crmContacts(data, search, formResult))
    } else if (page === 'pipeline') body.push(...crmPipeline(data))
    else if (page === 'influencers') {
      const detail = crmDetailSection(clean)
      if (detail === 'simulate') body.push(...crmSimulate(data, search))
      else if (detail === 'influencer') body.push(...crmInfluencerDetail(data, formResult))
      else body.push(...crmInfluencers(data, search, formResult))
    } else if (page === 'templates') body.push(...crmTemplates(data, search, formResult))
    else if (page === 'import') body.push(...crmImport(data, formResult))
    else body.push(...crmToday(data))
  } else {
    const page = clean === STATS_HOME ? '/app/admin/stats' : clean
    if (clean === STATS_HOME) body.push(...statsOverview(data ?? {}, search))
    else if (clean === `${STATS_HOME}/growth`) body.push(...statsGrowth(data ?? {}))
    else if (clean === `${STATS_HOME}/adoption`) body.push(...statsAdoption(data ?? {}))
    else if (clean === `${STATS_HOME}/collaboration`) body.push(...statsCollaboration(data ?? {}))
    else if (clean === `${STATS_HOME}/geography`) body.push(...statsGeography(data ?? {}))
    else if (clean === `${STATS_HOME}/realtime`) body.push(...statsRealtime(data ?? {}))
    else if (clean === `${STATS_HOME}/retention`) body.push(...statsRetention(data ?? {}, search))
    else if (clean === `${STATS_HOME}/usage`) body.push(...statsUsage(data ?? {}))
    else if (clean === `${STATS_HOME}/projects`) body.push(...statsProjects(data ?? {}))
    else if (clean === `${STATS_HOME}/billing`) body.push(...statsBilling(data ?? {}))
    else if (clean === `${STATS_HOME}/sandboxes`) body.push(...statsSandboxes(data ?? {}, formResult))
    else if (clean === `${STATS_HOME}/traffic`) body.push(...statsTraffic(data ?? {}))
    else if (clean === `${STATS_HOME}/funnel`) body.push(...statsFunnel(data ?? {}, search))
    else if (clean === `${STATS_HOME}/errors`) body.push(...statsErrors(data ?? {}, search))
    else if (clean === `${STATS_HOME}/sources`) body.push(...statsSources(data ?? {}))
    else if (clean === `${STATS_HOME}/devices`) body.push(...statsDevices(data ?? {}, formResult))
  }
  return { title, section, blocks: body }
}

export function adminNav(section, current, search) {
  if (section === 'crm') {
    return CRM_PAGES.map(([suffix, label]) => ({
      path: `${CRM_HOME}${suffix}`,
      label,
      active: trimmed(current) === `${CRM_HOME}${suffix}` || (suffix && trimmed(current).startsWith(`${CRM_HOME}${suffix}`))
    }))
  }
  return STATS_PAGES.map(([suffix, label]) => ({
    path: `${STATS_HOME}${suffix}`,
    label: label === 'Internal devices' ? 'Devices' : label,
    active: trimmed(current) === `${STATS_HOME}${suffix}`
  }))
}
