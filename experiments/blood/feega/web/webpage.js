const UNDEFINED = -1
const HOLE = -2
const NAN = -3
const POSITIVE_INFINITY = -4
const NEGATIVE_INFINITY = -5
const NEGATIVE_ZERO = -6
const SPARSE = -7

export function pageDataUrl(pathWithSearch) {
  const raw = String(pathWithSearch || '/')
  const hashless = raw.split('#')[0]
  const at = hashless.indexOf('?')
  const pathname = at === -1 ? hashless : hashless.slice(0, at)
  const search = at === -1 ? '' : hashless.slice(at)
  const trimmed = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  return `${trimmed === '/' ? '' : trimmed}/__data.json${search}`
}

function constValue(index) {
  if (index === UNDEFINED) return undefined
  if (index === HOLE || index === SPARSE) return undefined
  if (index === NAN) return NaN
  if (index === POSITIVE_INFINITY) return Infinity
  if (index === NEGATIVE_INFINITY) return -Infinity
  if (index === NEGATIVE_ZERO) return -0
  return undefined
}

export function unflatten(values) {
  if (!Array.isArray(values)) {
    return values
  }
  const cache = new Map()
  const hydrate = (index) => {
    if (typeof index !== 'number') return index
    if (index < 0) return constValue(index)
    if (index >= values.length) return undefined
    if (cache.has(index)) return cache.get(index)
    const value = values[index]
    if (value === null || typeof value !== 'object') {
      cache.set(index, value)
      return value
    }
    if (Array.isArray(value)) {
      if (typeof value[0] === 'string') {
        const kind = value[0]
        if (kind === 'Date') {
          const out = new Date(value[1])
          cache.set(index, out)
          return out
        }
        if (kind === 'Set') {
          const out = new Set()
          cache.set(index, out)
          for (let i = 1; i < value.length; i += 1) out.add(hydrate(value[i]))
          return out
        }
        if (kind === 'Map') {
          const out = new Map()
          cache.set(index, out)
          for (let i = 1; i < value.length; i += 2) out.set(hydrate(value[i]), hydrate(value[i + 1]))
          return out
        }
        if (kind === 'RegExp') {
          const out = new RegExp(value[1], value[2])
          cache.set(index, out)
          return out
        }
        if (kind === 'BigInt') {
          const out = BigInt(value[1])
          cache.set(index, out)
          return out
        }
        if (kind === 'null') {
          const out = Object.create(null)
          cache.set(index, out)
          for (let i = 1; i < value.length; i += 2) out[value[i]] = hydrate(value[i + 1])
          return out
        }
        if (kind === 'Object') {
          const out = Object(hydrate(value[1]))
          cache.set(index, out)
          return out
        }
      }
      const out = []
      cache.set(index, out)
      for (let i = 0; i < value.length; i += 1) {
        if (value[i] === HOLE || value[i] === SPARSE) continue
        out[i] = hydrate(value[i])
      }
      return out
    }
    const out = {}
    cache.set(index, out)
    for (const [key, nested] of Object.entries(value)) {
      out[key] = hydrate(nested)
    }
    return out
  }
  return hydrate(0)
}

function hydrateNode(node) {
  if (!node || typeof node !== 'object') return { type: 'skip' }
  if (node.type === 'error') {
    return { type: 'error', message: String(node.error?.message ?? node.message ?? '') }
  }
  if (node.type !== 'data' || !Array.isArray(node.data)) return { type: 'skip' }
  return { type: 'data', value: unflatten(node.data) }
}

export function decodePageData(raw) {
  let json = raw
  if (typeof raw === 'string') {
    try {
      json = JSON.parse(raw)
    } catch {
      return { data: null, redirect: '', error: 'The account server did not answer.' }
    }
  }
  if (!json || typeof json !== 'object') {
    return { data: null, redirect: '', error: '' }
  }
  if (json.type === 'redirect' && typeof json.location === 'string') {
    return { data: null, redirect: json.location, error: '' }
  }
  if (!Array.isArray(json.nodes)) {
    return { data: null, redirect: '', error: typeof json.message === 'string' ? json.message : '' }
  }
  const merged = {}
  for (const node of json.nodes) {
    const parsed = hydrateNode(node)
    if (parsed.type === 'error') {
      return { data: null, redirect: '', error: parsed.message }
    }
    if (parsed.type === 'data' && parsed.value && typeof parsed.value === 'object') {
      Object.assign(merged, parsed.value)
    }
  }
  return { data: merged, redirect: '', error: '' }
}

export async function fetchPageData(pathWithSearch, fetchImpl = globalThis.fetch) {
  const url = pageDataUrl(pathWithSearch)
  let res
  try {
    res = await fetchImpl(url, { credentials: 'include', headers: { accept: 'application/json' } })
  } catch {
    return { data: null, redirect: '', error: '', notConnected: true }
  }
  if (res.status === 502 || res.status === 504) {
    return { data: null, redirect: '', error: '', notConnected: true }
  }
  const type = String(res.headers.get('content-type') ?? '')
  if (!type.includes('json') && !type.includes('sveltekit-data')) {
    return { data: null, redirect: '', error: '', notConnected: true }
  }
  const text = await res.text().catch(() => '')
  const decoded = decodePageData(text)
  if (!decoded.error && !decoded.redirect && !res.ok) {
    return { ...decoded, error: res.status === 404 ? 'Not found' : 'Could not load this page.' }
  }
  return { ...decoded, notConnected: false }
}
