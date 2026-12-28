import test from 'node:test'
import assert from 'node:assert/strict'
import { decodePageData, pageDataUrl } from './webpage.js'

test('page data urls keep the query and put __data.json after the path', () => {
  assert.equal(pageDataUrl('/'), '/__data.json')
  assert.equal(pageDataUrl('/app/links?joined=new'), '/app/links/__data.json?joined=new')
  assert.equal(pageDataUrl('/s/abcdefghij?guest=1#x'), '/s/abcdefghij/__data.json?guest=1')
  assert.equal(pageDataUrl('/app/settings/'), '/app/settings/__data.json')
})

test('page data decodes server redirects and error messages', () => {
  assert.deepEqual(decodePageData({ type: 'redirect', location: '/login' }), { data: null, redirect: '/login', error: '' })
  assert.deepEqual(decodePageData({ message: 'This link is gone' }), { data: null, redirect: '', error: 'This link is gone' })
  assert.deepEqual(decodePageData({ nodes: [{ type: 'error', error: { message: 'Not found' } }] }), { data: null, redirect: '', error: 'Not found' })
})

test('page data merges devalue nodes like SvelteKit sends them', () => {
  const decoded = decodePageData({
    type: 'data',
    nodes: [
      { type: 'data', data: [{ user: 1 }, { name: 2 }, 'ada'] },
      { type: 'data', data: [{ emailUnproven: 1, items: 2, when: 4, missing: -1 }, true, [3, 4], { id: 5, ok: 6 }, ['Date', '2026-12-28T10:00:00.000Z'], 'one', false] },
      { type: 'skip' }
    ]
  })
  assert.equal(decoded.redirect, '')
  assert.equal(decoded.error, '')
  assert.equal(decoded.data.user.name, 'ada')
  assert.equal(decoded.data.emailUnproven, true)
  assert.deepEqual(decoded.data.items, [{ id: 'one', ok: false }, new Date('2026-12-28T10:00:00.000Z')])
  assert.deepEqual(decoded.data.missing, undefined)
})
