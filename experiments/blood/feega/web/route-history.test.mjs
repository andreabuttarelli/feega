import test from 'node:test'
import assert from 'node:assert/strict'
import { browseHistory } from './route-history.js'

test('visiting keeps one copy of the current route and starts at the empty home', () => {
  const shown = []
  const history = browseHistory((route) => shown.push(route))
  assert.equal(history.current(), '/')
  assert.equal(history.canBack(), false)
  assert.equal(history.canForward(), false)
  history.visited('/')
  history.visited('/about')
  history.visited('/about')
  assert.equal(history.current(), '/about')
  assert.equal(history.canBack(), true)
  assert.equal(history.canForward(), false)
  assert.deepEqual(shown, [])
})

test('back and forward walk the history and report each route', () => {
  const shown = []
  const history = browseHistory((route) => shown.push(route))
  history.visited('/')
  history.visited('/about')
  assert.equal(history.back(), true)
  assert.equal(history.current(), '/')
  assert.equal(history.canBack(), false)
  assert.equal(history.canForward(), true)
  assert.equal(history.forward(), true)
  assert.equal(history.current(), '/about')
  assert.equal(history.forward(), false)
  assert.deepEqual(shown, ['/', '/about'])
})

test('visiting after going back drops the forward history', () => {
  const history = browseHistory()
  history.visited('/')
  history.visited('/about')
  history.back()
  history.visited('/pricing')
  assert.equal(history.forward(), false)
  assert.equal(history.back(), true)
  assert.equal(history.current(), '/')
})
