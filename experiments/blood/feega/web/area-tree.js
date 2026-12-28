export {}
const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const short = (s, n) => { const t = clean(s); return t.length > n ? t.slice(0, n) : t }
const say = (rows) => { globalThis.feegaSay?.('tree', rows) }
const ask = (kind) => { globalThis.feegaSend?.(JSON.stringify({ kind })) }

function branch() { return { row: null, branches: new Map() } }

function pageRows(routes) {
  const root = branch()
  for (const row of routes) {
    const route = String(row?.route ?? '')
    if (!route) continue
    let at = root
    for (const part of route.split('/').filter(Boolean)) {
      if (!at.branches.has(part)) at.branches.set(part, branch())
      at = at.branches.get(part)
    }
    at.row = row
  }
  const out = ['pages']
  const sorted = (at) => [...at.branches].sort(([a], [b]) => a.localeCompare(b))
  const walk = (at, depth, path, anc) => {
    const row = at.row
    const kids = sorted(at)
    if (row === null && kids.length === 1 && kids[0][1].branches.size > 0) {
      const [part, inner] = kids[0]
      walk(inner, depth, path ? `${path}/${part}` : part, anc)
      return
    }
    const live = row !== null
    const label = live ? (row.route === '/' ? '/' : path.split('/').pop()) : path
    const id = live ? String(row.route) : `pg:${path}`
    out.push(['page', id, depth, label, live ? String(row.route) : '', live ? (row.dynamic ? 2 : 1) : 0, anc].join('\t'))
    if (kids.length === 0) return
    const next = anc ? `${anc}|${id}` : id
    for (const [part, inner] of kids) walk(inner, depth + 1, path ? `${path}/${part}` : part, next)
  }
  if (root.row) {
    const row = root.row
    out.push(['page', String(row.route), 0, '/', String(row.route), row.dynamic ? 2 : 1, ''].join('\t'))
  }
  for (const [part, inner] of sorted(root)) walk(inner, root.row ? 1 : 0, part, '')
  return out
}

function compRows(components) {
  const root = { folders: new Map(), rows: [] }
  for (const row of components) {
    const folder = String(row?.folder ?? '')
    let at = root
    for (const part of folder.split('/').filter(Boolean)) {
      if (!at.folders.has(part)) at.folders.set(part, { folders: new Map(), rows: [] })
      at = at.folders.get(part)
    }
    at.rows.push(row)
  }
  const out = ['comps']
  const walk = (at, depth, path, anc) => {
    for (const [part, inner] of [...at.folders].sort(([a], [b]) => a.localeCompare(b))) {
      const next = path ? `${path}/${part}` : part
      const id = `cf:${next}`
      out.push(['comp', id, depth, part, '', 0, 1, anc].join('\t'))
      walk(inner, depth + 1, next, anc ? `${anc}|${id}` : id)
    }
    for (const row of [...at.rows].sort((a, b) => String(a?.name ?? '').localeCompare(String(b?.name ?? '')))) {
      out.push(['comp', `${row?.file ?? ''}::${row?.name ?? ''}`, depth, clean(row?.name), clean(row?.file), Number(row?.uses ?? 0), 0, anc].join('\t'))
    }
  }
  walk(root, 0, '', '')
  return out
}

function libRows(items) {
  const out = ['lib']
  for (const item of items) {
    out.push(['item', clean(item?.id), clean(item?.name), short(item?.description, 160), clean(item?.category), clean(item?.tier), clean(item?.collection), clean((item?.tags ?? []).join(' '))].join('\t'))
  }
  return out
}

function layerRows(tree) {
  const out = []
  const walk = (list, depth, prefix) => {
    list.forEach((node, i) => {
      const id = `${prefix}.${i}`
      const label = clean(node?.name ?? node?.tag ?? 'element')
      const kids = Array.isArray(node?.children) && node.children.length > 0
      out.push([id, depth, label, kids ? 1 : 0].join('\t'))
      if (kids) walk(node.children, depth + 1, id)
    })
  }
  walk(Array.isArray(tree) ? tree : [], 0, 'l')
  return out
}

let liveFrame = null
let liveSrc = ''
let treeAsked = 0

function askTree() {
  const frame = liveFrame
  if (!frame || !frame.src) return
  if (Date.now() - treeAsked < 700) return
  try {
    frame.contentWindow?.postMessage({ type: 'feega:tree' }, '*')
    treeAsked = Date.now()
  } catch {}
}

function wireFrames() {
  const frame = document.querySelector('iframe[title="Live page"]')
  if (!frame) return
  if (frame !== liveFrame) {
    liveFrame = frame
    liveSrc = frame.src
    frame.addEventListener('load', () => { setTimeout(askTree, 250); setTimeout(askTree, 1200) })
    setTimeout(askTree, 500)
    setTimeout(askTree, 1600)
  } else if (frame.src && frame.src !== liveSrc) {
    liveSrc = frame.src
    setTimeout(askTree, 500)
    setTimeout(askTree, 1600)
  } else if (liveFrame && !document.body.contains(liveFrame)) {
    liveFrame = frame
    setTimeout(askTree, 500)
  }
}

setInterval(() => {
  if (globalThis.feegaCalm?.moving()) return
  wireFrames()
}, 500)

addEventListener('message', (event) => {
  const data = event.data
  if (!data || typeof data !== 'object') return
  if (data.type !== 'feega:tree:result') return
  if (!liveFrame || event.source !== liveFrame.contentWindow) return
  if (!Array.isArray(data.tree)) return
  globalThis.feegaSay?.('layers', layerRows(data.tree))
})

addEventListener('feega-message', (event) => {
  const message = event.detail
  if (!message || typeof message !== 'object') return
  switch (message.kind) {
    case 'app':
      ask('routes')
      treeAsked = 0
      setTimeout(askTree, 600)
      break
    case 'routes':
      setTimeout(askTree, 500)
      say(pageRows(Array.isArray(message.routes) ? message.routes : []))
      break
    case 'components':
      say(compRows(Array.isArray(message.components) ? message.components : []))
      break
    case 'library':
      say(libRows(Array.isArray(message.items) ? message.items : []))
      break
    case 'page-created':
      say([`created\t${clean(message.route)}`])
      ask('routes')
      break
    case 'edited':
      if (message.ok === false && message.reason) say([`newpageerr\t${clean(message.reason)}`])
      break
  }
})
