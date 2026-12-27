export {}

const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const f = (s) => {
  const t = clean(s)
  return t === '' ? '~' : t
}
const num = (n) => (Number.isFinite(Number(n)) ? Number(n) : 0)
const flag = (b) => (b ? '1' : '0')

const SECTION = {
  colours: 'Colours',
  raw: 'Raw colours',
  fonts: 'Fonts',
  textStyles: 'Text styles',
  fontSizes: 'Font sizes',
  radii: 'Radii',
  spacing: 'Spacing',
  shadows: 'Shadows',
  other: 'Other',
  typography: 'Typography',
  repeated: 'Repeated one-offs',
  loaded: 'Loaded fonts',
  components: 'Components'
}
const KIND = {
  colour: 'colour',
  font: 'font',
  textStyle: 'text-style',
  size: 'size',
  radius: 'radius',
  spacing: 'spacing',
  shadow: 'shadow',
  other: 'other'
}
const TITLES = [
  [KIND.colour, SECTION.colours],
  [KIND.font, SECTION.fonts],
  [KIND.textStyle, SECTION.textStyles],
  [KIND.size, SECTION.fontSizes],
  [KIND.radius, SECTION.radii],
  [KIND.spacing, SECTION.spacing],
  [KIND.shadow, SECTION.shadows],
  [KIND.other, SECTION.other]
]
const ITEM_PAGE = {
  [SECTION.fonts]: 6,
  [SECTION.textStyles]: 8,
  [SECTION.fontSizes]: 8,
  [SECTION.other]: 8,
  [SECTION.typography]: 8,
  [SECTION.repeated]: 6,
  [SECTION.loaded]: 6,
  [SECTION.components]: 6
}
const CARD_ROW_PAGE = 2
const USES_SHOWN = 5
const FALLBACK_BEHIND = '#0e0e0e'
const SAMPLE_TEXT = 'The quick brown fox'
const SAMPLE_WIDTH = 156
const ROLE_MIN_PAGES = 2
const EXCEPTION_KEY = (project) => `feega.roles.exceptions.${project}`
const GENERIC_FAMILIES = new Set(['serif', 'sans-serif', 'monospace', 'system-ui', 'inherit'])
const ROLE_LABELS = {
  pageTitle: 'page title',
  sectionTitle: 'section title',
  mainButton: 'main button',
  secondButton: 'second button',
  field: 'field'
}
const ROLE_ORDER = ['pageTitle', 'sectionTitle', 'mainButton', 'secondButton', 'field']
const ROLE_VALUE = {
  pageTitle: (look) => `${look.size}px, weight ${look.weight}, ${look.color}`,
  sectionTitle: (look) => `${look.size}px, weight ${look.weight}, ${look.color}`,
  mainButton: (look) => `${look.size}px, weight ${look.weight}, ${look.color}, radius ${look.radius}px, fill ${look.fill}, border ${look.border}`,
  secondButton: (look) => `${look.size}px, weight ${look.weight}, ${look.color}, radius ${look.radius}px, fill ${look.fill}, border ${look.border}`,
  field: (look) => `${look.size}px, radius ${look.radius}px, border ${look.border}`
}
const DEFAULT_THEME = 'default'
const LIGHT_THEME = 'light'
const LIGHT_MODE = 'Light'
const FAMILY_ORDER = ['main', 'text', 'surfaces', 'lines', 'warnings']
const KNOWN_COLOURS = {
  primary: ['main', 'main'],
  'primary-foreground': ['text on main', 'text'],
  secondary: ['second', 'main'],
  'secondary-foreground': ['text on second', 'text'],
  accent: ['accent', 'main'],
  'accent-foreground': ['text on accent', 'text'],
  foreground: ['text', 'text'],
  'muted-foreground': ['muted text', 'text'],
  'card-foreground': ['text on cards', 'text'],
  'popover-foreground': ['text on menus', 'text'],
  background: ['background', 'surfaces'],
  card: ['cards', 'surfaces'],
  popover: ['menus', 'surfaces'],
  muted: ['muted', 'surfaces'],
  border: ['borders', 'lines'],
  input: ['fields', 'lines'],
  ring: ['focus ring', 'lines'],
  destructive: ['warning', 'warnings'],
  'destructive-foreground': ['text on warning', 'warnings']
}

const store = {
  linked: false,
  opened: false,
  theme: DEFAULT_THEME,
  design: null,
  designLoaded: false,
  drift: null,
  textDrift: null,
  buttons: null,
  typography: null,
  components: [],
  previews: {},
  palette: { document: [], tokens: [], fonts: [], missing: [], faces: [] },
  roles: [],
  exceptions: [],
  rolesFor: '',
  rolesRunning: '',
  err: '',
  emitQueued: false
}

let rawSend = null
let roleToken = 0
const roleFrames = new Set()

function engineSend(message) {
  const fn = globalThis.feegaSend
  if (typeof fn === 'function') fn(JSON.stringify(message))
}

function scheduleEmit() {
  if (store.emitQueued) return
  store.emitQueued = true
  queueMicrotask(() => {
    store.emitQueued = false
    emit()
  })
}

const clamp = (n, min, max) => Math.min(max, Math.max(min, n))
const byte = (n) => Math.round(clamp(n, 0, 255))
const hex2 = (n) => byte(n).toString(16).padStart(2, '0')
const HEX = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i
const COLOUR_FN = /^(rgba?|hsla?)\(\s*([^)]*)\)$/i
const COLOUR_PART = /^(-?\d*\.?\d+(?:e-?\d+)?)(%|deg)?$/i
const NAMED_COLOURS = {
  white: { r: 255, g: 255, b: 255, a: 1 },
  black: { r: 0, g: 0, b: 0, a: 1 },
  transparent: { r: 0, g: 0, b: 0, a: 0 }
}

function hslToRgb(h, s, l, a) {
  const light = l / 100
  const reach = (s / 100) * Math.min(light, 1 - light)
  const channel = (n) => {
    const k = (n + h / 30) % 12
    return (light - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255
  }
  return { r: channel(0), g: channel(8), b: channel(4), a }
}

function parseColourParts(body) {
  const [main, slash] = body.split('/')
  const pieces = main.split(/[\s,]+/).filter(Boolean)
  const alphaRaw = slash?.trim() ?? (pieces.length === 4 ? pieces.pop() : undefined)
  const parts = pieces.map((p) => {
    const m = COLOUR_PART.exec(p)
    return m ? { value: Number(m[1]), unit: m[2] ?? '' } : null
  })
  if (parts.length !== 3 || parts.some((p) => !p)) return null
  const alphaPart = alphaRaw === undefined ? null : COLOUR_PART.exec(alphaRaw)
  if (alphaRaw !== undefined && !alphaPart) return null
  const alpha = alphaPart ? Number(alphaPart[1]) / (alphaPart[2] === '%' ? 100 : 1) : 1
  return { parts, alpha }
}

function parseColour(raw) {
  const text = String(raw ?? '').trim().toLowerCase()
  if (!text) return null
  const hex = HEX.exec(text)
  if (hex) {
    const digits = hex[1].length <= 4 ? [...hex[1]].map((d) => d + d).join('') : hex[1]
    const at = (i) => parseInt(digits.slice(i * 2, i * 2 + 2), 16)
    return { r: at(0), g: at(1), b: at(2), a: digits.length === 8 ? at(3) / 255 : 1 }
  }
  if (NAMED_COLOURS[text]) return { ...NAMED_COLOURS[text] }
  const fn = COLOUR_FN.exec(text)
  if (!fn) return null
  const parsed = parseColourParts(fn[2])
  if (!parsed) return null
  const { parts, alpha } = parsed
  if (fn[1].startsWith('rgb')) {
    const channel = (p) => (p.unit === '%' ? (p.value * 255) / 100 : p.value)
    return { r: channel(parts[0]), g: channel(parts[1]), b: channel(parts[2]), a: alpha }
  }
  return hslToRgb(parts[0].value, parts[1].value, parts[2].value, alpha)
}

function hexOf(c) {
  return `#${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}${c.a < 1 ? hex2(c.a * 255) : ''}`
}

function colourOf(raw) {
  const c = parseColour(raw)
  return c ? hexOf(c) : null
}

const TRANSLUCENT = /^#[0-9a-f]{3}[0-8a-e]$|^#[0-9a-f]{6}[0-8a-e][0-9a-f]$|^transparent$|^(rgba|hsla)\(.*(,|\/)\s*(0?\.\d+|0)%?\s*\)$|^(rgb|hsl)\(.*\/\s*(0?\.\d+|\d{1,2}%)\s*\)$/i

const seeThrough = (value) => TRANSLUCENT.test(String(value ?? '').trim())

const REFERENCE = /^var\(\s*(--[\w-]+)\s*(?:,\s*(.+))?\)$/i

function resolveColour(value, table) {
  let current = String(value ?? '').trim()
  for (let hop = 0; hop < 16; hop += 1) {
    const reference = REFERENCE.exec(current)
    if (!reference) return current
    current = String(table.get(reference[1]) ?? reference[2] ?? '').trim()
    if (!current) return null
  }
  return null
}

function blendOver(colour, behind) {
  const base = parseColour(behind) ?? { r: 14, g: 14, b: 14, a: 1 }
  if (colour.a >= 1) return { r: colour.r, g: colour.g, b: colour.b, a: 1 }
  const a = clamp(colour.a, 0, 1)
  return { r: colour.r * a + base.r * (1 - a), g: colour.g * a + base.g * (1 - a), b: colour.b * a + base.b * (1 - a), a: 1 }
}

function paintRows(value, behind) {
  if (/^var\(/i.test(String(value ?? '').trim())) return { paint: '~', dashed: true, through: seeThrough(value) }
  const colour = parseColour(value)
  if (!colour) return { paint: '~', dashed: false, through: seeThrough(value) }
  const shown = blendOver(colour, behind)
  return { paint: `${hex2(shown.r)}${hex2(shown.g)}${hex2(shown.b)}`, dashed: false, through: seeThrough(value) }
}

const measureCanvas = document.createElement('canvas')
const measure = measureCanvas.getContext('2d')

function fitText(text, max, size, weight) {
  const value = String(text ?? '')
  if (!measure || !value) return value
  measure.font = `${weight} ${size}px "Feega Layout",system-ui,sans-serif`
  if (measure.measureText(value).width <= max) return value
  let low = 0
  let high = value.length
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    const trial = `${value.slice(0, mid)}…`
    if (measure.measureText(trial).width <= max) low = mid
    else high = mid - 1
  }
  return `${value.slice(0, low).trimEnd()}…`
}

const modeOfTheme = (theme) => (theme === DEFAULT_THEME || theme === LIGHT_THEME ? LIGHT_MODE : theme.charAt(0).toUpperCase() + theme.slice(1))
const valueIn = (item, mode) => item.modes?.[mode] ?? item.value
const sharedPrefixOf = (bases) => {
  const first = bases[0]?.split('-')[0] ?? ''
  return first && bases.length > 1 && bases.every((base) => base.startsWith(`${first}-`)) ? `${first}-` : ''
}
const baseOf = (token) => String(token ?? '').replace(/^--(color-)?/, '')
const stripPrefix = (base, prefix) => base.slice(prefix.length)
const nameOf = (token, prefix = '') => {
  const base = stripPrefix(baseOf(token), prefix)
  return KNOWN_COLOURS[base]?.[0] ?? base.replace(/-/g, ' ')
}
const familyOf = (base) => {
  if (KNOWN_COLOURS[base]) return KNOWN_COLOURS[base][1]
  if (/destructive|danger|error|warn|success/.test(base)) return 'warnings'
  if (/border|line|divider|ring|outline/.test(base)) return 'lines'
  if (/foreground|text|ink/.test(base)) return 'text'
  return /background|surface|card|panel|muted|popover/.test(base) ? 'surfaces' : 'main'
}

function shadesOf(items, mode) {
  const merged = new Map()
  const prefix = sharedPrefixOf(items.map((item) => baseOf(item.token ?? item.value)))
  for (const item of items) {
    const token = item.token ?? item.value
    const key = `${stripPrefix(baseOf(token), prefix)}|${valueIn(item, mode)}`
    const seen = merged.get(key)
    if (seen) {
      seen.tokens.push(token)
      continue
    }
    merged.set(key, { item, name: nameOf(token, prefix), tokens: [token] })
  }
  return FAMILY_ORDER.map((family) => ({ family, shades: [...merged.values()].filter((shade) => familyOf(stripPrefix(baseOf(shade.tokens[0]), prefix)) === family) })).filter((one) => one.shades.length)
}

function behindOf(items, mode, paintOf) {
  const own = items.find((item) => /^(background|bg)$/.test(stripPrefix(baseOf(item.token ?? ''), sharedPrefixOf(items.map((one) => baseOf(one.token ?? ''))))))
  const value = own ? paintOf(own) : FALLBACK_BEHIND
  return seeThrough(value) || value.startsWith('var(') ? FALLBACK_BEHIND : value
}

function groupsOf(items) {
  return TITLES.map(([kind, title]) => ({ kind, title, items: items.filter((item) => item.kind === kind) }))
    .filter((group) => group.items.length)
    .flatMap((group) => {
      const tokens = group.items.filter((item) => item.token)
      const raw = group.items.filter((item) => !item.token)
      return group.kind === KIND.colour && tokens.length && raw.length
        ? [{ ...group, items: tokens }, { ...group, title: SECTION.raw, items: raw }]
        : [group]
    })
}

const placesLabel = (count) => (count === 0 ? 'unused' : count === 1 ? '1 place' : `${count} places`)
const layoutOf = (kind) => (['colour', 'radius', 'shadow', 'spacing'].includes(kind) ? 'cards' : 'rows')
const labelOf = (item) => item.token ?? item.value
const styleBadge = (style) => (style.occurrences.length ? `${style.occurrences.length} unlinked` : `${style.excepted.length} excepted`)
const driftFor = (drift, token) => (drift?.styles ?? []).find((style) => style.token === token) ?? null
const unlinkedTotal = (drift) => (drift?.styles ?? []).reduce((sum, style) => sum + style.occurrences.length, 0)
const totalLabel = (count) => (count === 1 ? '1 unlinked colour' : `${count} unlinked colours`)
const handLabel = (count) => (count === 1 ? 'one colour is written by hand, use one of yours?' : `${count} colours are written by hand, use ones of yours?`)

function lengthPx(value, fallback = 0) {
  const text = String(value ?? '').trim()
  const m = /^(-?\d*\.?\d+)(px|rem|em)?$/.exec(text)
  if (!m) return fallback
  const n = Number(m[1])
  if (!Number.isFinite(n)) return fallback
  if (m[2] === 'rem' || m[2] === 'em') return n * 16
  return n
}

function numWeight(value, fallback = 400) {
  const text = String(value ?? '').trim().toLowerCase()
  if (!text) return fallback
  if (text === 'normal') return 400
  if (text === 'bold') return 700
  const n = Number(text)
  return Number.isFinite(n) ? n : fallback
}

function spacingWidth(value) {
  const text = String(value ?? '').trim()
  if (!/^-?\d*\.?\d+(px)?$/.test(text)) return 2
  return Math.max(2, lengthPx(text, 0))
}

function shadowParams(value) {
  const text = String(value ?? '').trim()
  const numbers = [...text.matchAll(/-?\d*\.?\d+px/g)].map((m) => parseFloat(m[0]))
  const alphaMatch = /rgba?\([^)]*[,/]\s*([\d.]+)\s*\)/i.exec(text)
  return {
    blur: Math.max(0, numbers[2] ?? 0),
    dy: numbers[1] ?? 0,
    alpha: alphaMatch ? clamp(parseFloat(alphaMatch[1]), 0, 1) : 0.2
  }
}

function sampleOf(item, value, mode) {
  switch (item.kind) {
    case KIND.font:
      return { skind: KIND.font, stext: 'Aa', ssize: 20, sweight: 400 }
    case KIND.size:
      return { skind: KIND.size, stext: 'Aa', ssize: clamp(lengthPx(value, 12), 12, 32), sweight: 400 }
    case KIND.textStyle: {
      const parts = item.parts ?? {}
      const size = parts.size ? clamp(lengthPx(parts.size, 20), 12, 32) : 20
      return { skind: KIND.textStyle, stext: 'Aa', ssize: size, sweight: numWeight(parts.weight, 400) }
    }
    case KIND.radius:
      return { skind: KIND.radius, sradius: clamp(lengthPx(value, 0), 0, 28) }
    case KIND.spacing:
      return { skind: KIND.spacing, sw: spacingWidth(value) }
    case KIND.shadow: {
      const params = shadowParams(value)
      return { skind: KIND.shadow, sblur: params.blur, sdy: params.dy, salpha: params.alpha }
    }
    case KIND.colour:
      return { skind: KIND.colour }
    default:
      return { skind: KIND.other }
  }
}

function firstFamily(stack) {
  return String(stack ?? '').split(',')[0].trim().replace(/^["']|["']$/g, '')
}

function specsOf(row) {
  const list = [
    ['family', 'Family'],
    ['weight', 'Weight'],
    ['size', 'Size'],
    ['leading', 'Line height'],
    ['tracking', 'Tracking']
  ]
  return list.filter(([key]) => row[key]).map(([key, label]) => ({ label, value: key === 'family' ? firstFamily(row.family) : row[key] }))
}

function weightsOfFace(weight) {
  const keywords = { normal: 400, bold: 700 }
  const parts = String(weight ?? '').split(/\s+/).map((part) => keywords[part] ?? Number(part))
  const [low, high = low] = parts
  if (!Number.isFinite(low) || !Number.isFinite(high)) return []
  if (low === high) return [low]
  return [100, 200, 300, 400, 500, 600, 700, 800, 900].filter((stop) => stop >= low && stop <= high)
}

function rampOf(family, faces, rows) {
  const named = String(family ?? '').toLowerCase()
  const loaded = (faces ?? []).filter((face) => String(face?.family ?? '').toLowerCase() === named).flatMap((face) => weightsOfFace(face.weight))
  const used = rows.filter((row) => row.family && firstFamily(row.family).toLowerCase() === named && row.weight).flatMap((row) => weightsOfFace(row.weight))
  const weights = [...new Set(loaded.length ? loaded : used)].sort((a, b) => a - b)
  return weights.length ? weights : [400]
}

function folderGroups(rows) {
  const byFolder = new Map()
  for (const row of rows) {
    const folder = row.folder || 'src'
    if (!byFolder.has(folder)) byFolder.set(folder, [])
    byFolder.get(folder).push(row)
  }
  return [...byFolder]
    .map(([folder, grouped]) => ({ folder, rows: grouped.toSorted((a, b) => String(a.name).localeCompare(String(b.name))) }))
    .sort((a, b) => Number(b.folder === 'src') - Number(a.folder === 'src') || a.folder.localeCompare(b.folder))
}

function slidesOf(variants) {
  return variants.length ? ['Default', ...variants.map((variant) => variant.label)] : []
}

function buttonActionLabel(reference, detached) {
  if (!reference) return 'Use'
  return reference.kind === 'component'
    ? `Use <${reference.name}${detached.variant ? ` variant="${detached.variant}"` : ''}>`
    : `Use .${reference.name}${detached.variant ? ` .${detached.variant}` : ''}`
}

function looksByRoute(heard) {
  const looks = {}
  for (const [route, roles] of Object.entries(heard)) looks[route] = roles
  return looks
}

function rulesOf(looks) {
  return ROLE_ORDER.flatMap((role) => {
    const counts = new Map()
    for (const found of Object.values(looks)) {
      const look = found?.[role]
      if (!look) continue
      const value = ROLE_VALUE[role](look)
      const rule = counts.get(value) ?? { role, label: ROLE_LABELS[role], value, pages: 0, sample: look }
      rule.pages += 1
      counts.set(value, rule)
    }
    const usual = [...counts.values()].sort((a, b) => b.pages - a.pages)[0]
    return usual && usual.pages >= ROLE_MIN_PAGES ? [usual] : []
  })
}

function projectName() {
  return clean(globalThis.feegaEngine?.name) || 'project'
}

function loadExceptions() {
  try {
    const value = JSON.parse(localStorage.getItem(EXCEPTION_KEY(projectName())) ?? '[]')
    return Array.isArray(value) ? value.filter((key) => typeof key === 'string') : []
  } catch {
    return []
  }
}

function saveExceptions(list) {
  try {
    localStorage.setItem(EXCEPTION_KEY(projectName()), JSON.stringify(list))
  } catch {
    return
  }
}

function exceptionLabel(key) {
  const [role] = String(key ?? '').split('|')
  return ROLE_LABELS[role] ?? role
}

function emitDesign(rows) {
  const items = Array.isArray(store.design?.items) ? store.design.items : []
  const mode = modeOfTheme(store.theme)
  const tokenMap = new Map(items.filter((item) => item.token).map((item) => [item.token, valueIn(item, mode)]))
  const paintOf = (item) => (item.kind === KIND.colour ? resolveColour(valueIn(item, mode), tokenMap) ?? valueIn(item, mode) : valueIn(item, mode))
  const behind = behindOf(items, mode, paintOf)
  const indexOf = new Map(items.map((item, index) => [item.id, index]))
  items.forEach((item, index) => {
    rows.push(['item', index, f(item.id), f(item.kind), f(item.value), f(item.token), f(labelOf(item)), f(valueIn(item, mode)), num(item.count)].join('\t'))
    for (const [name, value] of Object.entries(item.parts ?? {})) {
      if (value) rows.push(['part', index, f(name), f(value)].join('\t'))
    }
    for (const [name, value] of Object.entries(item.modes ?? {})) {
      rows.push(['modev', index, f(name), f(value)].join('\t'))
    }
    for (const use of item.uses ?? []) {
      rows.push(['use', index, f(use.file), num(use.line), num(use.col), f(use.text), f(use.part)].join('\t'))
    }
  })
  const groups = groupsOf(items)
  let groupIndex = 0
  for (const group of groups) {
    if (group.title === SECTION.colours) {
      for (const family of shadesOf(group.items, mode)) {
        rows.push(['grp', groupIndex, KIND.colour, f(family.family), family.shades.length, 0, 0, 0].join('\t'))
        for (const shade of family.shades) {
          const item = shade.item
          const shown = valueIn(item, mode)
          const paintValue = paintOf(item)
          const paint = paintRows(paintValue, behind)
          const style = driftFor(store.drift, item.token)
          const sample = sampleOf(item, shown, mode)
          rows.push([
            'card', groupIndex, indexOf.get(item.id), f(shade.name), f(shade.tokens.join(' · ')), '~',
            paint.paint, flag(paint.dashed), flag(paint.through), f(style ? `written by hand ${style.occurrences.length} times` : ''),
            0, f(item.token ?? ''), style ? f(styleBadge(style)) : '~',
            sample.skind, f(sample.stext ?? ''), sample.ssize ?? 0, sample.sweight ?? 400,
            sample.sw ?? 0, sample.sradius ?? 0, sample.sblur ?? 0, sample.sdy ?? 0, sample.salpha ?? 0
          ].join('\t'))
        }
        groupIndex += 1
      }
      continue
    }
    const layout = layoutOf(group.kind)
    const rowMode = layout === 'rows'
    const pageN = rowMode ? ITEM_PAGE[group.title] ?? 8 : CARD_ROW_PAGE
    rows.push(['grp', groupIndex, f(group.kind), f(group.title), group.items.length, 1, flag(rowMode), pageN].join('\t'))
    for (const item of group.items) {
      const shown = valueIn(item, mode)
      const label = labelOf(item)
      const style = driftFor(store.drift, item.token)
      const sample = sampleOf(item, shown, mode)
      let paint = { paint: '~', dashed: false, through: false }
      if (item.kind === KIND.colour) paint = paintRows(paintOf(item), behind)
      rows.push([
        'card', groupIndex, indexOf.get(item.id), f(label), shown !== label ? f(shown) : '~', f(placesLabel(item.count)),
        paint.paint, flag(paint.dashed), flag(paint.through), '~',
        0, f(item.token ?? ''), style ? f(styleBadge(style)) : '~',
        sample.skind, f(sample.stext ?? ''), sample.ssize ?? 0, sample.sweight ?? 400,
        sample.sw ?? 0, sample.sradius ?? 0, sample.sblur ?? 0, sample.sdy ?? 0, sample.salpha ?? 0
      ].join('\t'))
    }
    groupIndex += 1
  }
}

function emitTypography(rows) {
  const mode = modeOfTheme(store.theme)
  const styled = Array.isArray(store.typography) ? store.typography : []
  const extra = (store.textDrift?.styles ?? []).filter((style) => !styled.some((row) => row.name === style.token)).map((style) => ({ id: `drift:${style.token}`, name: style.token, origin: 'class', family: null, weight: null, size: style.value, leading: null, tracking: null, file: '', line: 0, col: 0 }))
  const list = [...styled, ...extra]
  list.forEach((row, index) => {
    const size = row.size ? clamp(lengthPx(row.size, 12), 1, 200) : 12
    const weight = numWeight(row.weight, 400)
    const sample = fitText(SAMPLE_TEXT, SAMPLE_WIDTH, size, weight)
    const style = driftFor(store.textDrift, row.name)
    rows.push(['type', index, f(row.name), f(row.file), num(row.line), num(row.col), f(sample), size, weight, style ? f(styleBadge(style)) : '~', f(row.name)].join('\t'))
    for (const spec of specsOf(row)) rows.push(['spec', index, f(spec.label), f(spec.value)].join('\t'))
  })
  const repeated = Array.isArray(store.textDrift?.repeated) ? store.textDrift.repeated : []
  repeated.forEach((one, index) => {
    rows.push(['repeat', index, f(one.label), num(one.count)].join('\t'))
    for (const place of one.places ?? []) rows.push(['rplace', index, f(place.file), num(place.line)].join('\t'))
  })
  const families = [...new Set([...(store.palette.fonts ?? []), ...list.flatMap((row) => (row.family ? [firstFamily(row.family)] : []))])]
    .filter((name) => name && !GENERIC_FAMILIES.has(String(name).toLowerCase()))
  families.forEach((family, index) => {
    rows.push(['family', index, f(family)].join('\t'))
    for (const weight of rampOf(family, store.palette.faces ?? [], list)) rows.push(['stop', index, f(String(weight)), weight].join('\t'))
  })
}

function emitComponents(rows) {
  const groups = folderGroups(store.components)
  let compIndex = 0
  groups.forEach((group, folderIndex) => {
    rows.push(['folder', folderIndex, f(group.folder)].join('\t'))
    for (const row of group.rows) {
      const cached = store.previews[row.file]
      const variants = Array.isArray(cached?.variants) ? cached.variants : []
      rows.push(['comp', folderIndex, compIndex, f(row.name), f(row.file), num(row.uses), slidesOf(variants).length].join('\t'))
      compIndex += 1
    }
  })
}

function emitButtons(rows) {
  const report = store.buttons
  if (!report || !report.reference) return
  const ref = report.reference
  const detached = Array.isArray(report.detached) ? report.detached : []
  rows.push(['btnref', f(ref.kind), f(ref.name), num(ref.uses), f((ref.variants ?? []).join(', ')), detached.length, num(report.excepted)].join('\t'))
  detached.forEach((one, index) => {
    rows.push(['detached', index, f(one.file), num(one.line), num(one.col), f(one.tag), f(one.label), f(one.variant), f(buttonActionLabel(ref, one))].join('\t'))
    for (const diff of one.differences ?? []) rows.push(['bdiff', index, f(diff.prop), f(diff.found), f(diff.expected)].join('\t'))
  })
}

function emitDrift(rows) {
  const all = [
    ...(store.drift?.styles ?? []).map((style) => ({ scope: 0, style })),
    ...(store.textDrift?.styles ?? []).map((style) => ({ scope: 1, style }))
  ]
  const items = Array.isArray(store.design?.items) ? store.design.items : []
  const mode = modeOfTheme(store.theme)
  const tokenMap = new Map(items.filter((item) => item.token).map((item) => [item.token, valueIn(item, mode)]))
  all.forEach(({ scope, style }, index) => {
    let paint = '~'
    if (scope === 0) {
      const item = items.find((one) => one.token === style.token)
      const value = item ? resolveColour(valueIn(item, mode), tokenMap) ?? valueIn(item, mode) : resolveColour(style.value, tokenMap) ?? style.value
      paint = paintRows(value, FALLBACK_BEHIND).paint
    }
    rows.push(['drift', index, scope, f(style.token), f(style.value), paint, f(styleBadge(style)), (style.occurrences ?? []).length, (style.excepted ?? []).length].join('\t'))
    for (const one of style.occurrences ?? []) rows.push(['docc', index, f(one.file), num(one.line), num(one.col), f(one.literal), f(one.replacement)].join('\t'))
    for (const one of style.excepted ?? []) rows.push(['dexc', index, f(one.file), num(one.line), num(one.col), f(one.literal)].join('\t'))
  })
}

function emit() {
  if (typeof globalThis.feegaSay !== 'function') return
  const rows = ['all']
  rows.push(['link', flag(store.linked)].join('\t'))
  rows.push(['mode', f(modeOfTheme(store.theme))].join('\t'))
  rows.push(['design', flag(store.designLoaded)].join('\t'))
  const total = unlinkedTotal(store.drift)
  rows.push(['total', total, f(total ? handLabel(total) : '')].join('\t'))
  rows.push(['err', f(store.err)].join('\t'))
  emitDesign(rows)
  emitTypography(rows)
  emitComponents(rows)
  emitButtons(rows)
  store.roles.forEach((rule, index) => rows.push(['rule', index, f(rule.label), f(rule.value), num(rule.pages)].join('\t')))
  store.exceptions.forEach((key, index) => rows.push(['exc', index, f(key), f(exceptionLabel(key)), f(String(key).split('|')[1] ?? '')].join('\t')))
  emitDrift(rows)
  globalThis.feegaSay('system', rows)
}

function askPalette() {
  for (const frame of document.querySelectorAll('iframe[title="Live page"]')) {
    try {
      frame.contentWindow?.postMessage({ type: 'feega:palette' }, '*')
    } catch {
      continue
    }
  }
}

function requestPreviews() {
  const files = store.components.map((row) => row.file).filter(Boolean)
  if (!files.length) return
  engineSend({ kind: 'component-previews', files })
}

function stopRoles() {
  roleToken += 1
  store.rolesRunning = ''
  for (const frame of roleFrames) frame.remove()
  roleFrames.clear()
}

function readRoles(base, route) {
  return new Promise((resolve) => {
    const token = roleToken
    const frame = document.createElement('iframe')
    frame.setAttribute('aria-hidden', 'true')
    frame.tabIndex = -1
    frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:1440px;height:900px;border:0;opacity:0;pointer-events:none'
    roleFrames.add(frame)
    let done = false
    let timer = 0
    const finish = (roles) => {
      if (done) return
      done = true
      clearTimeout(timer)
      removeEventListener('message', hear)
      roleFrames.delete(frame)
      frame.remove()
      resolve(token === roleToken ? roles : null)
    }
    const hear = (event) => {
      if (event.source !== frame.contentWindow) return
      const data = event.data
      if (!data || typeof data !== 'object') return
      if (data.type === 'feega:source-map:ready') {
        try {
          frame.contentWindow.postMessage({ type: 'feega:check', rules: { tolerance: 2, maxElements: 5, linkCap: 200 } }, '*')
        } catch {
          finish(null)
        }
      } else if (data.type === 'feega:checked') {
        finish(data.report?.design?.roles ?? null)
      }
    }
    timer = setTimeout(() => finish(null), 6000)
    addEventListener('message', hear)
    try {
      frame.src = new URL(route, base).href
      document.body.appendChild(frame)
    } catch {
      finish(null)
    }
  })
}

async function startRoles() {
  const base = globalThis.feegaEngine?.url
  const routes = Array.isArray(globalThis.feegaEngine?.routes) ? globalThis.feegaEngine.routes : []
  const project = projectName()
  const key = `${project}|${routes.join('|')}|${base ?? ''}`
  store.exceptions = loadExceptions()
  if (!store.linked || !base || !routes.length) {
    store.roles = []
    store.rolesFor = ''
    store.rolesRunning = ''
    scheduleEmit()
    return
  }
  if (store.rolesFor === key || store.rolesRunning === key) {
    scheduleEmit()
    return
  }
  stopRoles()
  const token = roleToken
  store.rolesRunning = key
  const heard = {}
  for (const route of routes) {
    if (token !== roleToken) return
    const roles = await readRoles(base, route)
    if (token !== roleToken) return
    if (roles) heard[route] = roles
  }
  store.rolesRunning = ''
  store.roles = rulesOf(looksByRoute(heard))
  store.exceptions = loadExceptions()
  store.rolesFor = key
  scheduleEmit()
}

function resetLinked() {
  store.design = null
  store.designLoaded = false
  store.drift = null
  store.textDrift = null
  store.buttons = null
  store.typography = null
  store.components = []
  store.previews = {}
  store.roles = []
  store.rolesFor = ''
  store.rolesRunning = ''
  store.err = ''
  store.palette = { document: [], tokens: [], fonts: [], missing: [], faces: [] }
}

function askAll() {
  if (!store.linked) return
  engineSend({ kind: 'design-read' })
  engineSend({ kind: 'components' })
  askPalette()
  void startRoles()
}

function handleCommand(message) {
  if (message.op === 'open') {
    store.opened = true
    askAll()
  } else if (message.op === 'close') {
    store.opened = false
    stopRoles()
  } else if (message.op === 'forget' && typeof message.key === 'string') {
    store.exceptions = store.exceptions.filter((key) => key !== message.key)
    saveExceptions(store.exceptions)
    scheduleEmit()
  }
}

function intercept(next) {
  return (json) => {
    try {
      const message = JSON.parse(json)
      if (message && message.kind === 'blood-system') {
        handleCommand(message)
        return
      }
    } catch {
      return next(json)
    }
    next(json)
  }
}

Object.defineProperty(globalThis, 'feegaSend', {
  configurable: true,
  get: () => (rawSend ? intercept(rawSend) : undefined),
  set: (fn) => {
    rawSend = typeof fn === 'function' ? fn : null
  }
})

function onEngineMessage(message) {
  if (!message || typeof message !== 'object') return
  switch (message.kind) {
    case 'design':
      store.design = { items: Array.isArray(message.items) ? message.items : [] }
      store.designLoaded = true
      scheduleEmit()
      break
    case 'drift':
      store.drift = { styles: Array.isArray(message.styles) ? message.styles : [], excepted: num(message.excepted) }
      scheduleEmit()
      break
    case 'text-drift':
      store.textDrift = { styles: Array.isArray(message.styles) ? message.styles : [], excepted: num(message.excepted), repeated: Array.isArray(message.repeated) ? message.repeated : [] }
      scheduleEmit()
      break
    case 'buttons':
      store.buttons = message.report ?? null
      scheduleEmit()
      break
    case 'typography':
      store.typography = Array.isArray(message.rows) ? message.rows : []
      scheduleEmit()
      break
    case 'components':
      store.components = Array.isArray(message.components) ? message.components : []
      scheduleEmit()
      requestPreviews()
      break
    case 'componentPreviews': {
      const map = { ...store.previews }
      for (const preview of Array.isArray(message.previews) ? message.previews : []) {
        if (!preview?.file) continue
        map[preview.file] = { variants: Array.isArray(preview.variants) ? preview.variants : [], shots: Object.keys(preview.shots ?? {}) }
      }
      store.previews = map
      scheduleEmit()
      break
    }
    case 'app': {
      const theme = message.prefs?.session?.theme ?? message.themes?.[0]?.name ?? DEFAULT_THEME
      const changed = theme !== store.theme || clean(message.project) !== clean(projectName()) || num(message.generation) !== num(store.generation)
      store.theme = theme
      store.generation = num(message.generation)
      if (clean(message.project) !== clean(store.project)) {
        store.project = clean(message.project)
        store.exceptions = loadExceptions()
      }
      scheduleEmit()
      if (changed && store.opened) {
        askPalette()
        void startRoles()
      }
      break
    }
    case 'edited':
      if (message.ok === false) {
        store.err = clean(message.reason ?? message.note ?? 'the change was not written')
      } else {
        store.err = ''
        store.rolesFor = ''
        if (store.opened) void startRoles()
      }
      scheduleEmit()
      break
    case 'routes':
      if (store.opened) void startRoles()
      break
  }
}

addEventListener('feega-message', (event) => onEngineMessage(event.detail))

addEventListener('message', (event) => {
  const data = event.data
  if (!data || typeof data !== 'object') return
  if (data.type === 'feega:palette:result') {
    const live = [...document.querySelectorAll('iframe[title="Live page"]')]
    if (!live.some((frame) => frame.contentWindow === event.source)) return
    store.palette = {
      document: Array.isArray(data.document) ? data.document : [],
      tokens: Array.isArray(data.tokens) ? data.tokens : [],
      fonts: Array.isArray(data.fonts) ? data.fonts : [],
      missing: Array.isArray(data.missing) ? data.missing : [],
      faces: Array.isArray(data.faces) ? data.faces : []
    }
    scheduleEmit()
  } else if (data.type === 'feega:source-map:ready') {
    const live = [...document.querySelectorAll('iframe[title="Live page"]')]
    if (live.some((frame) => frame.contentWindow === event.source)) setTimeout(askPalette, 120)
  }
})

addEventListener('feega-engine', () => {
  const linked = Boolean(globalThis.feegaEngine?.linked)
  if (linked === store.linked) return
  store.linked = linked
  if (linked) {
    store.project = clean(globalThis.feegaEngine?.name)
    store.exceptions = loadExceptions()
    if (store.opened) askAll()
  } else {
    stopRoles()
    resetLinked()
  }
  scheduleEmit()
})

