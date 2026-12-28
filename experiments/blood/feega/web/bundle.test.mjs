import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const served = [...read('./serve.mjs').matchAll(/from '\.\/([^']+)'/g)].map((match) => match[1])

for (const script of ['bundle.sh', 'bundle-linux.sh', 'bundle_win.ps1']) {
  test(`${script} ships every file the server imports`, () => {
    const text = read(`../../svelte-blood/targets/desktop/${script}`)

    assert.deepEqual(served.filter((file) => !text.includes(file)), [])
  })
}

test('the server starts from a folder reached through a link', async () => {
  const root = mkdtempSync(join(tmpdir(), 'blood-serve-'))
  symlinkSync(fileURLToPath(new URL('.', import.meta.url)), join(root, 'web'))
  const child = spawn(process.execPath, [join(root, 'web', 'serve.mjs'), root, '0'])
  const heard = await new Promise((resolve) => {
    child.stdout.once('data', () => resolve(true))
    child.once('exit', () => resolve(false))
  })
  child.kill()
  rmSync(root, { recursive: true, force: true })

  assert.equal(heard, true)
})
