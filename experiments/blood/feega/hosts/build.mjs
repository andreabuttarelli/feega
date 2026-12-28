import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { patchTree } from './patches.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
const blood = resolve(here, '../..')
const repo = resolve(blood, '../..')
const build = join(blood, 'feega/build')
const hosts = join(build, 'hosts')
const tree = join(hosts, 'tree')
const tmp = join(build, 'tmp')
const web = join(build, 'web/dist')
const page = join(here, 'page.mjs')

function copy(src, dst, filter = () => true) {
  rmSync(dst, { recursive: true, force: true })
  mkdirSync(dst, { recursive: true })
  cpSync(src, dst, { recursive: true, filter: (path) => filter(path) })
}

function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, stdio: 'inherit', env: { ...process.env, TMPDIR: tmp, TMP: tmp, TEMP: tmp, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } })
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed`)
}

function sourceTree() {
  rmSync(tree, { recursive: true, force: true })
  mkdirSync(tmp, { recursive: true })
  const skip = (path) => !/(?:^|\/)(?:node_modules|dist|test|\.git)(?:\/|$)/.test(path.slice(repo.length + 1))
  copy(join(repo, 'inspect'), join(tree, 'inspect'), skip)
  copy(join(repo, 'npx'), join(tree, 'npx'), skip)
  copy(join(repo, 'packages'), join(tree, 'packages'), skip)
  copy(join(repo, 'cli'), join(tree, 'cli'), skip)
  mkdirSync(join(tree, 'desktop/src'), { recursive: true })
  copy(join(repo, 'desktop/src/renderer'), join(tree, 'desktop/src/renderer'))
  copy(join(repo, 'src'), join(tree, 'src'), skip)
  writeFileSync(join(tree, 'tsconfig.json'), JSON.stringify({ compilerOptions: { target: 'ES2022', module: 'ESNext', moduleResolution: 'bundler', allowImportingTsExtensions: true, skipLibCheck: true, resolveJsonModule: true, noEmit: true } }))
}

function bloodWebview(dst, home) {
  rmSync(dst, { recursive: true, force: true })
  mkdirSync(dst, { recursive: true })
  cpSync(web, dst, { recursive: true })
  if (home && existsSync(home)) cpSync(home, join(dst, 'home'), { recursive: true })
}

function assemble() {
  const inspectWeb = join(tree, 'inspect/dist/webview')
  const home = join(hosts, 'home-original')
  copy(join(inspectWeb, 'home'), home)
  bloodWebview(inspectWeb, home)
  bloodWebview(join(tree, 'npx/dist/webview'), home)

  copy(join(tree, 'npx/dist'), join(hosts, 'npx'))
  const extension = join(hosts, 'extension')
  rmSync(extension, { recursive: true, force: true })
  mkdirSync(join(extension, 'dist'), { recursive: true })
  for (const name of ['package.json', 'README.md', 'LICENSE', 'CHANGELOG.md']) {
    const file = join(tree, 'inspect', name)
    if (existsSync(file)) cpSync(file, join(extension, name))
  }
  cpSync(join(tree, 'inspect/images'), join(extension, 'images'), { recursive: true })
  cpSync(join(tree, 'inspect/dist'), join(extension, 'dist'), { recursive: true })
  rmSync(home, { recursive: true, force: true })
}

function vsix() {
  const tool = spawnSync('sh', ['-c', 'command -v vsce'], { encoding: 'utf8' })
  if (tool.status !== 0 || !tool.stdout.trim()) {
    console.log('vsce not installed: extension assembled under feega/build/hosts/extension, .vsix not packaged')
    return
  }
  const out = join(hosts, 'feega-vsix.vsix')
  run(tool.stdout.trim(), ['package', '--no-dependencies', '--out', out], join(hosts, 'extension'))
  console.log(out)
}

if (!existsSync(join(web, 'index.html'))) throw new Error('feega/build/web/dist missing: run sh feega/build.sh first')
sourceTree()
patchTree(tree, page)
run(process.execPath, [join(tree, 'npx/build.mjs')], join(tree, 'npx'))
assemble()
vsix()
console.log(join(hosts, 'npx'))
