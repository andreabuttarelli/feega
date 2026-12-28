import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const served = [...read('./serve.mjs').matchAll(/from '\.\/([^']+)'/g)].map((match) => match[1])

for (const script of ['bundle.sh', 'bundle-linux.sh', 'bundle_win.ps1']) {
  test(`${script} ships every file the server imports`, () => {
    const text = read(`../../svelte-blood/targets/desktop/${script}`)

    assert.deepEqual(served.filter((file) => !text.includes(file)), [])
  })
}
