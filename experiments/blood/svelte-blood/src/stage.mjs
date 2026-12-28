// Stages DIR/src + kit + targets/<t> into DIR/build/<t>, then checks, runs or builds it.
import { spawnSync } from 'node:child_process'
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { basename, extname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
export const TARGETS = ['desktop', 'web', 'mobile']
const VENULE = '0.0.4'
const venule = (...args) => ['-y', `venule@${VENULE}`, ...args]

const bloodFiles = (dir) => readdirSync(dir).filter((f) => f.endsWith('.blood') && f !== 'package.blood')

function exec(cmd, args, cwd, capture = false) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', stdio: capture ? 'pipe' : 'inherit', maxBuffer: 1 << 26 })
  const output = r.error ? `${cmd}: ${r.error.message}` : `${r.stdout ?? ''}${r.stderr ?? ''}`
  return { ok: r.status === 0, output }
}

function must(cmd, args, cwd) {
  if (!exec(cmd, args, cwd).ok) throw new Error(`${cmd} ${args.join(' ')} failed in ${cwd}`)
}

function stage(dir, target) {
  const app = join(dir, 'src')
  const from = join(root, 'targets', target)
  const out = join(dir, 'build', target)
  // The web build is a workspace: the app package beside the vendored `ui.web`.
  const pkg = target === 'web' ? join(out, 'app') : out
  const src = join(pkg, 'src')
  // Only src/ is regenerated: locks, node_modules and build caches stay.
  rmSync(src, { recursive: true, force: true })
  mkdirSync(join(src, 'kit'), { recursive: true })
  const kit = join(root, 'kit', 'ui')
  for (const f of bloodFiles(kit)) copyFileSync(join(kit, f), join(src, 'kit', f))
  const systemKit = join(from, 'kit')
  for (const f of existsSync(systemKit) ? bloodFiles(systemKit) : []) copyFileSync(join(systemKit, f), join(src, 'kit', f))
  for (const f of bloodFiles(app)) {
    writeFileSync(join(src, f), readFileSync(join(app, f), 'utf8').replace(/\bkit\.View</g, 'ui.View<'))
  }
  if (target === 'mobile') {
    stageVenule(dir, from, out)
    return out
  }
  for (const f of bloodFiles(from)) copyFileSync(join(from, f), join(src, `host_${f}`))
  copyFileSync(join(from, 'package.blood'), join(pkg, 'package.blood'))
  for (const f of readdirSync(from).filter((f) => /\.(m|c|cpp|h)$/.test(f))) copyFileSync(join(from, f), join(pkg, f))
  if (target === 'desktop') {
    const vendorOut = join(pkg, 'vendor')
    rmSync(vendorOut, { recursive: true, force: true })
    const vendorIn = join(from, 'vendor')
    if (existsSync(vendorIn)) cpSync(vendorIn, vendorOut, { recursive: true })
  }
  if (target === 'web') {
    cpSync(join(from, 'uiweb'), join(out, 'uiweb'), { recursive: true })
    writeFileSync(join(out, 'workspace.blood'), 'Workspace { members: ["app", "uiweb"] }\n')
  }
  return out
}

/** The rest of what `venule init` makes, around the sources already in `out/src`. */
function stageVenule(dir, from, out) {
  const sources = bloodFiles(join(out, 'src')).map((f) => readFileSync(join(out, 'src', f), 'utf8'))
  const dark = sources.some((t) => /pub struct State\s*\{(?:(?!\n\}|\bfn\b)[\s\S])*?\bdark\s*:\s*bool/.test(t) && /^namespace app[ \t]*$/m.test(t)) &&
    sources.some((t) => /^namespace app\.theme[ \t]*$/m.test(t))
  copyFileSync(join(from, dark ? 'dark.blood' : 'follow.blood'), join(out, 'src', 'host_mobile.blood'))
  // The app's name is its folder's; Venule makes the bundle id from it.
  const slug = basename(dir).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-+$/g, '')
  const name = ['', 'core', 'classic', 'modules', 'simple'].includes(slug) ? 'app' : slug
  const toml = readFileSync(join(from, 'venule.toml'), 'utf8').replace('@NAME@', name).replace('@VERSION@', VENULE)
  writeFileSync(join(out, 'venule.toml'), toml)
  copyFileSync(join(from, '.gitignore'), join(out, '.gitignore'))
}

export function sync(dir, targets = TARGETS) {
  dir = resolve(dir)
  return Object.fromEntries(targets.map((t) => [t, stage(dir, t)]))
}

function lock(out) {
  if (existsSync(join(out, 'package.lock'))) return
  if (exec('blood', ['pkg', 'lock', '--offline'], out).ok) return
  must('blood', ['pkg', 'lock'], out)
}

export async function check(dir, targets = TARGETS) {
  const staged = sync(dir, targets)
  const results = {}
  for (const [t, out] of Object.entries(staged)) {
    try {
      if (t === 'mobile') results[t] = exec('npx', venule('check'), out, true)
      else {
        lock(out)
        results[t] = exec('blood', ['check'], out, true)
      }
    } catch (e) {
      results[t] = { ok: false, output: String(e.message ?? e) }
    }
  }
  return { ok: Object.values(results).every((r) => r.ok), targets: results }
}

function buildWeb(out) {
  lock(out)
  const dist = join(out, 'dist')
  rmSync(dist, { recursive: true, force: true })
  mkdirSync(dist, { recursive: true })
  must('blood', ['build', 'app', '--cdylib', '--target', 'wasm32-unknown-unknown', '-o', join(dist, 'surface.wasm')], out)
  cpSync(join(root, 'targets/web/host'), dist, { recursive: true })
  copyFileSync(join(root, 'targets/web/index.html'), join(dist, 'index.html'))
  return dist
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.wasm': 'application/wasm', '.wgsl': 'text/plain' }

export function serve(dist, port = Number(process.env.PORT ?? 8080)) {
  const server = createServer((req, res) => {
    const name = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html'
    if (!readdirSync(dist).includes(name)) return res.writeHead(404).end()
    res.writeHead(200, { 'content-type': TYPES[extname(name)] ?? 'text/plain', 'cache-control': 'no-store' })
    res.end(readFileSync(join(dist, name)))
  })
  return new Promise((done, fail) => server.once('error', fail).listen(port, '127.0.0.1', () => done(server)))
}

export async function build(dir, target) {
  if (!TARGETS.includes(target)) throw new Error(`target must be one of ${TARGETS.join(', ')}`)
  const out = sync(dir, [target])[target]
  if (target === 'web') return buildWeb(out)
  if (target === 'desktop') {
    lock(out)
    must('blood', ['build', '-o', join(out, 'app')], out)
    return join(out, 'app')
  }
  // Needs Xcode (macOS) or the Android SDK and NDK; `npx venule doctor` says what is missing.
  must('npx', venule('build', '--platform', process.platform === 'darwin' ? 'ios' : 'android'), out)
  return join(out, 'build')
}

export async function run(dir, target) {
  if (!TARGETS.includes(target)) throw new Error(`target must be one of ${TARGETS.join(', ')}`)
  if (target === 'web') {
    const server = await serve(await build(dir, target))
    console.log(`http://localhost:${server.address().port}/`)
    return server
  }
  const out = sync(dir, [target])[target]
  if (target === 'desktop') {
    lock(out)
    return must('blood', ['run'], out)
  }
  must('npx', venule('dev'), out)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [verb, dir, target] = process.argv.slice(2)
  if (verb === 'sync') sync(dir)
  else if (verb === 'check') {
    const r = await check(dir, target ? [target] : TARGETS)
    for (const [t, x] of Object.entries(r.targets)) console.log(`${t}: ${x.ok ? 'ok' : `FAIL\n${x.output.slice(-4000)}`}`)
    process.exitCode = r.ok ? 0 : 1
  } else if (verb === 'build') console.log(await build(dir, target))
  else if (verb === 'run') await run(dir, target)
  else {
    console.error('usage: node stage.mjs sync|check|build|run DIR [desktop|web|mobile]')
    process.exitCode = 2
  }
}
