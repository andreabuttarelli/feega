import { readdirSync, writeFileSync } from 'node:fs'

const dist = process.argv[2]
const areas = readdirSync(dist).filter((f) => /^area-.*\.js$/.test(f)).sort()
const host = `<script>
const memory = { buffer: new ArrayBuffer(1 << 22) }, text = new TextEncoder(), read = new TextDecoder()
let next = 16, asked = ''
globalThis.blood = { handle: 0, wake() {}, e: {
  memory,
  blood_alloc: (n) => { const p = next; next += (n + 31) & ~15; return p },
  blood_free: (p) => { next = p },
  host_say: (handle, p, n) => webkit.messageHandlers.feega.postMessage(read.decode(new Uint8Array(memory.buffer, p, n).slice())),
  host_ask: (handle, p, max) => { const bytes = text.encode(asked).subarray(0, max); new Uint8Array(memory.buffer).set(bytes, p); return bytes.length },
} }
const post = (message) => webkit.messageHandlers.feega.postMessage(message)
globalThis.open = (url) => { post({ open: String(url) }); return null }
Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text) => post({ copy: String(text) }) } })
globalThis.feegaDesk = (act) => post({ desk: act })
globalThis.turn = (ask) => { asked = ask; globalThis.placeSurfaces?.([]) }
</script>`
const scripts = ['send.js', 'engine.js', 'native-pages.js', 'embeds.js', ...areas].map((f) => `<script type="module" src="${f}"></script>`).join('\n')
writeFileSync(`${dist}/bridge.html`, `<!doctype html><meta charset="utf-8"><div id="labels"></div><canvas id="surface"></canvas>\n${host}\n${scripts}\n`)
