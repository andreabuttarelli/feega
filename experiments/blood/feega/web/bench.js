// Same gesture in both editors: open the page, paste this in the browser console, don't touch the mouse for 12 s.
(async () => {
  const x = innerWidth * 0.75, y = innerHeight * 0.88 - 60, el = document.elementFromPoint(x, y), wait = ms => new Promise(r => setTimeout(r, ms))
  const run = async (name, step) => {
    const f = []; let on = true, last = performance.now(), i = 0
    await new Promise(done => { const tick = t => { f.push(t - last); last = t; const o = step(i++); el.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: x, clientY: y, deltaMode: 0, ...o })); i < 300 ? requestAnimationFrame(tick) : done() }; requestAnimationFrame(tick) })
    const s = f.slice(5).sort((a, b) => a - b), sum = s.reduce((a, b) => a + b, 0)
    return { test: name, fps: Math.round(1000 * s.length / sum), 'median ms': +s[s.length >> 1].toFixed(1), 'p95 ms': +s[Math.floor(s.length * 0.95)].toFixed(1), 'worst ms': +s.at(-1).toFixed(1) }
  }
  const pan = await run('pan', i => ({ deltaX: i % 60 < 30 ? 6 : -6, deltaY: i % 60 < 30 ? 4 : -4 })); await wait(500)
  const zoom = await run('zoom', i => ({ ctrlKey: true, deltaY: i % 60 < 30 ? 4 : -4 }))
  const gpu = navigator.gpu ? !!(await navigator.gpu.requestAdapter()) : false
  console.table([pan, zoom]); console.log('WebGPU:', gpu, '· screen:', innerWidth + '×' + innerHeight, '@' + devicePixelRatio)
  const d = document.createElement('div'); d.style.cssText = 'position:fixed;z-index:99999;right:24px;top:56px;background:#000;color:#fff;font:14px/1.6 ui-monospace,monospace;padding:14px 18px;border-radius:10px;white-space:pre;border:1px solid #444'
  d.textContent = [pan, zoom].map(r => `${r.test.padEnd(5)} ${r.fps} fps   median ${r['median ms']} ms   p95 ${r['p95 ms']} ms   worst ${r['worst ms']} ms`).join('\n') + `\nWebGPU: ${gpu}   ${innerWidth}×${innerHeight} @${devicePixelRatio}\n(click to close)`; d.onclick = () => d.remove(); document.body.append(d)
})()
