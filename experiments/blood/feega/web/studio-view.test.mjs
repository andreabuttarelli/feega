import test from 'node:test'
import assert from 'node:assert/strict'
import {
  OVERLAY_CHANNEL,
  OVERLAY_MSG,
  changesOf,
  fieldItems,
  flat,
  groupOf,
  isOverlayMessage,
  overlayField,
  overlayMessage,
  pendingCount,
  publishedBy,
  remoteDrafts,
  scheduleFailed,
  sectionsOf,
  setDraft,
  viewColumns
} from './studio-view.js'

const FIELDS = [
  { id: 'f0', text: 'Build faster', verdict: 'editable', note: '', places: [{ file: 'src/a.svelte', occurrence: 0 }] },
  { id: 'f1', text: 'Welcome', verdict: 'shared', note: 'Used in 2 places', places: [] },
  { id: 'f2', text: 'Welcome', verdict: 'shared', note: 'Used in 2 places', places: [] },
  { id: 'f3', text: 'Locked copy', verdict: 'locked', note: 'Not found as plain text in the code', places: [] },
  { id: 'f4', text: 'Hello {name}', verdict: 'editable', note: '', template: 'Hello {name}', places: [], section: 'Form messages', label: 'Name' }
]

test('fields become labelled items with sections and kinds', () => {
  const items = fieldItems(FIELDS, { f0: 'Ship faster' }, [{ route: '/', original: 'Build faster', text: 'Ship faster', by: 'Ada', at: '2026-12-20T00:00:00Z', status: 'draft' }])
  assert.equal(items[0].label, 'Text')
  assert.equal(items[0].section, 'Texts')
  assert.equal(items[0].kind, 'short')
  assert.equal(items[0].value, 'Ship faster')
  assert.equal(items[0].savedBy, 'Ada')
  assert.equal(items[1].value, 'Welcome')
  assert.equal(items[3].locked, true)
  assert.equal(items[4].kind, 'template')
  assert.equal(items[4].section, 'Form messages')
  assert.equal(items[4].label, 'Name')
  const sections = sectionsOf(items)
  assert.deepEqual(sections.map((one) => one.title), ['Texts', 'Form messages'])
  assert.equal(sections[0].items.length, 4)
})

test('a long text field is a textarea kind', () => {
  const items = fieldItems([{ id: 'a', text: 'x'.repeat(61), verdict: 'editable', note: '' }], {})
  assert.equal(items[0].kind, 'long')
})

test('locking follows the verdict and waiting notes published drafts', () => {
  const remote = [{ route: '/', original: 'Locked copy', text: 'Locked copy', by: 'Ada', at: '', status: 'published' }]
  const items = fieldItems(FIELDS, {}, remote)
  assert.equal(items[3].locked, true)
  assert.equal(items[3].value, 'Locked copy')
})

test('shared fields are edited together and reset when equal again', () => {
  assert.deepEqual(groupOf(FIELDS, 'f1').map((one) => one.id), ['f1', 'f2'])
  assert.deepEqual(groupOf(FIELDS, 'f0').map((one) => one.id), ['f0'])
  assert.equal(groupOf(FIELDS, 'f3').length, 0)
  const next = setDraft(FIELDS, {}, 'f1', 'Hello')
  assert.deepEqual(next, { f1: 'Hello', f2: 'Hello' })
  assert.deepEqual(setDraft(FIELDS, next, 'f1', 'Welcome'), {})
  assert.equal(flat('  a\n  b  '), 'a b')
})

test('remote drafts replace local values unless a save is in flight', () => {
  const remote = [
    { route: '/', original: 'Build faster', text: 'Ship faster', by: 'Ada', at: '', status: 'draft' },
    { route: '/', original: 'Welcome', text: 'Hello', by: 'Ada', at: '', status: 'draft' },
    { route: '/', original: 'Locked copy', text: 'Changed', by: 'Ada', at: '', status: 'draft' }
  ]
  const next = remoteDrafts(FIELDS, { f0: 'Local' }, remote, ['f0'])
  assert.deepEqual(next, { f0: 'Local', f1: 'Hello', f2: 'Hello' })
  assert.deepEqual(remoteDrafts(FIELDS, { f0: 'Local' }, remote, []), { f0: 'Ship faster', f1: 'Hello', f2: 'Hello' })
})

test('changes list is distinct by text and counts pending approvals', () => {
  const drafts = { f1: 'Hi', f2: 'Hi' }
  const theChanges = changesOf(FIELDS, drafts)
  assert.equal(theChanges.length, 1)
  assert.equal(theChanges[0].was, 'Welcome')
  assert.equal(theChanges[0].now, 'Hi')
  assert.equal(pendingCount([{ status: 'draft' }, { status: 'pending' }, { status: 'published' }]), 1)
})

test('published drafts rebase the field text', () => {
  const remote = [{ status: 'published', original: 'Build faster', text: 'Ship faster' }]
  assert.deepEqual(publishedBy(FIELDS, remote), [{ id: 'f0', text: 'Ship faster' }])
})

test('a failed schedule exposes its error', () => {
  assert.equal(scheduleFailed([{ status: 'failed', error: 'No access' }, { status: 'scheduled', error: null }]), 'No access')
  assert.equal(scheduleFailed([{ status: 'scheduled', error: null }]), '')
})

test('view rows list their columns in order', () => {
  assert.deepEqual(viewColumns([{ a: 1, b: 2 }, { b: 3, c: 4 }]), ['a', 'b', 'c'])
})

test('overlay messages use the site channel and only carry known fields', () => {
  assert.equal(OVERLAY_CHANNEL, 'feega-site-overlay')
  assert.deepEqual(overlayMessage(OVERLAY_MSG.Hello), { channel: 'feega-site-overlay', msg: 'hello' })
  assert.deepEqual(overlayMessage(OVERLAY_MSG.Draft, { id: 'f0', text: 'Hi' }), { channel: 'feega-site-overlay', msg: 'draft', id: 'f0', text: 'Hi' })
  assert.equal(isOverlayMessage(overlayMessage(OVERLAY_MSG.Ready)), true)
  assert.equal(isOverlayMessage({ channel: 'other' }), false)
  assert.equal(isOverlayMessage(null), false)
  assert.deepEqual(overlayField({ id: 'f0', text: 'Hi', verdict: 'editable', note: '', places: [] }), { id: 'f0', text: 'Hi', verdict: 'editable', note: '' })
})
