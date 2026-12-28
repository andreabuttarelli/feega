import assert from 'node:assert/strict'
import { test } from 'node:test'

const said = []
const page = { classes: new Set(), background: '' }
globalThis.document = { body: { classList: { contains: (name) => page.classes.has(name) } }, documentElement: { style: {} } }
globalThis.getComputedStyle = () => ({ getPropertyValue: () => page.background })
globalThis.MutationObserver = class { observe() {} }
globalThis.addEventListener = (name, heard) => { page.heard = heard }
globalThis.feegaSay = (head, rows) => said.push([head, ...rows])
await import('./theme.js')

test('a page outside VS Code keeps the theme the person chose', () => {
  assert.deepEqual(said, [])
})

test('the VS Code theme reaches Blood', () => {
  page.classes.add('vscode-light')
  page.heard()

  assert.deepEqual(said, [['theme', 'light']])
})
