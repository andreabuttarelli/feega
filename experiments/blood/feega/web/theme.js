const lightBg = /^#(?:f|e|d|c)[0-9a-f]{5}$/i

function wanted() {
  const cls = document.body?.classList
  if (cls?.contains('vscode-light') || cls?.contains('vscode-high-contrast-light')) return 'light'
  if (cls?.contains('vscode-dark') || cls?.contains('vscode-high-contrast')) return 'dark'
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--vscode-editor-background').trim()
  if (!bg) return ''
  return lightBg.test(bg) ? 'light' : 'dark'
}

let last = ''
function tell() {
  const next = wanted()
  if (!next || next === last) return
  last = next
  document.documentElement.style.colorScheme = next
  globalThis.feegaSay?.('theme', [next])
}

tell()
new MutationObserver(tell).observe(document.body, { attributes: true, attributeFilter: ['class'] })
addEventListener('feega-engine', tell)
