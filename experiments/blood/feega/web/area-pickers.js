import { ICON_SETS, SCENE_RUNTIME, SCENE_FONT, SCENE_LICENSE } from './area-pickers-assets.js'

export {}

const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const enc = (s) => { const t = clean(s); return t === '' ? '~' : t }
const flag = (b) => (b ? '1' : '0')
const send = (message) => { globalThis.feegaSend?.(JSON.stringify(message)) }
const say = (rows) => { globalThis.feegaSay?.('pickers', rows) }
const sayServer = (rows) => { globalThis.feegaSay?.('server', rows) }

const state = {
  pick: null,
  pickCount: 1,
  catalog: { plugins: [], disabled: [] },
  entries: [],
  notice: '',
  opened: new Map(),
  server: { state: 'detecting', reason: '', reach: 'any', info: null },
  web: { typed: '', refusal: '', added: [], seeded: false },
  offers: [],
  apps: { open: false, list: [], current: null },
  media: null,
  plugin: null,
  probeId: 0,
  probes: new Map(),
  askId: 0,
  asks: new Map(),
}

function notify(text) {
  state.notice = clean(text)
  emit()
  const shown = state.notice
  if (shown) {
    setTimeout(() => { if (state.notice === shown) { state.notice = ''; emit() } }, 4000)
  }
}

function pascalOf(name) {
  return String(name ?? '').split(/[^a-zA-Z0-9]+/).filter(Boolean).map((word) => word[0].toUpperCase() + word.slice(1)).join('')
}

function componentName(iconName, variant = '') {
  const base = pascalOf(iconName)
  return `${/^\d/.test(base) ? 'Icon' : ''}${base}${pascalOf(variant)}Icon`
}

function sourceOf(at) {
  return at ? `${at.file}:${at.line}:${at.col}` : ''
}

function pickedSource() {
  const pick = state.pick
  if (!pick || !pick.source) return null
  return { file: String(pick.source.file ?? ''), line: Number(pick.source.line ?? 1), col: Number(pick.source.col ?? 1) }
}

function hostAsk(ask) {
  const id = ++state.askId
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { state.asks.delete(id); reject(new Error('no reply from the engine')) }, 12000)
    state.asks.set(id, (result) => {
      clearTimeout(timer)
      if (!result) { reject(new Error('no reply from the engine')); return }
      if (result.ok) resolve(result.value)
      else reject(new Error(result.reason ?? 'refused'))
    })
    send({ kind: 'plugin', id, ask })
  })
}

function pluginProject() {
  return hostAsk({ call: 'project' })
}

function pluginPropose(label, ops) {
  return hostAsk({ call: 'propose', proposal: { label, ops } }).catch((error) => ({ ok: false, reason: String(error?.message ?? error) }))
}

async function pluginSource(at) {
  try { return await hostAsk({ call: 'source', at }) } catch { return null }
}

async function pluginFetch(url) {
  try {
    const reply = await hostAsk({ call: 'fetch', url })
    return { status: Number(reply?.status ?? 0), text: String(reply?.text ?? '') }
  } catch {
    return { status: 0, text: '' }
  }
}

function pickFile(accept) {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = accept.join(',')
    input.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0'
    let done = false
    const finish = (value) => {
      if (done) return
      done = true
      input.remove()
      resolve(value)
    }
    input.addEventListener('change', () => {
      const file = input.files?.[0]
      if (!file) { finish(null); return }
      readAsBase64(file).then((base64) => finish({ name: file.name, base64 }), () => finish(null))
    })
    input.addEventListener('cancel', () => finish(null))
    document.body.append(input)
    input.click()
  })
}

function pickImageFile() {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/png,image/jpeg,image/webp,image/avif,image/gif,image/svg+xml'
    input.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0'
    let done = false
    const finish = (value) => {
      if (done) return
      done = true
      input.remove()
      resolve(value)
    }
    input.addEventListener('change', () => {
      const file = input.files?.[0]
      if (!file) { finish(null); return }
      finish(file)
    })
    input.addEventListener('cancel', () => finish(null))
    document.body.append(input)
    input.click()
  })
}

function readAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

function imageRefusal(name, size) {
  const ext = String(name ?? '').slice(name.lastIndexOf('.') + 1).toLowerCase()
  const ok = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'svg']
  if (!ok.includes(ext)) return 'Choose an image: PNG, JPG, WebP, AVIF, GIF or SVG'
  if (size === 0) return 'This file is empty'
  return size > 5 * 1024 * 1024 ? 'This image is larger than 5 MB' : null
}

function externalTarget(raw) {
  const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]'])
  const SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i
  const LOOPBACK_START = /^(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i
  const typed = String(raw ?? '').trim()
  const withScheme = SCHEME.test(typed) ? typed : `${LOOPBACK_START.test(typed) ? 'http' : 'https'}://${typed}`
  let url = null
  try { if (URL.canParse(withScheme)) url = new URL(withScheme) } catch { url = null }
  if (!url) return { url: raw, reason: 'Not a web address' }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return { url: raw, reason: 'Only http and https pages can be added' }
  const host = url.hostname.replace(/[^a-z0-9.-]+/g, '-').replace(/^-+|-+$/g, '')
  const id = url.port ? `${host}-${url.port}` : host
  return { url: url.toString(), origin: url.origin, id, path: `${url.pathname}${url.search}${url.hash}` }
}

function labelOf(url) {
  return String(url ?? '').replace(/^https?:\/\//, '').replace(/\/$/, '')
}

function syncExternals() {
  send({ kind: 'externals', urls: [...new Set(state.web.added)] })
}

function syncCatalogEntries() {
  const builtins = [
    { id: 'feega.object-3d', items: [
      { id: 'shape:cube', title: 'Cube', category: '3D object' },
      { id: 'shape:sphere', title: 'Sphere', category: '3D object' },
      { id: 'shape:torus', title: 'Torus knot', category: '3D object' },
      { id: 'shape:text', title: '3D text', category: '3D object' },
      { id: 'shape:model', title: 'Model (.glb)…', category: '3D object' }
    ], popovers: [] },
    { id: 'feega.blobs', items: [{ id: 'add', title: 'Blob' }], popovers: [] },
    { id: 'feega.mesh-gradient', items: [{ id: 'start', title: 'Mesh gradient' }], popovers: [] },
    { id: 'feega.shadergradient', items: [{ id: 'insert', title: 'ShaderGradient' }], popovers: [] },
    { id: 'feega.gradient-presets', items: [{ id: 'presets', title: 'Gradient preset', popover: 'presets' }], popovers: [{ id: 'presets', title: 'Gradient presets' }] },
    { id: 'feega.lucide-icons', items: [{ id: 'icon', title: 'Lucide icon', popover: 'icons' }], popovers: [{ id: 'icons', title: 'Lucide icons' }] },
    { id: 'feega.phosphor-icons', items: [{ id: 'icon', title: 'Phosphor icon', popover: 'phosphor' }], popovers: [{ id: 'phosphor', title: 'Phosphor icons' }] },
    { id: 'feega.heroicons', items: [{ id: 'icon', title: 'Heroicon', popover: 'heroicons' }], popovers: [{ id: 'heroicons', title: 'Heroicons' }] },
    { id: 'feega.brand-logos', items: [{ id: 'icon', title: 'Brand logo', popover: 'logos' }], popovers: [{ id: 'logos', title: 'Brand logos' }] }
  ]
  const PLACEMENTS = {
    'feega.object-3d': { sec: 0 },
    'feega.blobs': { sec: 0 },
    'feega.mesh-gradient': { sec: 0 },
    'feega.shadergradient': { sec: 0 },
    'feega.gradient-presets': { sec: 0, label: 'Gradient presets' },
    'feega.lucide-icons': { sec: 1, label: 'Lucide icons' },
    'feega.phosphor-icons': { sec: 1, label: 'Phosphor icons' },
    'feega.heroicons': { sec: 1, label: 'Heroicons' },
    'feega.brand-logos': { sec: 1, label: 'Brand logos' }
  }
  const RANK = Object.keys(PLACEMENTS)
  const disabled = new Set(state.catalog.disabled ?? [])
  const out = []
  for (const one of builtins) {
    if (disabled.has(one.id)) continue
    const place = PLACEMENTS[one.id]
    for (const item of one.items) {
      const pop = item.popover ? one.popovers.find((p) => p.id === item.popover) : null
      out.push({
        sec: place.sec,
        plugin: one.id,
        item: item.id,
        label: place.label ?? item.title,
        category: item.category ?? '',
        popover: item.popover ?? '',
        title: pop?.title ?? item.popover ?? ''
      })
    }
  }
  for (const plugin of state.catalog.plugins ?? []) {
    if (!plugin?.enabled || PLACEMENTS[plugin.id]) continue
    const manifest = plugin.manifest ?? {}
    const items = manifest.contributions?.addMenu ?? []
    const pops = manifest.contributions?.popover ?? []
    for (const item of items) {
      const pop = item.popover ? pops.find((p) => p.id === item.popover) : null
      out.push({
        sec: 2,
        plugin: plugin.id,
        item: item.id,
        label: item.title ?? item.id,
        category: item.category ?? '',
        popover: item.popover ?? '',
        title: pop?.title ?? item.popover ?? ''
      })
    }
  }
  const rankOf = (plugin) => (RANK.includes(plugin) ? RANK.indexOf(plugin) : RANK.length)
  out.sort((a, b) => rankOf(a.plugin) - rankOf(b.plugin))
  state.entries = out
}

function serverRows() {
  const s = state.server
  const info = s.info
  const rows = [`srv\t${enc(s.state)}\t${enc(s.reason)}\t${enc(s.reach ?? 'any')}`]
  if (info) {
    const uptime = info.startedAt ? `${Math.max(0, Math.round((Date.now() - Number(info.startedAt)) / 60000))} min` : ''
    rows.push([
      'info', enc(info.url), enc(info.framework), enc(info.command), info.pid === null || info.pid === undefined ? '~' : enc(info.pid),
      enc(info.port), flag(info.attached), String(Number(info.keptMinutes) || 0), enc(info.lastError ?? ''), enc(uptime)
    ].join('\t'))
  } else {
    rows.push('noinfo')
  }
  sayServer(rows)
}

function emit() {
  const rows = []
  rows.push('entryclear')
  rows.push(`pickcount\t${state.pickCount}`)
  rows.push(`notice\t${enc(state.notice)}`)
  for (const e of state.entries) {
    rows.push(['entry', e.sec, enc(e.plugin), enc(e.item), enc(e.label), enc(e.category), enc(e.popover), enc(e.title)].join('\t'))
  }
  rows.push('waddedclear')
  for (const url of state.web.added) rows.push(`wadded\t${enc(url)}`)
  rows.push('wofferclear')
  for (const o of state.offers) rows.push(`woffer\t${enc(o.name)}\t${enc(o.url)}`)
  rows.push(`wtyped\t${enc(state.web.typed)}`)
  rows.push(`wrefusal\t${enc(state.web.refusal)}`)
  rows.push(`apps\t${flag(state.apps.open)}\t${enc(state.apps.current ?? '')}`)
  for (const a of state.apps.list) rows.push(['app', enc(a.name), enc(a.path), enc(a.framework)].join('\t'))
  rows.push('mediaclear')
  if (state.media) {
    const m = state.media
    rows.push(['media', '1', enc(m.at), enc(m.tag), enc(m.src), enc(m.alt)].join('\t'))
    rows.push(`mlink\t${enc(m.link)}`)
    rows.push(`maltdraft\t${enc(m.draftAlt)}`)
    rows.push(`mnote\t${enc(m.note)}`)
    for (const c of m.choices) rows.push(`mchoice\t${enc(c)}`)
  } else {
    rows.push('media\t0\t~\t~\t~\t~')
  }
  rows.push(`plugin\t${state.plugin && state.plugin.open ? '1' : '0'}\t${enc(state.plugin?.plugin ?? '')}\t${enc(state.plugin?.title ?? '')}`)
  rows.push('pnodeclear')
  for (const n of state.plugin?.nodes ?? []) {
    rows.push(['pnode', enc(n.id), enc(n.kind), enc(n.label), enc(n.value ?? ''), String(Number(n.min) || 0), String(Number(n.max) || 0), String(Number(n.step) || 1), flag(n.on), flag(n.expanded)].join('\t'))
    for (const o of n.opts ?? []) rows.push(['popt', enc(n.id), enc(o.value), enc(o.label)].join('\t'))
    for (const it of n.items ?? []) rows.push(['pitem', enc(n.id), enc(it.id), enc(it.label), enc(it.swatch ?? '')].join('\t'))
  }
  say(rows)
}

function onProbeReply(message) {
  const done = state.probes.get(message.id)
  if (done) {
    state.probes.delete(message.id)
    done(message.probe ?? null)
  }
}

function onPluginReply(message) {
  const done = state.asks.get(message.id)
  if (done) {
    state.asks.delete(message.id)
    done(message.result)
  }
}

function openPlugin(plugin, popover, title) {
  state.plugin = { open: false, plugin, popover, title, nodes: [] }
}

function showPluginNodes(nodes) {
  if (!state.plugin) return
  for (const n of nodes) {
    if (state.opened.has(`${state.plugin.plugin}|${n.id}`)) n.expanded = state.opened.get(`${state.plugin.plugin}|${n.id}`)
  }
  state.plugin.nodes = nodes
  state.plugin.open = nodes.length > 0
  emit()
}

function closePlugin() {
  state.plugin = null
  emit()
}

function notifyPluginError(error) {
  notify(String(error?.message ?? error ?? 'the plugin failed'))
}

function frameworkOf(file) {
  const ext = String(file ?? '').slice(String(file ?? '').lastIndexOf('.') + 1)
  if (ext === 'svelte') return 'svelte'
  if (ext === 'vue') return 'vue'
  if (ext === 'astro') return 'astro'
  if (ext === 'tsx' || ext === 'jsx') return 'react'
  return null
}

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg'
const ICON_DIR = 'src/feega/icons'
const INDENT = '  '

function quoted(value) {
  return typeof value === 'number' ? String(value) : `'${value}'`
}

function camel(attribute) {
  return attribute.replace(/-(\w)/g, (_, letter) => letter.toUpperCase())
}

function defaultsOf(props) {
  return props.map((prop) => `${prop.name} = ${quoted(prop.fallback)}`).join(', ')
}

function typeOf(prop) {
  return typeof prop.fallback === 'number' ? 'number' : 'string'
}

function attributesOfSvg(spec) {
  return [
    { name: 'xmlns', value: SVG_NAMESPACE, bound: false },
    { name: 'viewBox', value: spec.viewBox, bound: false },
    ...Object.entries(spec.fixed).map(([name, value]) => ({ name, value, bound: false })),
    ...Object.entries(spec.bound).map(([name, value]) => ({ name, value, bound: true }))
  ]
}

function braced(name) {
  return (attribute) => (attribute.bound ? `${name(attribute.name)}={${attribute.value}}` : `${name(attribute.name)}="${attribute.value}"`)
}

function vueAttribute(attribute) {
  return attribute.bound ? `:${attribute.name}="${attribute.value}"` : `${attribute.name}="${attribute.value}"`
}

function svgTag(spec, write, rest) {
  return `<svg ${[...attributesOfSvg(spec).map(write), rest].filter(Boolean).join(' ')}>${spec.body}</svg>`
}

function svgComponent(spec, framework, env) {
  if (framework === 'svelte') {
    const script = env.svelte5
      ? `let { ${defaultsOf(spec.props)}, ...rest } = $props();`
      : spec.props.map((prop) => `export let ${prop.name} = ${quoted(prop.fallback)};`).join(`\n${INDENT}`)
    const rest = env.svelte5 ? '{...rest}' : '{...$$restProps}'
    return { file: `${ICON_DIR}/${spec.name}.svelte`, source: `<script${env.typescript ? ' lang="ts"' : ''}>\n${INDENT}${script}\n</script>\n\n${svgTag(spec, braced((name) => name), rest)}\n` }
  }
  if (framework === 'react') {
    const own = spec.props.map((prop) => `${prop.name}?: ${typeOf(prop)}`).join('; ')
    const types = env.typescript ? `import type { SVGProps } from 'react';\n\ntype Own = { ${own} };\n\n` : ''
    const annotation = env.typescript ? ': Omit<SVGProps<SVGSVGElement>, keyof Own> & Own' : ''
    return { file: `${ICON_DIR}/${spec.name}.${env.typescript ? 'tsx' : 'jsx'}`, source: `${types}export default function ${spec.name}({ ${defaultsOf(spec.props)}, ...rest }${annotation}) {\n${INDENT}return ${svgTag(spec, braced(camel), '{...rest}')};\n}\n` }
  }
  if (framework === 'vue') {
    const props = spec.props.map((prop) => `${INDENT}${prop.name}: { type: ${typeOf(prop) === 'number' ? 'Number' : 'String'}, default: ${quoted(prop.fallback)} }`).join(',\n')
    return { file: `${ICON_DIR}/${spec.name}.vue`, source: `<script setup>\ndefineProps({\n${props}\n});\n</script>\n\n<template>\n${INDENT}${svgTag(spec, vueAttribute, '')}\n</template>\n` }
  }
  return { file: `${ICON_DIR}/${spec.name}.astro`, source: `---\nconst { ${defaultsOf(spec.props)}, ...rest } = Astro.props;\n---\n\n${svgTag(spec, braced((name) => name), '{...rest}')}\n` }
}

function attributesOf(framework, props, values) {
  const changed = props.filter((prop) => values[prop.name] !== undefined && values[prop.name] !== prop.fallback)
  return changed.map((prop) => {
    const value = values[prop.name]
    if (typeof value === 'string') return `${prop.name}="${value}"`
    return framework === 'vue' ? `:${prop.name}="${value}"` : `${prop.name}={${value}}`
  }).join(' ')
}

function envOf(info) {
  const major = Number(String(info?.packages?.svelte ?? '').match(/\d+/)?.[0] ?? 5)
  return { typescript: Boolean(info?.typescript), svelte5: major >= 5 }
}

function libraryIn(libraries, framework, packages) {
  for (const [name, library] of Object.entries(libraries)) {
    if (library.framework === framework && name in (packages ?? {})) return library
  }
  return null
}

function innerOf(svg) {
  return String(svg ?? '').replace(/<!--[\s\S]*?-->/g, '').replace(/^\s*<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/\s*\n\s*/g, '').trim()
}

const SVG_START = /^\s*(<!--[\s\S]*?-->\s*)*<svg[\s>]/
const OFFLINE_NOTE = 'Icons need internet the first time.'

function makeFetcher(source) {
  const cache = new Map()
  const pending = new Map()
  async function download(path) {
    const urls = [
      `https://cdn.jsdelivr.net/npm/${source.name}@${source.version}/${path}`,
      `https://unpkg.com/${source.name}@${source.version}/${path}`
    ]
    for (const url of urls) {
      const reply = await pluginFetch(url)
      const text = reply.status === 200 && SVG_START.test(reply.text) ? reply.text : null
      if (text !== null) {
        cache.set(path, text)
        return text
      }
    }
    return null
  }
  function get(path) {
    const known = cache.get(path)
    if (known !== undefined) return Promise.resolve(known)
    const running = pending.get(path) ?? download(path).finally(() => pending.delete(path))
    pending.set(path, running)
    return running
  }
  return { get, cached: (path) => cache.get(path) }
}

const unpackCache = new Map()
function unpackSet(key) {
  if (!unpackCache.has(key)) {
    const raw = ICON_SETS[key]
    unpackCache.set(key, (async () => {
      const bytes = Uint8Array.from(atob(raw.packed), (char) => char.charCodeAt(0))
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
      return JSON.parse(await new Response(stream).text())
    })())
  }
  return unpackCache.get(key)
}

const LUCIDE_POPULAR = ['house', 'search', 'settings', 'user', 'users', 'mail', 'phone', 'heart', 'star', 'check', 'x', 'plus', 'minus', 'menu', 'arrow-right', 'arrow-left', 'arrow-up', 'arrow-down', 'chevron-right', 'chevron-down', 'external-link', 'download', 'upload', 'share-2', 'link', 'copy', 'trash', 'pencil', 'bell', 'calendar', 'clock', 'map-pin', 'globe', 'lock', 'eye', 'camera', 'image', 'play', 'shopping-cart', 'credit-card', 'zap', 'sparkles', 'sun', 'moon', 'message-circle', 'info', 'bookmark', 'circle-check']
const PHOSPHOR_POPULAR = ['house', 'magnifying-glass', 'gear', 'user', 'users', 'envelope', 'phone', 'heart', 'star', 'check', 'x', 'plus', 'minus', 'list', 'arrow-right', 'arrow-left', 'arrow-up', 'arrow-down', 'caret-right', 'caret-down', 'arrow-square-out', 'download-simple', 'upload-simple', 'share-network', 'link', 'copy', 'trash', 'pencil-simple', 'bell', 'calendar', 'clock', 'map-pin', 'globe', 'lock', 'eye', 'camera', 'image', 'play', 'shopping-cart', 'credit-card', 'lightning', 'sparkle', 'sun', 'moon', 'chat-circle', 'info', 'warning', 'check-circle']
const HERO_POPULAR = ['home', 'magnifying-glass', 'cog-6-tooth', 'user', 'users', 'envelope', 'phone', 'heart', 'star', 'check', 'x-mark', 'plus', 'minus', 'bars-3', 'arrow-right', 'arrow-left', 'arrow-up', 'arrow-down', 'chevron-right', 'chevron-down', 'arrow-top-right-on-square', 'arrow-down-tray', 'arrow-up-tray', 'share', 'link', 'document-duplicate', 'trash', 'pencil', 'bell', 'calendar', 'clock', 'map-pin', 'globe-alt', 'lock-closed', 'eye', 'camera', 'photo', 'play', 'shopping-cart', 'credit-card', 'bolt', 'sparkles', 'sun', 'moon', 'chat-bubble-left', 'information-circle', 'exclamation-triangle', 'check-circle']
const LOGO_POPULAR = ['github', 'x', 'facebook', 'instagram', 'youtube', 'tiktok', 'discord', 'google', 'apple', 'stripe', 'paypal', 'shopify', 'figma', 'notion', 'vercel', 'netlify', 'react', 'svelte', 'vuedotjs', 'nextdotjs', 'astro', 'tailwindcss', 'typescript', 'javascript', 'nodedotjs', 'docker', 'npm', 'supabase', 'spotify', 'whatsapp', 'telegram', 'reddit', 'pinterest', 'twitch', 'dropbox', 'airbnb', 'uber', 'netflix', 'bluesky', 'mastodon', 'vite', 'git', 'anthropic', 'cloudflare', 'gitlab', 'linear', 'framer', 'python', 'postgresql', 'firebase', 'zoom', 'steam']
const WEIGHTS = ['thin', 'light', 'regular', 'bold', 'fill', 'duotone']
const HERO_STYLES = ['outline', 'solid', 'mini', 'micro']
const HERO_LOOKS = { outline: { grid: 24, directory: '24/outline', stroked: true }, solid: { grid: 24, directory: '24/solid', stroked: false }, mini: { grid: 20, directory: '20/solid', stroked: false }, micro: { grid: 16, directory: '16/solid', stroked: false } }
const HERO_LABELS = { outline: 'Outline 24', solid: 'Solid 24', mini: 'Mini 20', micro: 'Micro 16' }

function spacesOf(text) {
  return String(text ?? '').toLowerCase().replace(/[-_\s]+/g, ' ').trim()
}

function rankOf(spacedName, words, query, tokens) {
  if (spacedName === query) return 0
  if (spacedName.startsWith(query)) return 1
  if (tokens.every((token) => spacedName.includes(token))) return 2
  return tokens.every((token) => spacedName.includes(token) || words.includes(token)) ? 3 : null
}

function searchIcons(items, text, limit) {
  const query = spacesOf(text)
  const tokens = query.split(' ')
  const ranked = []
  items.forEach((item, order) => {
    const rank = rankOf(spacesOf(item.name), spacesOf((item.words ?? []).join(' ')), query, tokens)
    if (rank !== null) ranked.push({ item, rank, order })
  })
  return ranked.sort((a, b) => a.rank - b.rank || a.order - b.order).slice(0, limit).map((entry) => entry.item)
}

function iconPicker(config) {
  const stateIcon = { values: { ...config.initial }, query: '', opened: null }
  const icons = config.load()
  const fetcher = makeFetcher(config.source)
  const pending = new Set()
  const failed = new Set()
  const QUERY = 'query'
  const CHOSEN = 'icon'
  const RETRY = 'retry'
  const PAGE_SIZE = 60
  const PARALLEL_FETCHES = 6
  const REDRAW_EVERY = 12
  const NOT_A_COMPONENT = 'Add an icon to a Svelte, React, Vue or Astro file.'

  const fileOfIcon = (icon) => config.file(icon, stateIcon.values)
  const missing = (icon) => fetcher.cached(fileOfIcon(icon)) === undefined

  async function matches() {
    const all = (await icons).filter((icon) => config.available?.(icon, stateIcon.values) ?? true)
    const query = stateIcon.query
    if (query.trim()) return searchIcons(all, query, all.length)
    return config.popular.flatMap((name) => all.filter((icon) => icon.name === name))
  }

  async function build() {
    const found = await matches()
    const shown = found.slice(0, PAGE_SIZE)
    const offline = shown.some((icon) => missing(icon) && failed.has(fileOfIcon(icon)))
    const note = offline ? OFFLINE_NOTE : !found.length ? `No icon matches "${stateIcon.query.trim()}".` : found.length > PAGE_SIZE ? `Showing ${PAGE_SIZE} of ${found.length}. Type to narrow.` : null
    const nodes = [
      { id: QUERY, kind: 'search', label: 'Search icons', value: stateIcon.query },
      { id: CHOSEN, kind: 'grid', label: 'Icons', value: '', items: shown.map((icon) => ({ id: icon.name, label: icon.name, swatch: '' })) }
    ]
    if (note) nodes.push({ id: 'iconnote', kind: 'note', label: note })
    if (offline) nodes.push({ id: RETRY, kind: 'retry', label: 'Retry' })
    nodes.push(...config.options(stateIcon.values))
    return { tree: nodes, shown }
  }

  async function loadWanted(wanted) {
    const queue = [...wanted]
    let done = 0
    const worker = async () => {
      for (let icon = queue.shift(); icon; icon = queue.shift()) {
        const path = fileOfIcon(icon)
        await fetcher.get(path)
        pending.delete(path)
        if (fetcher.cached(path) === undefined) failed.add(path)
        if (++done % REDRAW_EVERY === 0) await show(false)
      }
    }
    await Promise.all(Array.from({ length: PARALLEL_FETCHES }, worker))
    await show(false)
  }

  async function show(fetching = true) {
    if (!stateIcon.opened) {
      showPluginNodes([])
      return
    }
    const { tree, shown } = await build()
    showPluginNodes(tree)
    const wanted = shown.filter((icon) => {
      const path = fileOfIcon(icon)
      return fetching && missing(icon) && !pending.has(path) && !failed.has(path)
    })
    wanted.forEach((icon) => pending.add(fileOfIcon(icon)))
    if (wanted.length) void loadWanted(wanted)
  }

  async function insert(name) {
    const at = stateIcon.opened
    stateIcon.opened = null
    await show()
    const framework = at ? frameworkOf(at.target.file) : null
    if (!at) return
    if (!framework) { notify(NOT_A_COMPONENT); return }
    const icon = (await icons).find((one) => one.name === name)
    if (!icon) return
    const svg = await fetcher.get(fileOfIcon(icon))
    if (svg === null) { notify(OFFLINE_NOTE); return }
    try {
      const info = await pluginProject()
      const component = config.component(icon, stateIcon.values, info, framework, svg)
      await pluginPropose(config.label, [{ kind: 'insert', at: sourceOf(at.target), place: at.place ?? 'auto', component }])
    } catch (error) {
      notifyPluginError(error)
    }
  }

  const retry = () => { failed.clear(); return show() }
  const change = (apply) => { apply(); failed.clear(); return show() }

  const actions = {
    [QUERY]: (value) => change(() => (stateIcon.query = String(value))),
    [CHOSEN]: (value) => insert(String(value)),
    [RETRY]: retry
  }

  return {
    open(popover, title) {
      openPlugin(config.plugin, popover, title)
    },
    menu(item, target) {
      if (target) {
        stateIcon.opened = { target, place: null }
        void show()
      }
    },
    act(id, value) {
      const run = actions[id]
      if (run) { void run(value); return }
      const initial = config.initial[id]
      let next = value
      if (typeof initial === 'number') next = Number(value)
      else if (typeof initial === 'boolean') next = value === 'true' || value === true
      else next = String(value)
      void change(() => (stateIcon.values = { ...stateIcon.values, [id]: next }))
    }
  }
}

function lucideLib(framework, packages) {
  const libs = {
    'lucide-react': { framework: 'react', wrap: (iconName, componentName, env) => ({ file: `${ICON_DIR}/${componentName}.${env.typescript ? 'tsx' : 'jsx'}`, source: `export { ${pascalOf(iconName)} as default } from 'lucide-react';\n` }) },
    'lucide-svelte': { framework: 'svelte', wrap: (iconName, componentName, env) => ({ file: `${ICON_DIR}/${componentName}.svelte`, source: env.svelte5 ? `<script>\n  import Icon from 'lucide-svelte/icons/${iconName}';\n\n  let props = $props();\n</script>\n\n<Icon {...props} />\n` : `<script>\n  import Icon from 'lucide-svelte/icons/${iconName}';\n</script>\n\n<Icon {...$$props} />\n` }) },
    '@lucide/svelte': { framework: 'svelte', wrap: (iconName, componentName, env) => ({ file: `${ICON_DIR}/${componentName}.svelte`, source: env.svelte5 ? `<script>\n  import Icon from '@lucide/svelte/icons/${iconName}';\n\n  let props = $props();\n</script>\n\n<Icon {...props} />\n` : `<script>\n  import Icon from '@lucide/svelte/icons/${iconName}';\n</script>\n\n<Icon {...$$props} />\n` }) },
    'lucide-vue-next': { framework: 'vue', wrap: (iconName, componentName) => ({ file: `${ICON_DIR}/${componentName}.vue`, source: `<script setup>\nimport { ${pascalOf(iconName)} } from 'lucide-vue-next';\n</script>\n\n<template>\n  <${pascalOf(iconName)} />\n</template>\n` }) }
  }
  return libraryIn(libs, framework, packages)
}

function phosphorLib(framework, packages) {
  const libs = {
    '@phosphor-icons/react': { framework: 'react', wrap: (iconName, componentName, env) => ({ file: `${ICON_DIR}/${componentName}.${env.typescript ? 'tsx' : 'jsx'}`, source: `'use client';\n\nexport { ${pascalOf(iconName)} as default } from '@phosphor-icons/react';\n` }) },
    '@phosphor-icons/vue': { framework: 'vue', wrap: (iconName, componentName) => ({ file: `${ICON_DIR}/${componentName}.vue`, source: `<script setup>\nimport { Ph${pascalOf(iconName)} } from '@phosphor-icons/vue';\n</script>\n\n<template>\n  <Ph${pascalOf(iconName)} />\n</template>\n` }) }
  }
  return libraryIn(libs, framework, packages)
}

function heroLib(framework, packages, style) {
  const libs = {
    '@heroicons/react': { framework: 'react', wrap: (iconName, componentName, env) => ({ file: `${ICON_DIR}/${componentName}.${env.typescript ? 'tsx' : 'jsx'}`, source: `export { ${pascalOf(iconName)}Icon as default } from '@heroicons/react/${HERO_LOOKS[style].directory}';\n` }) },
    '@heroicons/vue': { framework: 'vue', wrap: (iconName, componentName) => ({ file: `${ICON_DIR}/${componentName}.vue`, source: `<script setup>\nimport { ${pascalOf(iconName)}Icon } from '@heroicons/vue/${HERO_LOOKS[style].directory}';\n</script>\n\n<template>\n  <${pascalOf(iconName)}Icon />\n</template>\n` }) }
  }
  return libraryIn(libs, framework, packages)
}

function makeIconPlugins() {
  const numbers = (values) => values
  const lucide = iconPicker({
    plugin: 'feega.lucide-icons',
    label: 'Lucide icon',
    source: { name: 'lucide-static', version: ICON_SETS.lucide.version },
    popular: LUCIDE_POPULAR,
    load: () => unpackSet('lucide').then((packed) => Object.entries(packed).map(([name, words]) => ({ name, words }))),
    file: (icon) => `icons/${icon.name}.svg`,
    initial: { size: 24, stroke: 2, inherit: true, colour: '#000000' },
    options: (values) => [
      { id: 'size', kind: 'slider', label: 'Size', value: String(values.size), min: 8, max: 128, step: 1 },
      { id: 'stroke', kind: 'slider', label: 'Stroke', value: String(values.stroke), min: 0.5, max: 3, step: 0.25 },
      { id: 'inherit', kind: 'toggle', label: 'Text colour', value: values.inherit, on: Boolean(values.inherit) },
      ...(values.inherit ? [] : [{ id: 'colour', kind: 'colour', label: 'Colour', value: String(values.colour) }])
    ],
    component: (icon, values, info, framework, svg) => {
      const env = envOf(info)
      const name = componentName(icon.name)
      const props = [{ name: 'size', fallback: 24 }, { name: 'strokeWidth', fallback: 2 }, { name: 'color', fallback: 'currentColor' }]
      const library = lucideLib(framework, info.packages)
      const file = library ? library.wrap(icon.name, name, env) : svgComponent({
        name,
        viewBox: '0 0 24 24',
        body: innerOf(svg),
        fixed: { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
        bound: { width: 'size', height: 'size', stroke: 'color', 'stroke-width': 'strokeWidth' },
        props
      }, framework, env)
      const attributes = attributesOf(framework, props, { size: Number(values.size), strokeWidth: Number(values.stroke), color: values.inherit ? 'currentColor' : String(values.colour) })
      return { name, file: file.file, source: file.source, attributes }
    }
  })
  const phosphor = iconPicker({
    plugin: 'feega.phosphor-icons',
    label: 'Phosphor icon',
    source: { name: '@phosphor-icons/core', version: ICON_SETS.phosphor.version },
    popular: PHOSPHOR_POPULAR,
    load: () => unpackSet('phosphor').then((packed) => Object.entries(packed).map(([name, words]) => ({ name, words }))),
    file: (icon, values) => `assets/${values.weight}/${values.weight === 'regular' ? icon.name : `${icon.name}-${values.weight}`}.svg`,
    initial: { weight: 'regular', size: 24, inherit: true, colour: '#000000' },
    options: (values) => [
      { id: 'weight', kind: 'select', label: 'Weight', value: String(values.weight), opts: WEIGHTS.map((weight) => ({ value: weight, label: weight[0].toUpperCase() + weight.slice(1) })) },
      { id: 'size', kind: 'slider', label: 'Size', value: String(values.size), min: 8, max: 128, step: 1 },
      { id: 'inherit', kind: 'toggle', label: 'Text colour', value: values.inherit, on: Boolean(values.inherit) },
      ...(values.inherit ? [] : [{ id: 'colour', kind: 'colour', label: 'Colour', value: String(values.colour) }])
    ],
    component: (icon, values, info, framework, svg) => {
      const env = envOf(info)
      const weight = String(values.weight)
      const variant = weight === 'regular' ? '' : weight
      const color = values.inherit ? 'currentColor' : String(values.colour)
      const size = Number(values.size)
      const library = phosphorLib(framework, info.packages)
      const libraryProps = [{ name: 'size', fallback: '1em' }, { name: 'weight', fallback: 'regular' }, { name: 'color', fallback: 'currentColor' }]
      if (library) {
        const name = componentName(icon.name)
        const file = library.wrap(icon.name, name, env)
        return { name, file: file.file, source: file.source, attributes: attributesOf(framework, libraryProps, { size, weight, color }) }
      }
      const props = [{ name: 'size', fallback: 24 }, { name: 'color', fallback: 'currentColor' }]
      const file = svgComponent({
        name: componentName(icon.name, variant), viewBox: '0 0 256 256', body: innerOf(svg), fixed: {},
        bound: { width: 'size', height: 'size', fill: 'color' }, props
      }, framework, env)
      return { name: componentName(icon.name, variant), file: file.file, source: file.source, attributes: attributesOf(framework, props, { size, color }) }
    }
  })
  const heroes = iconPicker({
    plugin: 'feega.heroicons',
    label: 'Heroicon',
    source: { name: 'heroicons', version: ICON_SETS.heroicons.version },
    popular: HERO_POPULAR,
    load: () => unpackSet('heroicons').then((packed) => Object.entries(packed).map(([name, has]) => ({ name, styles: HERO_STYLES.filter((_, index) => has[index] === '1'), words: [] }))),
    file: (icon, values) => `${HERO_LOOKS[values.style].directory}/${icon.name}.svg`,
    available: (icon, values) => icon.styles.includes(values.style),
    initial: { style: 'outline', size: 24, inherit: true, colour: '#000000' },
    options: (values) => [
      { id: 'style', kind: 'select', label: 'Style', value: String(values.style), opts: HERO_STYLES.map((style) => ({ value: style, label: HERO_LABELS[style] })) },
      { id: 'size', kind: 'slider', label: 'Size', value: String(values.size), min: 8, max: 128, step: 1 },
      { id: 'inherit', kind: 'toggle', label: 'Text colour', value: values.inherit, on: Boolean(values.inherit) },
      ...(values.inherit ? [] : [{ id: 'colour', kind: 'colour', label: 'Colour', value: String(values.colour) }])
    ],
    component: (icon, values, info, framework, svg) => {
      const env = envOf(info)
      const style = String(values.style)
      const variant = style === 'outline' ? '' : style
      const name = componentName(icon.name, variant)
      const color = values.inherit ? 'currentColor' : String(values.colour)
      const size = Number(values.size)
      const library = heroLib(framework, info.packages, style)
      const libraryProps = [{ name: 'width', fallback: '' }, { name: 'height', fallback: '' }, { name: 'color', fallback: 'currentColor' }]
      if (library) {
        const file = library.wrap(icon.name, name, env)
        return { name, file: file.file, source: file.source, attributes: attributesOf(framework, libraryProps, { width: size, height: size, color }) }
      }
      const look = HERO_LOOKS[style]
      const props = [{ name: 'size', fallback: 24 }, { name: 'color', fallback: 'currentColor' }]
      const file = svgComponent({
        name, viewBox: `0 0 ${look.grid} ${look.grid}`, body: innerOf(svg),
        fixed: look.stroked ? { fill: 'none', 'stroke-width': '1.5', 'aria-hidden': 'true' } : { 'aria-hidden': 'true' },
        bound: look.stroked ? { width: 'size', height: 'size', stroke: 'color' } : { width: 'size', height: 'size', fill: 'color' },
        props
      }, framework, env)
      return { name, file: file.file, source: file.source, attributes: attributesOf(framework, props, { size, color }) }
    }
  })
  const logos = iconPicker({
    plugin: 'feega.brand-logos',
    label: 'Brand logo',
    source: { name: 'simple-icons', version: ICON_SETS.logos.version },
    popular: LOGO_POPULAR,
    load: () => unpackSet('logos').then((packed) => Object.entries(packed).map(([name, [title, hex]]) => ({ name, title, hex, words: [String(title).toLowerCase()] }))),
    file: (logo) => `icons/${logo.name}.svg`,
    initial: { size: 24, brand: 'brand' },
    options: (values) => [
      { id: 'size', kind: 'slider', label: 'Size', value: String(values.size), min: 8, max: 128, step: 1 },
      { id: 'brand', kind: 'select', label: 'Colour', value: String(values.brand), opts: [{ value: 'brand', label: 'Brand colour' }, { value: 'current', label: 'Text colour' }] },
      { id: 'note', kind: 'note', label: 'Logos are trademarks of their owners. Brand guidelines apply to how you use them.' }
    ],
    component: (logo, values, info, framework, svg) => {
      const props = [{ name: 'size', fallback: 24 }, { name: 'color', fallback: 'currentColor' }]
      const name = componentName(logo.name)
      const file = svgComponent({
        name, viewBox: '0 0 24 24', body: innerOf(svg), fixed: { role: 'img' },
        bound: { width: 'size', height: 'size', fill: 'color' }, props
      }, framework, envOf(info))
      const color = values.brand === 'brand' ? `#${logo.hex}` : 'currentColor'
      return { name, file: file.file, source: file.source, attributes: attributesOf(framework, props, { size: Number(values.size), color }) }
    }
  })
  return {
    'feega.lucide-icons': { popover: 'icons', title: 'Lucide icons', handler: lucide },
    'feega.phosphor-icons': { popover: 'phosphor', title: 'Phosphor icons', handler: phosphor },
    'feega.heroicons': { popover: 'heroicons', title: 'Heroicons', handler: heroes },
    'feega.brand-logos': { popover: 'logos', title: 'Brand logos', handler: logos }
  }
}

const PRESETS = [
  { id: 'dawn', name: 'Dawn', css: 'linear-gradient(135deg, #fde7d9 0%, #f8c9d4 100%)' },
  { id: 'mist', name: 'Mist', css: 'linear-gradient(160deg, #eef2f7 0%, #d5dfeb 100%)' },
  { id: 'sage', name: 'Sage', css: 'linear-gradient(135deg, #e6efe3 0%, #bfd6c4 100%)' },
  { id: 'sand', name: 'Sand', css: 'linear-gradient(135deg, #f6efe4 0%, #e8d5b9 100%)' },
  { id: 'lavender', name: 'Lavender', css: 'linear-gradient(135deg, #ece8fb 0%, #cfc6f2 100%)' },
  { id: 'sky', name: 'Sky', css: 'linear-gradient(180deg, #e3f1fb 0%, #b9dbf3 100%)' },
  { id: 'peach', name: 'Peach', css: 'linear-gradient(135deg, #ffe9d6 0%, #ffc9a8 100%)' },
  { id: 'ink', name: 'Ink', css: 'linear-gradient(160deg, #1c1f2a 0%, #0b0c10 100%)' },
  { id: 'midnight', name: 'Midnight', css: 'linear-gradient(135deg, #1b2440 0%, #0d1224 100%)' },
  { id: 'forest', name: 'Forest', css: 'linear-gradient(135deg, #1f3a32 0%, #0f1f1b 100%)' },
  { id: 'ocean', name: 'Ocean', css: 'linear-gradient(135deg, #2b6cb0 0%, #1a365d 100%)' },
  { id: 'aurora', name: 'Aurora', css: 'linear-gradient(135deg, #3b82f6 0%, #8b5cf6 100%)' },
  { id: 'sunset', name: 'Sunset', css: 'linear-gradient(135deg, #f97316 0%, #ec4899 100%)' },
  { id: 'ember', name: 'Ember', css: 'linear-gradient(135deg, #ff7a3d 0%, #d6336c 100%)' },
  { id: 'mint', name: 'Mint', css: 'linear-gradient(135deg, #34d399 0%, #38bdf8 100%)' },
  { id: 'dusk', name: 'Dusk', css: 'linear-gradient(180deg, #4c3a73 0%, #c06c84 100%)' },
  { id: 'halo', name: 'Halo', css: 'radial-gradient(circle at 50% 0%, #e0e7ff 0%, #ffffff 70%)' },
  { id: 'glow', name: 'Glow', css: 'radial-gradient(circle at 50% 100%, #fde2e4 0%, #ffffff 70%)' },
  { id: 'spotlight', name: 'Spotlight', css: 'radial-gradient(circle at 50% 30%, #3a3f55 0%, #0b0c10 70%)' },
  { id: 'nebula', name: 'Nebula', css: 'radial-gradient(circle at 30% 20%, #6d5dfc 0%, #1a1446 70%)' },
  { id: 'ember-glow', name: 'Ember glow', css: 'radial-gradient(circle at 70% 80%, #ff8a5b 0%, #2a0f0a 75%)' },
  { id: 'lagoon', name: 'Lagoon', css: 'radial-gradient(circle at 20% 80%, #5ee7df 0%, #1d3b5a 80%)' },
  { id: 'blush', name: 'Blush', css: 'radial-gradient(circle at 80% 20%, #ffd1dc 0%, #fff5f7 70%)' },
  { id: 'pearl', name: 'Pearl', css: 'radial-gradient(circle at 50% 50%, #ffffff 0%, #e8ebf0 100%)' },
  { id: 'moss', name: 'Moss', css: 'radial-gradient(circle at 30% 70%, #9bc5a0 0%, #1e3a2c 90%)' },
  { id: 'citrus', name: 'Citrus', css: 'radial-gradient(circle at 50% 50%, #ffe082 0%, #ffb74d 100%)' },
  { id: 'deep-space', name: 'Deep space', css: 'radial-gradient(ellipse at 50% 120%, #243b6b 0%, #05070f 70%)' },
  { id: 'prism', name: 'Prism', css: 'conic-gradient(from 0deg at 50% 50%, #fbd3e9, #bb91f5, #8ec5fc, #bff3e4, #fbd3e9)' },
  { id: 'sheen', name: 'Sheen', css: 'conic-gradient(from 45deg at 50% 50%, #f5f5f7, #d9dce3, #f5f5f7, #cfd3dc, #f5f5f7)' },
  { id: 'dusk-spin', name: 'Dusk spin', css: 'conic-gradient(from 180deg at 50% 50%, #3b2f63, #c06c84, #f6b093, #3b2f63)' },
  { id: 'ocean-spin', name: 'Ocean spin', css: 'conic-gradient(from 90deg at 50% 50%, #0f2a4a, #2b6cb0, #7fd1ea, #0f2a4a)' },
  { id: 'metal', name: 'Metal', css: 'conic-gradient(from 0deg at 50% 50%, #2a2d34, #4a4f5a, #2a2d34, #5b6170, #2a2d34)' },
  { id: 'warm-wheel', name: 'Warm wheel', css: 'conic-gradient(from 0deg at 50% 50%, #ffd6a5, #ffadad, #ffc6ff, #ffd6a5)' },
  { id: 'cool-wheel', name: 'Cool wheel', css: 'conic-gradient(from 0deg at 50% 50%, #bde0fe, #a2d2ff, #cdb4db, #bde0fe)' },
  { id: 'corner-glow', name: 'Corner glow', css: 'conic-gradient(from 225deg at 0% 0%, #ffffff, #dbe4ff, #ffffff)' },
  { id: 'forest-wheel', name: 'Forest wheel', css: 'conic-gradient(from 0deg at 50% 50%, #1e3a2c, #3f7d5b, #a8d5ba, #1e3a2c)' }
]

function firstColour(css) {
  const found = String(css ?? '').match(/#[0-9a-fA-F]{3,6}/)
  return found ? found[0] : ''
}

function makeGradients() {
  const st = { kind: 'all', opened: null }
  const kindOf = (preset) => String(preset.css).split('-gradient')[0]
  async function show() {
    if (!st.opened) { showPluginNodes([]); return }
    const base = [
      {
        id: 'kind', kind: 'select', label: 'Kind', value: st.kind,
        opts: [{ value: 'all', label: 'All' }, { value: 'linear', label: 'Linear' }, { value: 'radial', label: 'Radial' }, { value: 'conic', label: 'Conic' }]
      },
      {
        id: 'preset', kind: 'grid', label: 'Gradients', value: '',
        items: PRESETS.filter((preset) => st.kind === 'all' || kindOf(preset) === st.kind).map((preset) => ({ id: preset.id, label: preset.name, swatch: firstColour(preset.css) }))
      }
    ]
    showPluginNodes(base)
  }
  const apply = (at, css) => pluginPropose('Gradient preset', [{ kind: 'style', at: sourceOf(at), css: { 'background-image': css } }])
  return {
    open(popover, title) { openPlugin('feega.gradient-presets', popover, title) },
    menu(item, target) { if (target) { st.opened = target; void show() } },
    async act(id, value) {
      if (id === 'kind') { st.kind = String(value); await show(); return }
      if (id === 'preset') {
        const preset = PRESETS.find((one) => one.id === value)
        const at = st.opened
        st.opened = null
        await show()
        if (preset && at) await apply(at, preset.css)
      }
    }
  }
}

const BLOB_DEFAULT = { seed: 20260, points: 6, irregularity: 40, gradient: 'linear', colors: ['#7c5cff', '#ff7ac8'], angle: 135, animation: 'none', speed: 5, blur: 0 }
const BLOB_BOX = 200
const BLOB_CENTRE = BLOB_BOX / 2
const BLOB_RADIUS = 85
const BLOB_MARKER = 'data-blob'
const BLOB_SEED_SPACE = 2 ** 32
const BLOB_MORPH_STRIDE = 0x9e3779b9
const BLOB_MORPH_SHAPES = [0, 1, 2, 0]

function blobGenerator(seed) {
  let st = seed >>> 0
  return () => {
    st = (st + 0x6d2b79f5) >>> 0
    let t = st
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / BLOB_SEED_SPACE
  }
}

function blobRing(blob, shape) {
  const next = blobGenerator(blob.seed + Math.imul(shape, BLOB_MORPH_STRIDE))
  const share = blob.irregularity / 100
  const out = []
  for (let i = 0; i < blob.points; i += 1) {
    const angle = (i / blob.points) * Math.PI * 2
    const radius = BLOB_RADIUS * (1 - share * (1 - 0.55) * next())
    out.push({ x: BLOB_CENTRE + radius * Math.cos(angle), y: BLOB_CENTRE + radius * Math.sin(angle) })
  }
  return out
}

function blobCurve(ring, i) {
  const at = (ix) => ring[(ix + ring.length) % ring.length]
  const [before, from, to, after] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
  const rounded = (n) => Math.round(n * 1e10) / 1e10
  const pair = (p) => `${rounded(p.x)} ${rounded(p.y)}`
  const first = { x: from.x + (to.x - before.x) / 6, y: from.y + (to.y - before.y) / 6 }
  const second = { x: to.x - (after.x - from.x) / 6, y: to.y - (after.y - from.y) / 6 }
  return `C ${pair(first)} ${pair(second)} ${pair(to)}`
}

function blobPath(blob, shape = 0) {
  const ring = blobRing(blob, shape)
  return `M ${Math.round(ring[0].x * 1e10) / 1e10} ${Math.round(ring[0].y * 1e10) / 1e10} ${ring.map((_, i) => blobCurve(ring, i)).join(' ')} Z`
}

function blobData(blob) {
  return {
    'data-blob': '1',
    'data-seed': String(blob.seed),
    'data-points': String(blob.points),
    'data-irregularity': String(blob.irregularity),
    'data-gradient': blob.gradient,
    'data-colors': blob.colors.join(','),
    'data-angle': String(blob.angle),
    'data-animation': blob.animation,
    'data-speed': String(blob.speed),
    'data-blur': String(blob.blur)
  }
}

function blobShuffled(blob) {
  return { ...blob, seed: Math.floor(Math.random() * BLOB_SEED_SPACE) }
}

function blobSyntax(file) {
  return frameworkOf(file) === 'react' ? 'jsx' : 'html'
}

function blobMarkup(blob, syntax) {
  const BOX = BLOB_BOX
  const INDENT = '  '
  const camel = (name) => name.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())
  const attr = (name, value) => `${syntax === 'jsx' ? camel(name) : name}="${value}"`
  const idOf = `blob-${blob.seed.toString(36)}`
  const seconds = (base) => `${base / blob.speed}s`
  const stops = blob.colors.map((color, i) => `<stop offset="${i === 0 ? '0' : i === blob.colors.length - 1 ? '1' : '.5'}" ${attr('stop-color', color)}/>`)
  const turn = `gradientTransform="rotate(${blob.angle} .5 .5)"`
  const gradient = blob.gradient === 'radial'
    ? [`<radialGradient id="${idOf}" cx=".5" cy=".5" r=".6" fx=".35" fy=".35" ${turn}>`, ...stops.map((stop) => INDENT + stop), '</radialGradient>']
    : [`<linearGradient id="${idOf}" ${turn}>`, ...stops.map((stop) => INDENT + stop), '</linearGradient>']
  const blur = blob.blur > 0 ? [`<filter id="${idOf}-blur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${blob.blur}"/></filter>`] : []
  const pathTag = (extra, shape) => {
    const parts = [...extra, attr('pointer-events', 'none'), ...(blob.blur > 0 ? [`filter="url(#${idOf}-blur)"`] : []), `fill="url(#${idOf})"`, `d="${blobPath(blob, shape)}"`]
    return `<path ${parts.join(' ')}`
  }
  let shape
  if (blob.animation === 'morph') {
    const times = ['0', '0.33', '0.66', '1'].join(';')
    const splines = BLOB_MORPH_SHAPES.slice(1).map(() => '0.45 0 0.55 1').join(';')
    const values = BLOB_MORPH_SHAPES.map((s) => blobPath(blob, s)).join(';')
    const animate = `<animate attributeName="d" dur="${seconds(40)}" repeatCount="indefinite" calcMode="spline" keyTimes="${times}" keySplines="${splines}" values="${values}"/>`
    shape = [`${pathTag(['data-role="live"'], 0)}>`, INDENT + animate, '</path>', `${pathTag(['data-role="still"', 'display="none"'], 0)}/>`]
  } else {
    const still = `${pathTag([], 0)}/>`
    if (blob.animation === 'drift') {
      const origin = `${BOX / 2}px ${BOX / 2}px`
      const animation = `feega-blob-drift ${seconds(30)} ease-in-out infinite alternate`
      const style = syntax === 'jsx'
        ? `style={{ transformOrigin: '${origin}', animation: '${animation}' }}`
        : `style="transform-origin: ${origin}; animation: ${animation}"`
      shape = [`<g data-role="drift" ${style}>`, INDENT + still, '</g>']
    } else {
      shape = [still]
    }
  }
  const inner = ['<defs>', ...[...gradient, ...blur].map((line) => INDENT + line), '</defs>', ...shape].join('\n')
  const data = Object.entries(blobData(blob)).map(([name, value]) => `${name}="${value}"`)
  const attributes = [`viewBox="0 0 ${BOX} ${BOX}"`, 'width="240"', 'height="240"', 'aria-hidden="true"', ...data]
  return `<svg\n${attributes.map((line) => INDENT + line).join('\n')}\n>\n${inner.split('\n').map((line) => INDENT + line).join('\n')}\n</svg>`
}

function makeBlobs() {
  async function insert(target, place) {
    const added = blobShuffled(BLOB_DEFAULT)
    await pluginPropose('Blob', [{ kind: 'markup', at: sourceOf(target), place: place ?? 'auto', markup: blobMarkup(added, blobSyntax(target.file)) }])
  }
  return {
    open() {},
    menu(item, target, place) { if (item === 'add' && target) void insert(target, place) },
    act() {}
  }
}

const MESH_DEFAULT = {
  base: '#0b0b12',
  softness: 60,
  points: [
    { id: 'p1', x: 0.15, y: 0.2, color: '#ff5a1f' },
    { id: 'p2', x: 0.85, y: 0.15, color: '#7c3aed' },
    { id: 'p3', x: 0.7, y: 0.85, color: '#06b6d4' },
    { id: 'p4', x: 0.2, y: 0.8, color: '#f472b6' }
  ]
}

function meshCss(mesh) {
  const stop = Math.round(30 + (mesh.softness / 100) * 70)
  const layers = mesh.points.map((p) => `radial-gradient(circle at ${Math.round(p.x * 100)}% ${Math.round(p.y * 100)}%, ${p.color} 0%, ${p.color}00 ${stop}%)`)
  return { 'background-color': mesh.base, 'background-image': layers.join(', ') }
}

function makeMesh() {
  return {
    open() {},
    menu(item, target) {
      if (item === 'start' && target) void pluginPropose('Mesh gradient', [{ kind: 'style', at: sourceOf(target), css: meshCss(MESH_DEFAULT) }])
    },
    act() {}
  }
}

const SHADER_SPECS = [
  { id: 'type', label: 'Type', fallback: 'plane' },
  { id: 'color1', label: 'Colour 1', fallback: '#ff5005' },
  { id: 'color2', label: 'Colour 2', fallback: '#dbba95' },
  { id: 'color3', label: 'Colour 3', fallback: '#d0bce1' },
  { id: 'animate', label: 'Animate', fallback: 'on' },
  { id: 'uSpeed', label: 'Speed', fallback: '0.2' },
  { id: 'uStrength', label: 'Strength', fallback: '4' },
  { id: 'uDensity', label: 'Density', fallback: '1.3' },
  { id: 'uFrequency', label: 'Frequency', fallback: '5.5' },
  { id: 'brightness', label: 'Brightness', fallback: '1.2' },
  { id: 'grain', label: 'Grain', fallback: 'off' },
  { id: 'lightType', label: 'Light', fallback: '3d' },
  { id: 'cAzimuthAngle', label: 'Camera azimuth', fallback: '180' },
  { id: 'cPolarAngle', label: 'Camera polar', fallback: '90' },
  { id: 'cDistance', label: 'Camera distance', fallback: '3.6' },
  { id: 'cameraZoom', label: 'Camera zoom', fallback: '1' },
  { id: 'rotationX', label: 'Rotation X', fallback: '0' },
  { id: 'rotationY', label: 'Rotation Y', fallback: '10' },
  { id: 'rotationZ', label: 'Rotation Z', fallback: '50' }
]

function shaderDefaultAttributes() {
  return SHADER_SPECS.map((spec) => (Number.isFinite(Number(spec.fallback)) && /^-?\d+(\.\d+)?$/.test(spec.fallback) ? `${spec.id}={${spec.fallback}}` : `${spec.id}="${spec.fallback}"`)).join(' ')
}

function shaderPlan(framework, packages) {
  if (framework === 'vue') return { ok: false, reason: 'ShaderGradient is React only here. Vue and Nuxt are not supported yet.' }
  if (framework === 'svelte') return { ok: false, reason: 'ShaderGradient has no Svelte build. Svelte and SvelteKit are not supported.' }
  if (framework === 'astro') {
    return '@astrojs/react' in packages
      ? { ok: true, clientDirective: false, attributes: 'client:only="react"' }
      : { ok: false, reason: 'ShaderGradient needs the @astrojs/react integration in Astro. Add it first.' }
  }
  return 'next' in packages ? { ok: true, clientDirective: true, attributes: '' } : { ok: true, clientDirective: false, attributes: '' }
}

function shaderDependencies(packages) {
  const major = Number(String(packages.react ?? '').match(/\d+/)?.[0])
  if (major !== 18 && major !== 19) return { ok: false, reason: 'ShaderGradient needs React 18 or 19 in your app.' }
  const lines = { 18: { fiber: '^8.17.10', three: '^0.169.0' }, 19: { fiber: '^9.0.0', three: '^0.169.0' } }
  const line = lines[major]
  const wanted = [
    { name: '@shadergradient/react', version: '^2.4.20' },
    { name: '@react-three/fiber', version: line.fiber },
    { name: 'three', version: line.three }
  ]
  return { ok: true, missing: wanted.filter((one) => !(one.name in packages)) }
}

function makeShader() {
  async function insert(target) {
    const framework = frameworkOf(target.file)
    if (!framework) { notify('Add a ShaderGradient to a React, Next.js or Astro file.'); return }
    try {
      const info = await pluginProject()
      const plan = shaderPlan(framework, info.packages ?? {})
      const dependencies = shaderDependencies(info.packages ?? {})
      if (!plan.ok) { notify(plan.reason); return }
      if (!dependencies.ok) { notify(dependencies.reason); return }
      const missing = dependencies.missing.map((one) => ({ kind: 'dependency', ...one }))
      const attributes = [shaderDefaultAttributes(), plan.attributes].filter(Boolean).join(' ')
      const ext = info.typescript ? 'tsx' : 'jsx'
      const file = `src/feega/ShaderGradientBackground.${ext}`
      const source = `${plan.clientDirective ? "'use client';\n\n" : ''}import { ShaderGradient, ShaderGradientCanvas${info.typescript ? ', type GradientT' : ''} } from '@shadergradient/react';

export default function ShaderGradientBackground(props${info.typescript ? ': GradientT' : ''}) {
  return (
    <ShaderGradientCanvas style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      <ShaderGradient control="props" {...props} />
    </ShaderGradientCanvas>
  );
}
`
      await pluginPropose('ShaderGradient', [...missing, { kind: 'insert', at: sourceOf(target), place: 'auto', component: { name: 'ShaderGradientBackground', file, source, attributes } }])
    } catch (error) {
      notifyPluginError(error)
    }
  }
  return {
    open() {},
    menu(item, target) { if (item === 'insert' && target) void insert(target) },
    act() {}
  }
}

const THREE_VERSION = '^0.180.0'
const SCENE_DEFAULTS = { shape: 'cube', material: 'glass', lights: 'studio', autorotate: 'true', follow: 'true', color: '#ff5a1f', text: 'Feega', model: '', font: '', height: '' }
const SCENE_MARKER = 'data-feega-scene'
const SCENE_DATA = { shape: SCENE_MARKER, material: 'data-material', lights: 'data-lights', autorotate: 'data-autorotate', follow: 'data-follow', color: 'data-color', text: 'data-text', model: 'data-model', font: 'data-font', height: 'data-height' }
const SCENE_PROPS = Object.keys(SCENE_DEFAULTS)
const SCENE_RUNTIME_FILE = 'src/feega/mount-scene.ts'

function sceneAttributeText(scene) {
  return SCENE_PROPS.filter((prop) => scene[prop] !== '').map((prop) => `${prop}="${scene[prop]}"`).join(' ')
}

function base64Of(text) {
  return btoa(unescape(encodeURIComponent(text)))
}

function sceneComponentFor(framework, typescript) {
  const FILL = 'width: 100%;'
  const RATIO = '16 / 9'
  const dataSvelte = SCENE_PROPS.map((prop) => `${SCENE_DATA[prop]}={${prop}}`).join(' ')
  const dataVue = SCENE_PROPS.map((prop) => `:${SCENE_DATA[prop]}="${prop}"`).join(' ')
  const dataAstro = SCENE_PROPS.map((prop) => `${SCENE_DATA[prop]}={${prop}}`).join(' ')
  const dataReact = SCENE_PROPS.map((prop) => `${SCENE_DATA[prop]}={options.${prop}}`).join(' ')
  const defaultsObject = `{ ${SCENE_PROPS.map((prop) => `${prop}: '${SCENE_DEFAULTS[prop]}'`).join(', ')} }`
  if (framework === 'svelte') {
    return {
      file: 'src/feega/Scene3D.svelte',
      source: `<script>
  import { onMount } from 'svelte';
  import { mountScene } from './mount-scene';

  let { ${SCENE_PROPS.map((prop) => `${prop} = '${SCENE_DEFAULTS[prop]}'`).join(', ')} } = $props();

  let host = $state();
  let scene;

  const options = $derived({ ${SCENE_PROPS.join(', ')} });
  const box = $derived('${FILL}' + (height ? 'height:' + height + 'px' : 'aspect-ratio:${RATIO}'));

  $effect(() => {
    scene?.update(options);
  });

  onMount(() => {
    scene = mountScene(host, options);
    return () => scene.dispose();
  });
</script>

<div bind:this={host} class="feega-scene" ${dataSvelte} style={box}></div>
`
    }
  }
  if (framework === 'vue') {
    return {
      file: 'src/feega/Scene3D.vue',
      source: `<script setup${typescript ? ' lang="ts"' : ''}>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { mountScene } from './mount-scene';

const props = defineProps({
${SCENE_PROPS.map((prop) => `  ${prop}: { type: String, default: '${SCENE_DEFAULTS[prop]}' }`).join(',\n')}
});

const host = ref${typescript ? '<HTMLElement | null>' : ''}(null);
let scene${typescript ? ': ReturnType<typeof mountScene> | null' : ''} = null;

onMounted(() => {
  scene = mountScene(host.value${typescript ? '!' : ''}, { ...props });
});

watch(props, () => scene?.update({ ...props }));

onBeforeUnmount(() => scene?.dispose());
</script>

<template>
  <div ref="host" class="feega-scene" ${dataVue} :style="{ width: '100%', ...(height ? { height: height + 'px' } : { aspectRatio: '${RATIO}' }) }"></div>
</template>
`
    }
  }
  if (framework === 'astro') {
    return {
      file: 'src/feega/Scene3D.astro',
      source: `---
const { ${SCENE_PROPS.map((prop) => `${prop} = '${SCENE_DEFAULTS[prop]}'`).join(', ')} } = Astro.props;
---

<div class="feega-scene" ${dataAstro} style={'${FILL}' + (height ? 'height:' + height + 'px' : 'aspect-ratio:${RATIO}')}></div>

<script>
  import { mountScene } from './mount-scene';

  document.querySelectorAll<HTMLElement>('[${SCENE_MARKER}]').forEach((host) => {
    if (host.dataset.mounted) {
      return;
    }
    host.dataset.mounted = 'true';
    mountScene(host, {
      shape: host.dataset.feegaScene ?? '${SCENE_DEFAULTS.shape}',
${SCENE_PROPS.filter((prop) => prop !== 'shape').map((prop) => `      ${prop}: host.dataset.${prop} ?? '${SCENE_DEFAULTS[prop]}'`).join(',\n')}
    });
  });
</script>
`
    }
  }
  return {
    file: `src/feega/Scene3D.${typescript ? 'tsx' : 'jsx'}`,
    source: `'use client';

import { useEffect, useRef } from 'react';
import { mountScene${typescript ? ', type SceneOptions' : ''} } from './mount-scene';

const DEFAULTS${typescript ? ': SceneOptions' : ''} = ${defaultsObject};

export default function Scene3D(props${typescript ? ': Partial<SceneOptions>' : ''}) {
  const host = useRef${typescript ? '<HTMLDivElement>' : ''}(null);
  const scene = useRef${typescript ? '<ReturnType<typeof mountScene> | null>' : ''}(null);
  const options = { ...DEFAULTS, ...props };

  useEffect(() => {
    scene.current = mountScene(host.current${typescript ? '!' : ''}, options);
    return () => scene.current?.dispose();
  }, []);

  useEffect(() => {
    scene.current?.update(options);
  }, [JSON.stringify(options)]);

  return <div ref={host} className="feega-scene" ${dataReact} style={{ width: '100%', ...(options.height ? { height: Number(options.height) } : { aspectRatio: '${RATIO}' }) }} />;
}
`
  }
}

function slugScene(name) {
  return String(name ?? '').toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9.-]/g, '')
}

function makeObject3d() {
  const SHAPES = new Set(['cube', 'sphere', 'torus', 'text', 'model'])
  async function modelOps(info) {
    const file = await pickFile(['.glb', '.gltf'])
    if (!file) return null
    const name = slugScene(file.name)
    return { ops: [{ kind: 'asset', file: `${info.publicDir}/feega/models/${name}`, base64: file.base64 }], scene: { model: `/feega/models/${name}` } }
  }
  async function textOps(info) {
    const base = `${info.publicDir}/feega/fonts`
    return {
      ops: [
        { kind: 'asset', file: `${base}/inter_bold.typeface.json`, base64: base64Of(SCENE_FONT) },
        { kind: 'asset', file: `${base}/OFL.txt`, base64: base64Of(SCENE_LICENSE) }
      ],
      scene: { font: '/feega/fonts/inter_bold.typeface.json' }
    }
  }
  async function insert(shape, target) {
    const framework = frameworkOf(target.file)
    if (!framework) { notify('Add a 3D object to a Svelte, React, Vue or Astro file.'); return }
    try {
      const info = await pluginProject()
      let extras = { ops: [], scene: {} }
      if (shape === 'model') {
        const found = await modelOps(info)
        if (!found) return
        extras = found
      } else if (shape === 'text') {
        extras = await textOps(info)
      }
      const component = sceneComponentFor(framework, Boolean(info.typescript))
      const dependencies = [{ kind: 'dependency', name: 'three', version: THREE_VERSION }, ...(info.typescript ? [{ kind: 'dependency', name: '@types/three', version: THREE_VERSION, dev: true }] : [])]
      await pluginPropose('3D object', [
        ...dependencies,
        ...extras.ops,
        {
          kind: 'insert', at: sourceOf(target), place: 'auto',
          component: { name: 'Scene3D', file: component.file, source: component.source, attributes: sceneAttributeText({ ...SCENE_DEFAULTS, shape, ...extras.scene }) },
          support: [{ file: SCENE_RUNTIME_FILE, source: SCENE_RUNTIME }]
        }
      ])
    } catch (error) {
      notifyPluginError(error)
    }
  }
  return {
    open() {},
    menu(item, target) {
      const shape = String(item).slice('shape:'.length)
      if (String(item).startsWith('shape:') && SHAPES.has(shape) && target) void insert(shape, target)
    },
    act() {}
  }
}

const pluginHandlers = {
  ...makeIconPlugins(),
  'feega.gradient-presets': { popover: 'presets', title: 'Gradient presets', handler: makeGradients() },
  'feega.blobs': { popover: '', title: '', handler: makeBlobs() },
  'feega.mesh-gradient': { popover: '', title: '', handler: makeMesh() },
  'feega.shadergradient': { popover: '', title: '', handler: makeShader() },
  'feega.object-3d': { popover: '', title: '', handler: makeObject3d() }
}

function pickPlugin(plugin, item, popover, title) {
  const entry = pluginHandlers[plugin]
  const target = pickedSource()
  if (!entry) {
    notify(`${plugin} is not connected here`)
    return
  }
  if (popover) entry.handler.open(popover, title || entry.title)
  if (entry.handler.menu) entry.handler.menu(item, target, null)
  emit()
}

function localOp(message) {
  const op = clean(message.op)
  if (op === 'pick-plugin') {
    pickPlugin(clean(message.plugin), clean(message.item), clean(message.popover), clean(message.title))
    return
  }
  if (op === 'plugin-close') {
    closePlugin()
    return
  }
  if (op === 'plugin-act') {
    const id = String(message.id ?? '')
    const value = String(message.value ?? '')
    const plugin = state.plugin?.plugin
    const entry = plugin ? pluginHandlers[plugin] : null
    if (plugin && state.plugin?.open && entry?.handler.act) {
      Promise.resolve(entry.handler.act(id, value)).catch(notifyPluginError)
    }
    return
  }
  if (op === 'plugin-toggle') {
    if (!state.plugin) return
    const id = String(message.id ?? '')
    const key = `${state.plugin.plugin}|${id}`
    state.opened.set(key, !state.opened.get(key))
    for (const n of state.plugin.nodes) {
      if (n.id === id) n.expanded = Boolean(state.opened.get(key))
    }
    emit()
    return
  }
  if (op === 'web-open') {
    send({ kind: 'external-offers-list' })
    emit()
    return
  }
  if (op === 'web-close') {
    state.web.typed = ''
    state.web.refusal = ''
    return
  }
  if (op === 'web-type') {
    state.web.typed = String(message.value ?? '')
    return
  }
  if (op === 'web-submit') {
    const value = String(message.value ?? '')
    state.web.typed = value
    const target = externalTarget(value)
    if (target.reason) {
      state.web.refusal = target.reason
      emit()
      return
    }
    state.web.refusal = ''
    if (!state.web.added.includes(target.url)) state.web.added = [...state.web.added, target.url]
    state.web.typed = ''
    syncExternals()
    emit()
    return
  }
  if (op === 'web-remove') {
    const url = String(message.value ?? '')
    state.web.added = state.web.added.filter((one) => one !== url)
    syncExternals()
    emit()
    return
  }
  if (op === 'web-open-link') {
    const url = String(message.value ?? '')
    if (url) send({ kind: 'external', url })
    emit()
    return
  }
  if (op === 'app-close') {
    state.apps.open = false
    emit()
    return
  }
  if (op === 'app-pick') {
    const path = String(message.value ?? '')
    if (path) send({ kind: 'pick-app', app: path })
    return
  }
  if (op === 'media-link') {
    if (state.media) state.media.link = String(message.value ?? '')
    return
  }
  if (op === 'media-link-submit') {
    const value = String(message.value ?? '').trim()
    if (!state.media || !value) return
    send({ kind: 'content-media', at: state.media.at, attribute: 'src', value })
    state.media = null
    emit()
    return
  }
  if (op === 'media-alt') {
    if (state.media) state.media.draftAlt = String(message.value ?? '')
    return
  }
  if (op === 'media-alt-submit') {
    const value = String(message.value ?? '')
    if (!state.media) return
    send({ kind: 'content-media', at: state.media.at, attribute: 'alt', value })
    state.media = null
    emit()
    return
  }
  if (op === 'media-src') {
    const value = String(message.value ?? '')
    if (!state.media || !value) return
    send({ kind: 'content-media', at: state.media.at, attribute: 'src', value })
    state.media = null
    emit()
    return
  }
  if (op === 'media-upload') {
    if (!state.media) return
    const media = state.media
    void pickImageFile().then(async (file) => {
      if (!file) return
      if (!state.media || state.media.at !== media.at) return
      const refusal = imageRefusal(file.name, file.size)
      if (refusal) {
        state.media.note = refusal
        emit()
        return
      }
      const data = await readAsBase64(file)
      send({ kind: 'content-upload', at: media.at, name: file.name, data })
      if (state.media && state.media.at === media.at) state.media = null
      emit()
    })
    return
  }
  if (op === 'media-close') {
    state.media = null
    emit()
    return
  }
  if (op === 'copy') {
    const text = String(message.text ?? '')
    if (text) void navigator.clipboard?.writeText(text)
    return
  }
}

let currentSend = null
let ourGetter = null
function makeWrapper(previous) {
  const wrapped = (json) => {
    try {
      const message = JSON.parse(json)
      if (message && message.kind === '__pickers') {
        localOp(message)
        return
      }
    } catch {}
    previous(json)
  }
  wrapped.__bloodPickers = true
  return wrapped
}
function installSend() {
  if (ourGetter && Object.getOwnPropertyDescriptor(globalThis, 'feegaSend')?.get === ourGetter) return
  const cur = globalThis.feegaSend
  if (typeof cur !== 'function') return
  currentSend = cur.__bloodPickers ? cur : makeWrapper(cur)
  ourGetter = () => currentSend
  Object.defineProperty(globalThis, 'feegaSend', {
    configurable: true,
    get: ourGetter,
    set: (fn) => { if (typeof fn === 'function' && !fn.__bloodPickers) currentSend = fn }
  })
}

function hear(message) {
  if (!message || typeof message !== 'object') return
  const kind = message.kind
  if (kind === 'server') {
    state.server.state = clean(message.state ?? 'detecting')
    state.server.reason = clean(message.reason ?? '')
    state.server.reach = clean(message.reach ?? 'any')
    if (message.info !== undefined && message.info !== null) state.server.info = message.info
    serverRows()
    return
  }
  if (kind === 'apps') {
    const list = Array.isArray(message.apps) ? message.apps : []
    state.apps.list = list
    state.apps.current = message.current ?? null
    state.apps.open = list.length > 0
    emit()
    return
  }
  if (kind === 'external-offers') {
    state.offers = Array.isArray(message.offers) ? message.offers : []
    emit()
    return
  }
  if (kind === 'app') {
    const prefs = message.prefs
    if (prefs && !state.web.seeded) {
      state.web.seeded = true
      const list = prefs.flowsView?.externals
      if (Array.isArray(list)) {
        state.web.added = [...new Set(list.map(clean).filter(Boolean))]
        if (state.web.added.length > 0) syncExternals()
        emit()
      }
    }
    return
  }
  if (kind === 'plugins') {
    state.catalog = {
      plugins: Array.isArray(message.catalog?.plugins) ? message.catalog.plugins : [],
      disabled: Array.isArray(message.catalog?.disabled) ? message.catalog.disabled : []
    }
    syncCatalogEntries()
    emit()
    return
  }
  if (kind === 'plugin') {
    onPluginReply(message)
    return
  }
  if (kind === 'content-probed') {
    onProbeReply(message)
    return
  }
  if (kind === 'content-saved') {
    if (message.ok === false) {
      if (state.media) {
        state.media.note = clean(message.reason ?? '')
        emit()
      } else {
        notify(message.reason ?? 'The change was not written')
      }
    } else if (message.note) {
      notify(message.note)
    }
    return
  }
}

function onPicked(event) {
  const pick = event.detail
  if (!pick || !pick.source) return
  state.pick = pick
  state.pickCount = Number.isFinite(Number(pick.instances)) && Number(pick.instances) > 0 ? Number(pick.instances) : 1
  const tag = String(pick.tag ?? '').toLowerCase()
  const mediaTag = tag === 'img' || tag === 'video'
  if (!mediaTag && state.media) state.media = null
  emit()
  if (mediaTag) void probeMedia(pick)
}

async function probeMedia(pick) {
  const at = sourceOf(pick.source)
  const id = ++state.probeId
  const probe = await new Promise((resolve) => {
    const timer = setTimeout(() => { state.probes.delete(id); resolve(null) }, 10000)
    state.probes.set(id, (result) => { clearTimeout(timer); resolve(result) })
    send({ kind: 'content-probe', id, at, instances: Number(pick.instances) || 1 })
  })
  if (!probe) return
  if (!state.pick || sourceOf(state.pick.source) !== at) return
  if (probe.editability !== 'media') return
  const tag = String(probe.tag ?? '').toLowerCase()
  if (tag !== 'img' && tag !== 'video') return
  state.media = {
    at,
    tag,
    src: String(probe.src ?? ''),
    alt: String(probe.alt ?? ''),
    choices: Array.isArray(probe.choices) ? probe.choices.map(String) : [],
    link: '',
    draftAlt: String(probe.alt ?? ''),
    note: ''
  }
  emit()
}

addEventListener('pointerdown', (event) => {
  const list = (globalThis.lastF?.surfaces ?? []).filter((s) => s.visible && s.slotId >= 280 && s.slotId <= 290)
  if (!list.length) return
  const inside = list.some((s) => {
    const [x, y, w, h] = s.rect ?? [0, 0, 0, 0]
    return event.clientX >= x && event.clientX <= x + w && event.clientY >= y && event.clientY <= y + h
  })
  if (inside) return
  const ids = new Set(list.map((s) => s.slotId))
  if (ids.has(280) || ids.has(282)) say(['close\tadd'])
  if (ids.has(281)) closePlugin()
  if (ids.has(284)) { state.media = null; emit() }
  if (ids.has(290)) sayServer(['close'])
}, true)

addEventListener('feega-message', (event) => hear(event.detail))
addEventListener('feega-picked', onPicked)
setInterval(installSend, 500)
setInterval(() => { if (state.server.info?.startedAt) serverRows() }, 30000)
setTimeout(() => { installSend(); syncCatalogEntries(); emit(); serverRows() }, 60)
