import test from 'node:test'
import assert from 'node:assert/strict'
import {
  adminModel,
  adminSection,
  adminTitle,
  crmStageLabel,
  formQuery,
  rangeFilter,
  tableFromRows
} from './admin-view.js'

test('admin paths map to their known title and section', () => {
  assert.equal(adminTitle('/app/admin/stats'), 'Overview')
  assert.equal(adminTitle('/app/admin/stats/growth'), 'Growth')
  assert.equal(adminTitle('/app/admin/crm/templates'), 'Email templates')
  assert.equal(adminTitle('/app/admin/crm/contacts/abc'), 'Contacts')
  assert.equal(adminTitle('/app/admin/crm/influencers/abc'), 'Influencers')
  assert.equal(adminTitle('/app/admin/unknown'), 'Admin')
  assert.equal(adminSection('/app/admin/stats/usage'), 'stats')
  assert.equal(adminSection('/app/admin/crm'), 'crm')
  assert.equal(crmStageLabel('call_booked'), 'Demo')
})

test('the range filter keeps the other query values and marks the active preset', () => {
  const filter = rangeFilter({ preset: '30d', from: '2026-11-01', to: '2026-12-01' }, 'q=acme&stage=lead')
  assert.ok(filter.links.some((link) => link.label === '30 days' && link.active && link.href === '?range=30d&q=acme&stage=lead'))
  assert.ok(filter.links.some((link) => link.label === '7 days' && !link.active && link.href === '?range=7d&q=acme&stage=lead'))
  assert.equal(filter.form.method, 'GET')
  assert.ok(filter.form.fields.some((field) => field.name === 'range' && field.value === 'custom' && field.type === 'hidden'))
  assert.ok(filter.form.fields.some((field) => field.name === 'q' && field.value === 'acme' && field.type === 'hidden'))
  assert.ok(filter.form.fields.some((field) => field.name === 'from' && field.type === 'date' && field.value === '2026-11-01'))
})

test('query form fields lose empty values and keep the rest in order', () => {
  assert.equal(formQuery([{ name: 'q', value: 'acme' }, { name: 'stage', value: '' }, { name: 'score', value: '4' }]), 'q=acme&score=4')
})

test('rows become a table with headers and optional links', () => {
  const table = tableFromRows('Top pages', ['Page', 'Visitors'], [{ name: '/pricing', visitors: 20 }, { name: '/', visitors: 40 }], { link: { column: 0, href: (row) => row.name } })
  assert.deepEqual(table.columns, ['Page', 'Visitors'])
  assert.equal(table.rows.length, 2)
  assert.equal(table.rows[0].cells[0].text, '/pricing')
  assert.equal(table.rows[0].cells[0].href, '/pricing')
  assert.equal(table.rows[0].cells[1].text, '20')
})

test('growth page draws a chart per metric and a sign-ups table', () => {
  const model = adminModel('/app/admin/stats/growth', {
    growth: [
      { metric: 'installs', inRange: 10, ever: 100, series: [{ day: '2026-12-01', count: 2, total: 100 }] },
      { metric: 'devices', inRange: 3, ever: 30, series: null }
    ],
    signups: [{ week: '2026-11-30', total: 4, confirmed: 3, blocked: 1 }]
  }, { search: '?range=30d' })
  assert.equal(model.title, 'Growth')
  assert.ok(model.blocks.some((block) => block.kind === 'chart' && block.label === 'Installs per day and cumulative'))
  assert.ok(model.blocks.some((block) => block.kind === 'note' && block.text.includes('installs: 10 in this range, 100 ever')))
  assert.ok(model.blocks.some((block) => block.kind === 'note' && block.text.includes("devices: Couldn't load this metric.")))
  const table = model.blocks.find((block) => block.kind === 'table' && block.title === 'Sign-ups per week')
  assert.deepEqual(table.columns, ['Week', 'Real', 'Confirmed', 'Blocked domains'])
  assert.equal(table.rows[0].cells[0].text, '2026-11-30')
})

test('the overview lists tiles and active install tables', () => {
  const model = adminModel('/app/admin/stats', {
    insights: { activeNow: { count: 5 } },
    reach: { installs: 40, devices: 20 },
    active: { day: [{ period: '2026-12-01', installs: 5, signed_in: 3, anonymous: 2 }], week: [{ period: '2026-11-30', installs: 8, signed_in: 4, anonymous: 4 }] },
    signups: [{ week: '2026-11-30', total: 6 }],
    engagement: [{ week: '2026-11-30', active: 9, returning_installs: 2, returningShare: 22, edits: 7, editsPerInstall: 0.8, editors: 4 }]
  }, { search: '?range=30d' })
  const tiles = model.blocks.find((block) => block.kind === 'tiles')
  assert.deepEqual(tiles.items.map((tile) => tile.label), ['Active now', 'Active, latest day', 'Active, latest week', 'Sign-ups, latest week', 'Installs, ever', 'Devices, ever'])
  assert.ok(model.blocks.some((block) => block.kind === 'table' && block.title === 'Active installs per day, last 30 days'))
  assert.ok(model.blocks.some((block) => block.kind === 'table' && block.title === 'Returning installs and edits per week'))
})

test('a stats page with a range shows the range bar and uses the compact range first', () => {
  const model = adminModel('/app/admin/stats/growth', { range: { preset: '7d', from: '2026-12-21', to: '2026-12-28' }, growth: [], signups: [] }, { search: '?range=7d' })
  assert.equal(model.blocks[0].kind, 'range')
  assert.equal(model.blocks[0].filter.links.find((link) => link.active).label, '7 days')
  assert.equal(model.title, 'Growth')
})

test('errors page shows tiles, chart and filter form', () => {
  const model = adminModel('/app/admin/stats/errors', {
    range: { preset: '30d', from: '2026-11-01', to: '2026-12-01' },
    filters: { event: '', errorClass: '', surface: '', os: '', framework: '' },
    options: { event: ['e1'], errorClass: ['c1'], surface: ['desktop'], os: ['mac'], framework: ['svelte'] },
    totals: { incidents: 2, events: 5, installs: 1 },
    chart: { days: ['2026-12-01'], classes: [{ errorClass: 'c1', values: [2] }] },
    classes: [{ errorClass: 'c1', incidents: 2, events: 5, installs: 1, firstAt: '2026-12-01T00:00:00Z', lastAt: '2026-12-01T02:00:00Z', trend: 10, previous: 1, surface: 'desktop', os: 'mac', framework: 'svelte' }],
    log: [{ at: '2026-12-01T00:00:00Z', event: 'e1', errorClass: 'c1', surface: 'desktop', os: 'mac', framework: 'svelte', message: 'boom' }]
  }, { search: '?range=30d' })
  assert.ok(model.blocks.some((block) => block.kind === 'tiles' && block.items.some((tile) => tile.label === 'Incidents')))
  assert.ok(model.blocks.some((block) => block.kind === 'chart' && block.label === 'Errors per day'))
  const form = model.blocks.find((block) => block.kind === 'form' && block.form.id === 'error-filters')
  assert.ok(form.form.fields.some((field) => field.name === 'class' && field.type === 'select' && field.options.includes('c1')))
  assert.ok(model.blocks.some((block) => block.kind === 'table' && block.title === 'Top classes'))
})

test('devices page lists devices with a remove action and an add form', () => {
  const model = adminModel('/app/admin/stats/devices', { devices: [{ deviceId: 'a'.repeat(32), label: 'MacBook', events: 12, addedAt: '2026-12-01T00:00:00Z' }] }, {})
  const table = model.blocks.find((block) => block.kind === 'table' && block.title === 'Internal devices')
  assert.equal(table.rows[0].cells[0].text, 'MacBook')
  assert.ok(model.blocks.some((block) => block.kind === 'form' && block.form.action === '?/remove' && block.form.fields.some((field) => field.name === 'device_id' && field.value === 'a'.repeat(32))))
  assert.ok(model.blocks.some((block) => block.kind === 'form' && block.form.action === '?/add' && block.form.fields.some((field) => field.name === 'device_id')))
})

test('sandboxes page shows its tables and actions', () => {
  const model = adminModel('/app/admin/stats/sandboxes', {
    view: {
      stats: {
        alert: true,
        today: { hours: 1.5, costMicros: 2_000_000 },
        week: { hours: 10, costMicros: 9_000_000 },
        orphansToday: 1,
        orphansWeek: 2,
        overTwoHours: [{ id: 's1', repo: 'a/b', hours: 3 }],
        recent: [{ id: 'r1', atMs: 1_700_000_000_000, action: 'stop', providerName: 'sbx', reason: 'idle' }],
        stopFailed: 0
      },
      snapshots: { count: 2, gigabytes: 6, monthlyMicros: 480_000, alert: true },
      flags: [{ id: 'f1', atMs: 1_700_000_000_000, subject: 'user', who: 'u1', reason: 'cost' }],
      recent: [{ id: 'x1', atMs: 1_700_000_000_000, state: 'stopped', user: 'u1', org: 'o1', project: 'p1', repo: 'a/b', userId: 'u1' }]
    }
  }, {})
  assert.ok(model.blocks.some((block) => block.kind === 'note' && block.tone === 'error' && block.text.includes('Snapshot storage')))
  assert.ok(model.blocks.some((block) => block.kind === 'form' && block.form.action === '?/unpause' && block.form.fields.some((field) => field.name === 'flag_id' && field.value === 'f1')))
  assert.ok(model.blocks.some((block) => block.kind === 'form' && block.form.action === '?/reveal' && block.form.fields.some((field) => field.name === 'user_id' && field.value === 'u1')))
})

test('CRM contacts page builds the add form, filters and contact table', () => {
  const board = {
    total: 3,
    today: '2026-12-28',
    tags: ['agency', 'it'],
    due: [{ id: 'c1', name: 'Ada', company: 'Acme', nextAction: 'Call', nextActionAt: '2026-12-27', stage: 'lead' }],
    contacts: [{
      id: 'c1', name: 'Ada', kind: 'person', company: 'Acme', stage: 'contacted', channel: 'email', hook: 'Metric', nextAction: 'Call', nextActionAt: '2026-12-27', score: 4, lastContactedAt: '2026-12-01', tags: ['agency']
    }]
  }
  const model = adminModel('/app/admin/crm/contacts', { board }, { search: '?q=ada&stage=contacted' })
  assert.ok(model.blocks.some((block) => block.kind === 'form' && block.form.action === '?/create' && block.form.fields.some((field) => field.name === 'name')))
  assert.ok(model.blocks.some((block) => block.kind === 'form' && block.form.id === 'crm-filters' && block.form.method === 'GET'))
  const table = model.blocks.find((block) => block.kind === 'table' && block.title === 'Contacts')
  assert.equal(table.rows[0].cells[0].href, '/app/admin/crm/contacts/c1')
  assert.equal(table.rows[0].cells[1].text, 'Contacted')
  assert.equal(table.rows[0].cells[2].text, 'Email')
  assert.equal(table.rows[0].cells[3].text, 'Metric')
  assert.equal(table.rows[0].cells[6].text, 'Dec 1')
})

test('CRM today shows due contacts and total', () => {
  const model = adminModel('/app/admin/crm', { board: { total: 2, today: '2026-12-28', due: [{ id: 'c1', name: 'Ada', company: 'Acme', nextAction: 'Call', nextActionAt: '2026-12-27', stage: 'lead' }] } }, {})
  assert.ok(model.blocks.some((block) => block.kind === 'today' && block.items[0].label === 'Ada · Acme'))
  assert.ok(model.blocks.some((block) => block.kind === 'note' && block.text === '2 contacts. Open the list.'))
})

test('a contact detail builds its quick actions, fields and timeline', () => {
  const selected = {
    contact: {
      id: 'c1', name: 'Ada', kind: 'person', company: 'Acme', role: 'CTO', email: 'ada@example.com', website: '', sourceUrl: '', profileUrl: '', contactFormUrl: '',
      country: 'IT', channel: 'email', stack: '', hook: 'Hook', hookSource: '', hookAt: '2026-12-01', fitReason: '', tags: ['agency'], stage: 'contacted',
      nextAction: 'Call', nextActionAt: '2026-12-29', score: 4, dealValueEur: 500, lostReason: '', notes: 'Notes here', createdAt: '', updatedAt: '2026-12-20T10:00:00Z', lastContactedAt: '2026-12-19'
    },
    events: [{ id: 'e1', contactId: 'c1', kind: 'email_sent', body: 'Intro', channel: 'email', templateId: 't1', at: '2026-12-19T10:00:00Z' }]
  }
  const model = adminModel('/app/admin/crm/contacts/c1', { selected, templates: [{ id: 't1', name: 'Ask price', audience: 'lead', subject: 'Hi', body: 'Body' }], today: '2026-12-28' }, {})
  assert.ok(model.blocks.some((block) => block.kind === 'note' && block.text.startsWith('1 email · 0 follow-ups · Email · €500')))
  const update = model.blocks.find((block) => block.kind === 'form' && block.form.action === '?/update')
  assert.equal(update.form.fields.find((field) => field.name === 'name').value, 'Ada')
  assert.equal(update.form.fields.find((field) => field.name === 'notes').type, 'textarea')
  assert.ok(model.blocks.some((block) => block.kind === 'form' && block.form.action === '?/book'))
  assert.ok(model.blocks.some((block) => block.kind === 'timeline' && block.items[0].kind === 'Email sent'))
})

test('influencers page shows budget, import, filters and cost/stage forms', () => {
  const board = {
    budget: { spent: 100, limit: 150, left: 50, over: false },
    influencers: [{
      id: 'i1', name: 'Alex', platform: 'youtube', handle: 'alex', url: '', audience: '10k', topic: 'dev', costEur: 100, costNote: '', costStatus: 'public',
      costSourceUrl: '', contactEmail: 'a@example.com', contactUrl: '', country: 'IT', fitScore: 4, avgViews: 5000, reach: null, avgComments: 10, engagementRate: 5,
      metricsSourceUrl: '', metricsNote: '', why: 'Why', notes: 'Notes', stage: 'quoted', createdAt: '', updatedAt: '2026-12-20T10:00:00Z', lastContactedAt: null
    }]
  }
  const model = adminModel('/app/admin/crm/influencers', { board }, { search: '?platform=youtube' })
  assert.ok(model.blocks.some((block) => block.kind === 'note' && block.text.includes('€100 booked of €150')))
  assert.ok(model.blocks.some((block) => block.kind === 'form' && block.form.action === '?/import'))
  const table = model.blocks.find((block) => block.kind === 'table' && block.title === 'Influencers')
  assert.equal(table.rows[0].cells[0].href, '/app/admin/crm/influencers/i1')
  assert.ok(model.blocks.some((block) => block.kind === 'form' && block.form.action === '?/cost' && block.form.fields.some((field) => field.name === 'cost_eur')))
  assert.ok(model.blocks.some((block) => block.kind === 'form' && block.form.action === '?/stage' && block.form.fields.some((field) => field.name === 'stage')))
})

test('an influencer detail prepares an email and marks it sent', () => {
  const selected = {
    influencer: {
      id: 'i1', name: 'Alex', platform: 'youtube', handle: 'alex', url: '', audience: '10k', topic: 'dev', costEur: 100, costNote: '', costStatus: 'public', costSourceUrl: '',
      contactEmail: 'a@example.com', contactUrl: '', country: 'IT', fitScore: 4, avgViews: 5000, reach: null, avgComments: 10, engagementRate: 5, metricsSourceUrl: '', metricsNote: '',
      why: 'Why', notes: 'Notes', stage: 'quoted', createdAt: '', updatedAt: '2026-12-20T10:00:00Z', lastContactedAt: null
    },
    events: [{ id: 'e1', influencerId: 'i1', kind: 'email_sent', body: 'Intro', at: '2026-12-19T10:00:00Z' }]
  }
  const model = adminModel('/app/admin/crm/influencers/i1', { selected, templates: [{ id: 't1', name: 'Ask price', audience: 'influencer', subject: 'Hi', body: 'Body' }] }, { form: { email: { subject: 'Hi Alex', body: 'Body' } } })
  assert.ok(model.blocks.some((block) => block.kind === 'form' && block.form.action === '?/prepare'))
  assert.ok(model.blocks.some((block) => block.kind === 'prepared' && block.subject === 'Hi Alex'))
  assert.ok(model.blocks.some((block) => block.kind === 'form' && block.form.action === '?/sent'))
})

test('the simulator builds its GET form and candidates table with pin forms', () => {
  const model = adminModel('/app/admin/crm/influencers/simulate', {
    options: { budget: 150, includeEstimated: false, pins: {} },
    result: {
      candidates: [{ id: 'i1', name: 'Alex', platform: 'youtube', costEur: 100, reach: 5000, signups: { low: 5, mid: 10, high: 15 }, pinned: null }],
      chosen: [{ id: 'i1' }],
      left: 50,
      totals: { cost: 100, reach: 5000, clicks: 100, signups: { low: 5, mid: 10, high: 15 } }
    }
  }, { search: '?budget=150' })
  assert.ok(model.blocks.some((block) => block.kind === 'note' && block.text.includes('€100 of €150')))
  const table = model.blocks.find((block) => block.kind === 'table' && block.title === 'Candidates')
  assert.equal(table.rows[0].cells[5].text, 'Yes')
  assert.ok(model.blocks.some((block) => block.kind === 'form' && block.form.action === '?/simulate' && block.form.fields.some((field) => field.name === 'budget')))
  const simForm = model.blocks.find((block) => block.kind === 'form' && block.form.action === '?/simulate').form
  assert.ok(simForm.fields.some((field) => field.name === 'in' && field.type === 'checkbox' && field.value === 'i1'))
})

test('templates page has seed, one form per template, delete and preview', () => {
  const model = adminModel('/app/admin/crm/templates', {
    templates: [{ id: 't1', name: 'Ask price', audience: 'influencer', subject: 'Hi {name}', body: 'Body' }],
    influencers: [{ id: 'i1', name: 'Alex', platform: 'youtube' }]
  }, {})
  assert.ok(model.blocks.some((block) => block.kind === 'form' && block.form.id === 't1' && block.form.action === '?/update'))
  assert.ok(model.blocks.some((block) => block.kind === 'form' && block.form.action === '?/delete'))
  assert.ok(model.blocks.some((block) => block.kind === 'preview' && block.subject === 'Hi Alex'))
})

test('import page has a form and its note, and unavailable CRM says so', () => {
  const model = adminModel('/app/admin/crm/import', { firstDay: '2026-12-01' }, { form: { added: 2, duplicates: 1, skipped: 3 } })
  assert.ok(model.blocks.some((block) => block.kind === 'form' && block.form.action === '?/import' && block.form.fields.some((field) => field.name === 'file' && field.type === 'file')))
  assert.ok(model.blocks.some((block) => block.kind === 'note' && block.text === 'Added 2. Duplicates 1. Skipped 3.'))
  const unavailable = adminModel('/app/admin/crm', { unavailable: true }, {})
  assert.ok(unavailable.blocks.some((block) => block.kind === 'note' && block.tone === 'unavailable'))
})
