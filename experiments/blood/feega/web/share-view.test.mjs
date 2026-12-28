import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SHARE_STATUS_LABEL,
  shareComments,
  shareEndedAt,
  shareRevisions,
  shareRoute,
  shareSid,
  shareStatusLabel,
  shareTitle
} from './share-view.js'

test('share status labels match the public page', () => {
  assert.equal(shareStatusLabel('open'), 'Awaiting review')
  assert.equal(shareStatusLabel('changes_requested'), 'Changes requested')
  assert.equal(shareStatusLabel('approved'), 'Approved')
  assert.equal(shareStatusLabel(''), SHARE_STATUS_LABEL.open)
})

test('a shared session has a project title and a sid from the path', () => {
  assert.equal(shareTitle('Q4 site'), 'Q4 site - Feega')
  assert.equal(shareTitle(''), 'Session - Feega')
  assert.equal(shareSid({ sid: 'abc12345' }, '/s/other'), 'abc12345')
  assert.equal(shareSid({}, '/s/other'), 'other')
})

test('revision changes and verdicts are separate lines with status labels', () => {
  const revs = shareRevisions({
    revisions: [
      {
        id: 'r1',
        number: 2,
        status: 'changes_requested',
        summary: 'New hero',
        changes: [{ file: 'src/Hero.svelte', prop: 'text', value: 'Build faster' }],
        verdicts: [
          { reviewerId: 'u1', reviewerName: 'Ada', verdict: 'approved', note: '' },
          { reviewerId: 'u2', reviewerName: 'Grace', verdict: 'changes_requested', note: 'shorter' }
        ]
      }
    ]
  })
  assert.equal(revs.length, 1)
  assert.equal(revs[0].status, 'changes_requested')
  assert.equal(revs[0].statusLabel, 'Changes requested')
  assert.deepEqual(revs[0].changes, ['src/Hero.svelte text: Build faster'])
  assert.deepEqual(revs[0].verdicts, ['Ada: Approved', 'Grace: Changes requested - shorter'])
})

test('comments carry their source address, resolved and reply marks', () => {
  const comments = shareComments({
    comments: [{ id: 'c1', authorName: 'Ada', body: 'Nice', sourceFile: 'src/a.svelte', sourceLine: 12, resolvedAt: '2026-12-01T00:00:00Z', parentId: 'p1' }]
  })
  assert.deepEqual(comments, [{ id: 'c1', author: 'Ada', body: 'Nice', source: 'src/a.svelte:12', resolved: true, reply: true }])
  assert.deepEqual(shareComments({}), [])
})

test('only a session address is a share page', () => {
  assert.equal(shareRoute('/s/abc12345'), true)
  assert.equal(shareRoute('/s/abc12345/'), false)
  assert.equal(shareRoute('/s'), false)
  assert.equal(shareRoute('/s/abc/extra'), false)
  assert.equal(shareRoute('/studio'), false)
})

test('an ended date prints in a short readable form', () => {
  assert.equal(typeof shareEndedAt('2026-12-20T10:30:00Z'), 'string')
  assert.ok(shareEndedAt('2026-12-20T10:30:00Z').length > 0)
  assert.equal(shareEndedAt(''), '')
})
