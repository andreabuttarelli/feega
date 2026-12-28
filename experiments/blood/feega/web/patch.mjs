import fs from 'node:fs'
const D = process.argv[2]
const areas = fs.readdirSync(import.meta.dirname).filter((f) => f.startsWith('area-')).sort().map((f) => `await import('./${f}')`).join('\n')
const edit = (f, fn) => { const p = D + '/' + f; fs.writeFileSync(p, fn(fs.readFileSync(p, 'utf8'))) }
edit('window.js', s => s.replace("  if (!handle) throw Error('Failed to open window')", m => m + "\n  globalThis.blood = { e, handle, wake: () => globalThis.bloodWake?.() }\n  globalThis.feegaRestore?.()"))
edit('host.js', s => s.replace('  function paint(frame) {\n', m => m + '    globalThis.armStageDots?.(frame.surfaces)\n').replace(/^      paint\(frame\)$/m, `      const ink_ = frame.imageCount ? null : [frameDigest(frame), width, height, scale, frame.pointerFocus, showShapes, showLabels].join()
      if (ink_ === null || ink_ !== globalThis.bloodInk || location.search.includes('full')) { paint(frame); globalThis.bloodInk = ink_; clearTimeout(globalThis.bloodSettle); globalThis.bloodSettle = setTimeout(() => { if (lastFrame === frame && frame.quads && (frame.quads.byteLength > 0 || frame.count === 0)) paint(frame) }, 150) }
      globalThis.placeSurfaces?.(frame.surfaces); globalThis.bloodWake = () => send(); globalThis.lastF = frame`))
edit('render.js', s => s.replaceAll('system-ui,sans-serif', '"Feega Layout",system-ui,sans-serif')
  .replace("if (typeof navigator !== 'undefined' && navigator.gpu) {", "if (location.search.includes('gpu') && navigator.gpu) {"))
edit('render.js', s => s.replace('function createQuadPainter(', 'function quadPainter(') + `\nfunction createQuadPainter(...args) {\n  const [ctx, , data, , , , scale] = args, draw = quadPainter(...args)\n  return (p, flags) => {\n    draw(p, flags)\n    const rect = [0, 4, 8, 12].map(o => data.getFloat32(p + QUAD.rect + o, true))\n    globalThis.paintStageDots?.(ctx, rect, decodeHalf(data.getUint16(p + QUAD.fill + 6, true)), scale)\n  }\n}\n`)
edit('index.html', s => s.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<base href="/">')
  .replace('<title>App</title>', '<title>Feega in Blood</title>')
  .replace('</style>', () => "  @font-face { font-family:'Feega Layout'; src:url(font.woff2); font-weight:300 900 }\n  body { background:var(--vscode-editor-background,#080808) } input { color:var(--vscode-foreground,#f2f2f2) !important; font-family:'Feega Layout',system-ui !important }\n  .page { position:absolute; left:0; top:0; overflow:hidden; background:#fff }\n  .page iframe { display:block; border:0; transform-origin:0 0 }\n  #access input, #access-overlay input, #access input:focus-visible, #access-overlay input:focus-visible { outline:none !important }\n</style>")
  .replace('<script type="module" src="host.js"></script>', '<script type="module" src="boot.js"></script>'))
fs.writeFileSync(D + '/boot.js', `await document.fonts.load('14px "Feega Layout"')
await import('./send.js')
await import('./stage-dots.js')
await import('./embeds.js')
${areas}
await import('./engine.js')
await import('./theme.js')
await import('./persist.js')
await import('./host.js')
`)
