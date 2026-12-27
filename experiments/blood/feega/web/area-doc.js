export {}

const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const flag = (b) => (b ? '1' : '0')
const say = (rows) => { if (rows.length) globalThis.feegaSay?.('doc', rows) }
const raw = (kind) => ({ kind })

const style = document.createElement('style')
style.textContent = [
  '#access input, #access-overlay input { font-family: "Feega Layout", system-ui !important; }',
  '#access input[aria-label^="Heading "], #access-overlay input[aria-label^="Heading "] { font-weight: 600 !important; }',
  '#access input[aria-label="Heading 1"], #access-overlay input[aria-label="Heading 1"] { font-size: 28px !important; font-weight: 700 !important; }',
  '#access input[aria-label="Heading 2"], #access-overlay input[aria-label="Heading 2"] { font-size: 22px !important; }',
  '#access input[aria-label="Heading 3"], #access-overlay input[aria-label="Heading 3"] { font-size: 18px !important; }',
  '#access input[aria-label="Write something"], #access-overlay input[aria-label="Write something"] { font-size: 15px !important; }',
  '#access input[aria-label="Item"], #access-overlay input[aria-label="Item"] { font-size: 15px !important; }',
  '#access input[aria-label="Quote"], #access-overlay input[aria-label="Quote"] { font-size: 15px !important; }',
  '#access input[aria-label="code"], #access-overlay input[aria-label="code"] { font-size: 12.5px !important; font-family: ui-monospace, SFMono-Regular, Menlo, monospace !important; }'
].join('\n')
document.head.append(style)

const DATA_VIEW_PROMPT = `Feega is an editor for this project. Its CMS mode shows the project's pages and views of its data full screen, as collections on the left. A view is one JSON file at .feega/views/<name>.json. Feega runs it on this machine. Never write code or a secret into it.
{ "title": "Waitlist signups", "description": "optional", "source": { ... }, "show": { ... }, "mode": "read" }
- source.kind "postgres": { "urlEnv": "DATABASE_URL", "query": "select ..." }. urlEnv is the NAME of the variable that holds the connection string. Feega runs the query in a READ ONLY transaction and rejects anything but one SELECT.
- source.kind "http": { "url": "/api/stats" or "https://...", "headers": {}, "path": "data.items" }. A url starting with / is a route of the running dev server. Write secrets as placeholders, for example "apikey": "\${SUPABASE_ANON_KEY}", read from the variables of the project. Supabase works as Postgres through its connection string, or as http through its REST URL.
- source.kind "files": { "path": "content/posts", "format": "json" | "csv" | "markdown" | "ts", "at": "optional" }. A path is a file or a folder inside the repository. A ts file must hold plain data: a default export, or the export named in "at".
- show.shape "table" { columns?, sort?: "created_at desc" }, "cards" { title, subtitle?, body?, badge? }, "list" { title, subtitle? }, "number" { value?, label? }, "chart" { x, y, chart?: "line" | "bar" }. The names are column names of the rows.
- mode is "read" unless I ask for editing. Editing is only for postgres: "mode": "write" with "write": { "table": "...", "key": "id", "columns": ["published"], "types": { "seen": "date" } }. Only the listed columns can be edited. types is optional: "text", "number", "boolean" or "date", else Feega reads the type from the rows. Feega asks me to confirm every change.
- Optional "audience": "client" shows the view to clients of a shared session in CMS. Without it only the team sees the view.
- Optional "highlight": { "selector": "[data-id=\\"{value}\\"]", "column": "id" } lets me jump from a row to that element on the page with Show on page.

First, inspect this project: database and ORM, API routes, auth, content files. Then propose 2 or 3 useful views. Give one line of why for each. Stop and wait for my pick.`

const DATE = /^\d{4}-\d{2}-\d{2}([T ][\d:.]+Z?)?$/
const IMAGE_KEYS = /(image|cover|thumbnail|hero|poster|avatar|banner|photo)$/i
const LONG_KEYS = /^(description|summary|excerpt|abstract|bio|subtitle)$/i
const LONG_TEXT_CHARS = 120
const FENCE = /^(---[ \t]*\r?\n)((?:[\s\S]*?\r?\n)?)(---[ \t]*(?:\r?\n|$))/
const KEY_LINE = /^([A-Za-z_$][\w$ .-]*?|"[^"\n]*"|'[^'\n]*')[ \t]*:(?:[ \t]+(.*?))?[ \t]*\r?\n?$/
const NUMBER = /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i
const RESERVED = /^(true|false|null|~|yes|no|on|off)$/i
const SPECIAL_START = /^[-?:,[\]{}#&*!|>'"%@`]/
const FENCE_OPEN = /^[ \t]*(```|~~~)/
const HEADING = /^(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/
const RULE = /^[ \t]{0,3}((\*[ \t]*){3,}|(-[ \t]*){3,}|(_[ \t]*){3,})$/
const IMAGE = /^!\[([^\]]*)\]\(([^)]*)\)[ \t]*$/
const QUOTE = /^[ \t]{0,3}>/
const LIST_ITEM = /^[ \t]*([-*+]|\d+[.)])[ \t]+/
const LIST_MARKER = /^[ \t]*([-*+]|\d+[.)])[ \t]+/
const ESM = /^(import|export)\s/
const TAG_OPEN = /^<([A-Za-z][\w.:-]*)(\s|>|\/>|$)/
const EXPRESSION = /^\{/
const COMMENT_OPEN = /^<!--/
const TABLE_RULE = /^[ \t]*\|?[ \t]*:?-{2,}:?[ \t]*(\|[ \t]*:?-{2,}:?[ \t]*)*\|?[ \t]*$/
const LINK_DEFINITION = /^\[[^\]]+\]:\s/
const INDENTED = /^[ \t]+\S/
const QUOTE_MARKER = /^[ \t]{0,3}>[ \t]?/

const state = {
  linked: false,
  inited: false,
  routes: [],
  sets: [],
  views: [],
  screen: 'studio',
  set: '',
  query: '',
  sort: 0,
  entry: null,
  pending: new Map(),
  seq: 0,
  rawSend: null,
  wrapped: false
}

const isBlank = (line) => line.trim() === ''
const bare = (line) => line.replace(/\r?\n$/, '')

function tagDepth(line, name) {
  const escaped = name.replace(/[.]/g, '\\.')
  const opens = [...line.matchAll(new RegExp(`<${escaped}(?=[\\s>/])`, 'g'))].length
  const closes = [...line.matchAll(new RegExp(`</${escaped}\\s*>`, 'g'))].length
  const selfClosing = [...line.matchAll(new RegExp(`<${escaped}(?:\\s[^<>]*?)?/>`, 'g'))].length

  return opens - closes - selfClosing
}

function untilBlank(lines, from) {
  let at = from
  while (at < lines.length && !isBlank(lines[at])) at += 1
  return at
}

function untilClosed(lines, from, name) {
  let depth = 0
  let at = from
  while (at < lines.length) {
    depth += tagDepth(lines[at], name)
    at += 1
    if (depth <= 0 && (at >= lines.length || isBlank(lines[at]))) return at
  }
  return at
}

function untilComment(lines, from) {
  let at = from
  while (at < lines.length && !lines[at].includes('-->')) at += 1
  return Math.min(at + 1, lines.length)
}

function listEnd(lines, from) {
  let at = from + 1
  while (at < lines.length) {
    if (!isBlank(lines[at])) {
      if (!LIST_ITEM.test(lines[at]) && !INDENTED.test(lines[at])) break
      at += 1
      continue
    }
    const next = lines.slice(at).findIndex((line) => !isBlank(line))
    if (next < 0 || (!(LIST_ITEM.test(lines[at + next]) && lines[at + next].match(/^[ \t]*/)[0].length > 0) && !(INDENTED.test(lines[at + next]) && !LIST_ITEM.test(lines[at + next])))) break
    at += next
  }
  return at
}

function fenceEnd(lines, from) {
  const marker = FENCE_OPEN.exec(lines[from])[1]
  let at = from + 1
  while (at < lines.length && !lines[at].trimStart().startsWith(marker)) at += 1
  return Math.min(at + 1, lines.length)
}

const starts = (line, next) => HEADING.test(bare(line)) || FENCE_OPEN.test(line) || QUOTE.test(line) || LIST_ITEM.test(line) || RULE.test(bare(line)) || (line.includes('|') && next !== undefined && TABLE_RULE.test(bare(next)))

function kindOf(lines, at) {
  const line = lines[at]
  const text = bare(line)
  const next = lines[at + 1]
  if (FENCE_OPEN.test(line)) return { kind: 'code', end: fenceEnd(lines, at) }
  const heading = HEADING.exec(text)
  if (heading) return { kind: 'heading', end: at + 1, level: heading[1].length }
  if (RULE.test(text)) return { kind: 'rule', end: at + 1 }
  if (IMAGE.test(text)) return { kind: 'image', end: at + 1 }
  if (COMMENT_OPEN.test(text)) return { kind: 'locked', end: untilComment(lines, at) }
  const tag = TAG_OPEN.exec(text)
  if (tag) return { kind: 'locked', end: untilClosed(lines, at, tag[1]) }
  if (ESM.test(text) || EXPRESSION.test(text) || LINK_DEFINITION.test(text) || (text.includes('|') && next !== undefined && TABLE_RULE.test(bare(next)))) return { kind: 'locked', end: untilBlank(lines, at) }
  if (QUOTE.test(line)) {
    let end = at + 1
    while (end < lines.length && (!isBlank(lines[end]) && !starts(lines[end], lines[end + 1]) || QUOTE.test(lines[end]))) end += 1
    return { kind: 'quote', end }
  }
  if (LIST_ITEM.test(line)) return { kind: 'list', end: listEnd(lines, at) }
  let end = at + 1
  while (end < lines.length && !isBlank(lines[end]) && !starts(lines[end], lines[end + 1]) && !TAG_OPEN.test(bare(lines[end]))) end += 1
  return { kind: 'paragraph', end }
}

function blocksOf(body) {
  const lines = body.split(/(?<=\n)/).filter((line) => line !== '')
  const blocks = []
  let lead = ''
  let at = 0
  while (at < lines.length) {
    if (isBlank(lines[at])) {
      const from = at
      while (at < lines.length && isBlank(lines[at])) at += 1
      const gap = lines.slice(from, at).join('')
      if (blocks.length === 0) lead += gap
      else blocks[blocks.length - 1].gap += gap
      continue
    }
    const found = kindOf(lines, at)
    const source = lines.slice(at, found.end).join('')
    const trailing = /(\r?\n)$/.exec(source)?.[1] ?? ''
    const block = { kind: found.kind, source: source.slice(0, source.length - trailing.length), gap: trailing }
    if (found.level !== undefined) block.level = found.level
    blocks.push(block)
    at = found.end
  }
  return { lead, blocks }
}

const joinBlocks = ({ lead, blocks }) => lead + blocks.map((block) => block.source + block.gap).join('')

const textOf = (block) => {
  if (block.kind === 'heading') return HEADING.exec(block.source)?.[2] ?? block.source
  if (block.kind === 'quote') return block.source.split('\n').map((line) => line.replace(QUOTE_MARKER, '')).join('\n')
  if (block.kind === 'list') return block.source.split('\n').map((line) => line.replace(LIST_MARKER, '')).join('\n')
  return block.source
}

function withText(block, text) {
  if (block.kind === 'heading') return { ...block, source: `${'#'.repeat(block.level ?? 1)} ${text}` }
  if (block.kind === 'quote') return { ...block, source: text.split('\n').map((line) => `> ${line}`).join('\n') }
  if (block.kind === 'list') {
    const lines = block.source.split('\n')
    return { ...block, source: text.split('\n').map((line, at) => `${lines[at]?.match(LIST_MARKER)?.[0] ?? '- '}${line}`).join('\n') }
  }
  return { ...block, source: text }
}

const CONVERTIBLE = new Set(['paragraph', 'heading', 'list', 'quote'])

function withKind(block, kind, level = 2) {
  if (!CONVERTIBLE.has(block.kind) || !CONVERTIBLE.has(kind)) return block
  const lines = textOf(block).split('\n').map((line) => (block.kind === 'list' ? line.replace(LIST_MARKER, '') : line))
  const sources = {
    paragraph: lines.join('\n'),
    heading: `${'#'.repeat(level)} ${lines.join(' ')}`,
    list: lines.map((line) => `- ${line}`).join('\n'),
    quote: lines.map((line) => `> ${line}`).join('\n')
  }
  const out = { kind, source: sources[kind], gap: block.gap }
  if (kind === 'heading') out.level = level
  return out
}

const inlineOf = (text) => String(text ?? '')
  .replace(/`([^`]*)`/g, '$1')
  .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/\*\*([^*]+)\*\*/g, '$1')
  .replace(/__([^_]+)__/g, '$1')
  .replace(/\*([^*]+)\*/g, '$1')
  .replace(/_([^_]+)_/g, '$1')

function splitDoc(text) {
  const found = FENCE.exec(text)
  return found ? { open: found[1], head: found[2], close: found[3], body: text.slice(found[0].length), has: true } : { open: '', head: '', close: '', body: text, has: false }
}

const eolOf = (text) => (text.includes('\r\n') ? '\r\n' : '\n')

function itemsOf(head) {
  const items = []
  for (const line of head.split(/(?<=\n)/).filter((one) => one !== '')) {
    const key = KEY_LINE.exec(line)
    const last = items[items.length - 1]
    if (key) {
      items.push({ key: key[1].replace(/^["']|["']$/g, ''), lines: [line] })
      continue
    }
    const standalone = /^\s*(#.*)?\r?\n?$/.test(line) && !/^[ \t]/.test(line)
    if (standalone || !last || last.key === null) {
      items.push({ key: null, lines: [line] })
      continue
    }
    last.lines.push(line)
  }
  return items
}

const restOf = (item) => (KEY_LINE.exec(item.lines[0])?.[2] ?? '').trim()

function unquote(rawText) {
  if (rawText.startsWith('"') && rawText.endsWith('"') && rawText.length >= 2) return { text: rawText.slice(1, -1).replace(/\\(["\\nt])/g, (_, c) => (c === 'n' ? '\n' : c === 't' ? '\t' : c)), quoted: true }
  if (rawText.startsWith("'") && rawText.endsWith("'") && rawText.length >= 2) return { text: rawText.slice(1, -1).replace(/''/g, "'"), quoted: true }
  return { text: rawText.replace(/\s+#.*$/, ''), quoted: false }
}

function scalarOf(rawText) {
  const { text, quoted } = unquote(rawText.trim())
  if (quoted) return text
  if (text === '' || text === '~' || text === 'null') return null
  if (text === 'true' || text === 'false') return text === 'true'
  return NUMBER.test(text) ? Number(text) : text
}

function flowItems(rawText) {
  const inner = rawText.trim().replace(/^\[/, '').replace(/\]$/, '')
  const out = []
  let current = ''
  let quote = ''
  for (const char of inner) {
    if (quote) {
      current += char
      quote = char === quote ? '' : char
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      current += char
      continue
    }
    if (char === ',') {
      out.push(current)
      current = ''
      continue
    }
    current += char
  }
  out.push(current)
  return out.map((one) => one.trim()).filter((one) => one !== '').map((one) => unquote(one).text)
}

function valueOf(item) {
  const rest = restOf(item)
  if (rest.startsWith('[')) return flowItems(rest)
  if (rest === '' && item.lines.length > 1) {
    const lines = item.lines.slice(1)
    if (lines.some((line) => /^\s*-\s/.test(line))) return lines.filter((line) => /^\s*-\s/.test(line)).map((line) => scalarOf(line.replace(/^\s*-\s+/, '')))
    if (rest.startsWith('|') || rest.startsWith('>')) return lines.map((line) => line.replace(/\r?\n$/, '').trim()).join(rest.startsWith('|') ? '\n' : ' ')
    return lines.map((line) => line.replace(/\r?\n$/, '')).join('\n')
  }
  return scalarOf(rest)
}

const fieldsOf = (text) => {
  const parts = splitDoc(text)
  if (!parts.has) return {}
  return Object.fromEntries(itemsOf(parts.head).filter((item) => item.key !== null).map((item) => [item.key, valueOf(item)]))
}

const bodyOf = (text) => (splitDoc(text).has ? splitDoc(text).body : text)
const withBody = (text, body) => {
  const parts = splitDoc(text)
  return parts.has ? parts.open + parts.head + parts.close + body : body
}

const needsQuote = (text) => text === '' || /^\s|\s$/.test(text) || RESERVED.test(text) || NUMBER.test(text) || SPECIAL_START.test(text) || /:(\s|$)|\s#|\n/.test(text)

function scalarText(value) {
  if (value === null) return 'null'
  if (typeof value !== 'string') return String(value)
  if (needsQuote(value)) return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`
  return value
}

function linesOf(key, value, eol) {
  if (Array.isArray(value)) {
    if (value.length === 0) return [`${key}: []${eol}`]
    return [`${key}:${eol}`, ...value.map((one) => `  - ${scalarText(one)}${eol}`)]
  }
  return [`${key}: ${scalarText(value)}${eol}`]
}

function setField(text, key, value) {
  const eol = eolOf(text)
  const parts = splitDoc(text)
  if (!parts.has) return `---${eol}${linesOf(key, value, eol).join('')}---${eol}${eol}${text}`
  const items = itemsOf(parts.head)
  const at = items.findIndex((item) => item.key === key)
  const fresh = linesOf(key, value, eol)
  if (at >= 0) items[at] = { key, lines: fresh }
  else {
    const tail = items[items.length - 1]
    if (tail && !/\n$/.test(tail.lines[tail.lines.length - 1])) tail.lines[tail.lines.length - 1] += eol
    items.push({ key, lines: fresh })
  }
  return parts.open + items.flatMap((item) => item.lines).join('') + parts.close + parts.body
}

function typeOf(key, value) {
  if (value === null || typeof value === 'object' && value !== null && !Array.isArray(value)) return null
  if (typeof value === 'boolean') return 'boolean'
  if (typeof value === 'number') return 'number'
  if (Array.isArray(value)) return 'tags'
  if (DATE.test(value)) return 'date'
  if (IMAGE_KEYS.test(key)) return 'image'
  return LONG_KEYS.test(key) || value.length > LONG_TEXT_CHARS || value.includes('\n') ? 'longtext' : 'text'
}

function inferFields(documents) {
  const seen = new Map()
  for (const text of documents) {
    for (const [key, value] of Object.entries(fieldsOf(text))) {
      const type = typeOf(key, value)
      const known = seen.get(key)
      if (type && !known) seen.set(key, { type, count: 1 })
      if (type && known) known.count += 1
    }
  }
  return [...seen].map(([key, { type, count }]) => ({ key, type, required: count === documents.length }))
}

function fieldsFor(set, text) {
  const known = new Set((set.fields ?? []).map((field) => field.key))
  const extra = inferFields([text]).filter((field) => !known.has(field.key))
  const fields = [...(set.fields ?? []), ...extra].map((field) => ({ ...field }))
  const values = fieldsOf(text)
  return fields.map((field) => (Array.isArray(values[field.key]) && typeof values[field.key][0] === 'object' ? { ...field, type: 'rows' } : field))
}

const labelOf = (field) => field.key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').replace(/^./, (c) => c.toUpperCase())

const displayValue = (value) => {
  if (Array.isArray(value)) return value.join(', ')
  if (value === null || value === undefined) return ''
  return String(value)
}

function draftControl(set, text) {
  const values = fieldsOf(text)
  const declared = (set.fields ?? []).some((field) => field.key === 'draft' && field.type === 'boolean')
  if (declared || typeof values.draft === 'boolean') return { key: 'draft', inverted: false, on: values.draft === true }
  return typeof values.published === 'boolean' ? { key: 'published', inverted: true, on: values.published === false } : null
}

const FIRST_LOCALE = (set) => set.locales?.[0]?.code ?? null
const entriesIn = (set) => (set.locales?.length ? set.entries.filter((entry) => entry.locale === FIRST_LOCALE(set)) : set.entries)
const countOf = (set) => entriesIn(set).length
const draftEntries = (set) => entriesIn(set).filter((entry) => entry.draft === true).length

const ORDERS = {
  0: (a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title),
  1: (a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title),
  2: (a, b) => a.title.localeCompare(b.title)
}

function shown(set, query, order) {
  const needle = String(query ?? '').trim().toLowerCase()
  const found = needle ? entriesIn(set).filter((entry) => `${entry.title} ${entry.slug}`.toLowerCase().includes(needle)) : entriesIn(set)
  return [...found].sort(ORDERS[order] ?? ORDERS[0])
}

const setOf = (id) => state.sets.find((one) => one.id === id) ?? null

function findEntry(path) {
  for (const set of state.sets) {
    const found = (set.entries ?? []).find((one) => one.path === path)
    if (found) return { ...found, set: set.id }
  }
  return null
}

function pageTitle(route) {
  const segments = String(route ?? '').replace(/\.html$/, '').split('/').filter(Boolean)
  const last = segments[segments.length - 1]
  if (!last) return 'Home'
  const words = (segment) => {
    const text = segment.replace(/[-_]+/g, ' ').trim()
    return text.charAt(0).toUpperCase() + text.slice(1)
  }
  if (!/^\[.*\]$/.test(last)) return words(last)
  const parent = segments[segments.length - 2]
  return parent ? `${words(parent)} page` : 'Page'
}

function blockRows(blocks) {
  const rows = []
  blocks.forEach((block, idx) => {
    const add = (line, kind, level, text, shownText) => rows.push(`block\t${idx}\t${line}\t${kind}\t${level}\t${clean(text)}\t${clean(shownText ?? text)}`)
    if (block.kind === 'heading') {
      const text = textOf(block)
      add(0, 'heading', block.level ?? 1, text, inlineOf(text))
      return
    }
    if (block.kind === 'paragraph') {
      block.source.split('\n').forEach((line, at) => add(at, 'paragraph', 0, line, inlineOf(line)))
      return
    }
    if (block.kind === 'quote') {
      block.source.split('\n').forEach((line, at) => {
        const text = line.replace(QUOTE_MARKER, '')
        add(at, 'quote', 0, text, inlineOf(text))
      })
      return
    }
    if (block.kind === 'list') {
      block.source.split('\n').forEach((line, at) => {
        const found = LIST_MARKER.exec(line)
        const text = found ? line.slice(found[0].length) : line
        add(at, 'list', found && /\d/.test(found[1]) ? 1 : 0, text, inlineOf(text))
      })
      return
    }
    if (block.kind === 'code') {
      const lines = block.source.split('\n')
      const closed = lines.length > 1 && FENCE_OPEN.test(lines[lines.length - 1].trimStart())
      add(0, 'fence', 0, lines[0], lines[0])
      const last = closed ? lines.length - 1 : lines.length
      for (let at = 1; at < last; at += 1) add(at, 'code', 0, lines[at], lines[at])
      if (last <= 1) add(1, 'code', 0, '', '')
      return
    }
    if (block.kind === 'image') {
      const [, alt, src] = IMAGE.exec(block.source) ?? ['', '', '']
      add(0, 'img_alt', 0, alt, alt)
      add(1, 'img_src', 0, src, src)
      return
    }
    if (block.kind === 'rule') {
      add(0, 'rule', 0, '', '')
      return
    }
    add(0, 'locked', 0, block.source, block.source)
  })
  return rows
}

function emitView() {
  const rows = [`link\t${flag(state.linked)}`]
  rows.push(`pages\t${state.routes.length}`)
  for (const route of state.routes) rows.push(`page\t${clean(route.route)}\t${clean(pageTitle(route.route))}\t${flag(route.dynamic)}`)
  rows.push(`sets\t${state.sets.length}`)
  for (const set of state.sets) rows.push(`set\t${clean(set.id)}\t${clean(set.name)}\t${countOf(set)}`)
  rows.push(`views\t${state.views.length}`)
  for (const view of state.views) rows.push(`view\t${clean(view.id)}\t${clean(view.title ?? view.name ?? view.id)}`)
  const set = setOf(state.set)
  if (state.screen === 'collection' && set) {
    rows.push('screen\tcollection')
    rows.push(`setmeta\t${clean(set.id)}\t${clean(set.name)}\t${countOf(set)}\t${draftEntries(set)}`)
    const list = shown(set, state.query, state.sort)
    rows.push(`entries\t${list.length}`)
    for (const entry of list) rows.push(`entry\t${clean(entry.path)}\t${clean(entry.slug)}\t${clean(entry.title)}\t${clean(entry.date)}\t${flag(entry.draft)}`)
    say(rows)
      return
  }
  if (state.screen === 'entry' && set && state.entry) {
    const entry = state.entry
    rows.push('screen\tentry')
    const draft = entry.loaded ? draftControl(set, entry.text) : null
    const status = entry.failed ? 'error' : entry.loaded ? 'ready' : 'loading'
    rows.push(`entrymeta\t${clean(entry.path)}\t${clean(entry.slug)}\t${clean(entry.title)}\t${clean(set.id)}\t${clean(set.name)}\t${clean(entry.loaded ? entry.saving : 'loading')}\t${clean(entry.problem)}\t${flag(draft ? draft.on : false)}\t${flag(draft !== null)}\t${status}\t${clean(entry.failed)}`)
    if (entry.loaded) {
      const values = fieldsOf(entry.text)
      const fields = fieldsFor(set, entry.text).filter((field) => field.key !== (draft?.key ?? ''))
      rows.push(`fields\t${fields.length}`)
      for (const field of fields) rows.push(`field\t${clean(field.key)}\t${clean(labelOf(field))}\t${clean(field.type)}\t${flag(field.required)}\t${clean(displayValue(values[field.key]))}`)
      const blocks = entry.body?.blocks ?? blocksOf(bodyOf(entry.text)).blocks
      const brows = blockRows(blocks)
      rows.push(`blocks\t${brows.length}`)
      rows.push(...brows)
    } else {
      rows.push('fields\t0')
      rows.push('blocks\t0')
    }
    say(rows)
      return
  }
  rows.push('screen\tstudio')
  say(rows)
}

function emitSaved() {
  const entry = state.entry
  if (!entry) return
  const label = entry.saving === 'pending' ? 'saving' : entry.saving === 'saved' ? 'saved' : entry.saving === 'failed' ? 'failed' : 'idle'
  say([`saved\t${label}\t${clean(entry.problem)}`])
}

function flush() {
  const entry = state.entry
  if (!entry || !entry.loaded) return
  clearTimeout(entry.timer)
  entry.timer = undefined
  if (!entry.dirty) return
  const mine = ++entry.latest
  entry.dirty = false
  const id = ++state.seq
  state.pending.set(id, { op: 'write', mine })
  globalThis.feegaSend?.(JSON.stringify({ kind: 'entry', id, ask: { op: 'write', path: entry.path, text: entry.text } }))
}

function touch() {
  const entry = state.entry
  if (!entry) return
  entry.dirty = true
  entry.saving = 'pending'
  entry.problem = ''
  clearTimeout(entry.timer)
  entry.timer = setTimeout(flush, 500)
  emitSaved()
}

function syncText() {
  const entry = state.entry
  if (!entry || !entry.body) return
  entry.text = withBody(entry.text, joinBlocks(entry.body))
}

function openEntry(path) {
  const found = findEntry(path)
  if (state.entry && state.entry.path !== path) flush()
  const entry = { path, slug: found?.slug ?? path.split('/').pop()?.replace(/\.\w+$/, '') ?? path, title: found?.title ?? path, text: '', body: null, loaded: false, failed: '', saving: 'idle', problem: '', dirty: false, timer: undefined, latest: 0 }
  state.entry = entry
  state.screen = 'entry'
  emitView()
  readEntry()
}

function readEntry() {
  const entry = state.entry
  if (!entry) return
  entry.failed = ''
  const id = ++state.seq
  state.pending.set(id, { op: 'read', path: entry.path })
  globalThis.feegaSend?.(JSON.stringify({ kind: 'entry', id, ask: { op: 'read', path: entry.path } }))
}

function setFieldValue(key, rawValue) {
  const entry = state.entry
  if (!entry || !entry.loaded) return
  const set = setOf(state.set)
  if (!set) return
  const field = fieldsFor(set, entry.text).find((one) => one.key === key)
  let value = rawValue
  if (field?.type === 'tags') value = rawValue.split(',').map((one) => one.trim()).filter((one) => one !== '')
  else if (field?.type === 'number') value = rawValue.trim() !== '' && Number.isFinite(Number(rawValue)) ? Number(rawValue) : rawValue
  else if (field?.type === 'boolean') value = rawValue === 'true'
  entry.text = setField(entry.text, key, value)
  touch()
}

function setLine(idx, line, text) {
  const entry = state.entry
  if (!entry || !entry.loaded) return
  const block = entry.body?.blocks[Number(idx)]
  if (!block) return
  const at = Number(line)
  if (block.kind === 'heading') {
    block.source = `${'#'.repeat(block.level ?? 1)} ${text}`
  } else if (block.kind === 'paragraph') {
    const lines = block.source.split('\n')
    lines[at] = text
    block.source = lines.join('\n')
  } else if (block.kind === 'quote') {
    const lines = block.source.split('\n')
    lines[at] = `> ${text}`
    block.source = lines.join('\n')
  } else if (block.kind === 'list') {
    const lines = block.source.split('\n')
    const marker = lines[at]?.match(LIST_MARKER)?.[0] ?? '- '
    lines[at] = `${marker}${text}`
    block.source = lines.join('\n')
  } else if (block.kind === 'code') {
    const lines = block.source.split('\n')
    const closed = lines.length > 1 && FENCE_OPEN.test(lines[lines.length - 1].trimStart())
    const last = closed ? lines.length - 1 : lines.length
    if (at > 0 && at < last) lines[at] = text
    else if (at >= last) lines.splice(closed ? lines.length - 1 : lines.length, 0, text)
    block.source = lines.join('\n')
  } else if (block.kind === 'image') {
    const [, alt, src] = IMAGE.exec(block.source) ?? ['', '', '']
    block.source = `![${at === 0 ? text : alt}](${at === 1 ? text : src})`
  }
  syncText()
  touch()
}

function wrapMark(idx, mark) {
  const entry = state.entry
  if (!entry || !entry.loaded) return
  const block = entry.body?.blocks[Number(idx)]
  if (!block || !CONVERTIBLE.has(block.kind)) return
  const text = textOf(block)
  const pairs = { bold: ['**', '**'], italic: ['*', '*'], code: ['`', '`'] }
  let next = text
  if (mark === 'link') next = /^\[([^\]]*)\]\([^)]*\)$/.test(text) ? text.replace(/^\[([^\]]*)\]\([^)]*\)$/, '$1') : `[${text}](https://)`
  else {
    const [open, close] = pairs[mark] ?? ['', '']
    next = open && text.startsWith(open) && text.endsWith(close) && text.length > open.length + close.length ? text.slice(open.length, -close.length) : `${open}${text}${close}`
  }
  entry.body.blocks[Number(idx)] = withText(block, next)
  syncText()
  touch()
  emitView()
}

function convertBlock(idx, kind, level) {
  const entry = state.entry
  if (!entry || !entry.loaded) return
  const block = entry.body?.blocks[Number(idx)]
  if (!block) return
  entry.body.blocks[Number(idx)] = withKind(block, kind, level || 2)
  syncText()
  touch()
  emitView()
}

function moveBlock(idx, step) {
  const entry = state.entry
  if (!entry || !entry.loaded) return
  const blocks = entry.body?.blocks
  if (!blocks) return
  const at = Number(idx)
  const to = at + Number(step)
  if (to < 0 || to >= blocks.length) return
  const a = blocks[at]
  const b = blocks[to]
  blocks[at] = { ...b, gap: a.gap }
  blocks[to] = { ...a, gap: b.gap }
  syncText()
  touch()
  emitView()
}

function removeBlock(idx) {
  const entry = state.entry
  if (!entry || !entry.loaded) return
  const blocks = entry.body?.blocks
  if (!blocks) return
  const at = Number(idx)
  if (at < 0 || at >= blocks.length) return
  const row = blocks[at]
  if (at === blocks.length - 1 && at > 0) blocks[at - 1].gap = row.gap
  blocks.splice(at, 1)
  syncText()
  touch()
  emitView()
}

const NEW_BLOCKS = {
  text: () => ({ kind: 'paragraph', source: '', gap: '\n\n' }),
  heading: () => ({ kind: 'heading', source: '## ', gap: '\n\n', level: 2 }),
  list: () => ({ kind: 'list', source: '- ', gap: '\n\n' }),
  quote: () => ({ kind: 'quote', source: '> ', gap: '\n\n' }),
  code: () => ({ kind: 'code', source: '```\n```', gap: '\n\n' }),
  image: () => ({ kind: 'image', source: '![](https://)', gap: '\n\n' })
}

function addBlock(after, kind) {
  const entry = state.entry
  if (!entry || !entry.loaded) return
  const blocks = entry.body?.blocks
  if (!blocks) return
  const make = NEW_BLOCKS[kind] ?? NEW_BLOCKS.text
  const at = Number(after) >= 0 && Number(after) < blocks.length ? Number(after) + 1 : blocks.length
  const row = make()
  const before = blocks[at - 1]
  const last = at === blocks.length
  if (before && last) {
    row.gap = before.gap
    before.gap = '\n\n'
  } else if (before) {
    before.gap = before.gap.split('\n').length > 2 ? before.gap : '\n\n'
  }
  blocks.splice(at, 0, row)
  syncText()
  touch()
  emitView()
}

function createEntry(collection, title) {
  const name = String(title ?? '').trim()
  if (!name) return
  const id = ++state.seq
  state.pending.set(id, { op: 'create', collection, title: name })
  globalThis.feegaSend?.(JSON.stringify({ kind: 'entry', id, ask: { op: 'create', collection, title: name } }))
}

function deleteEntry() {
  const entry = state.entry
  if (!entry) return
  clearTimeout(entry.timer)
  entry.timer = undefined
  entry.dirty = false
  const id = ++state.seq
  state.pending.set(id, { op: 'remove', path: entry.path })
  globalThis.feegaSend?.(JSON.stringify({ kind: 'entry', id, ask: { op: 'remove', path: entry.path } }))
}

function reply(message) {
  const pending = state.pending.get(message.id)
  if (!pending) return
  state.pending.delete(message.id)
  const entry = state.entry
  if (pending.op === 'read') {
    if (!entry || entry.path !== pending.path) return
    if (!message.ok) {
      entry.failed = message.reason || 'The editor did not answer'
      entry.loaded = false
      emitView()
      return
    }
    entry.text = message.text ?? ''
    entry.body = blocksOf(bodyOf(entry.text))
    entry.loaded = true
    entry.failed = ''
    entry.saving = 'idle'
    emitView()
    return
  }
  if (pending.op === 'write') {
    if (!entry || !entry.loaded) return
    if (pending.mine !== entry.latest) return
    if (message.ok) {
      entry.saving = entry.dirty ? 'pending' : 'saved'
      entry.problem = ''
      if (!entry.dirty) globalThis.feegaSend?.(JSON.stringify({ kind: 'collections-list' }))
    } else {
      entry.saving = 'failed'
      entry.problem = message.reason || 'Not saved'
      entry.dirty = true
      entry.timer = setTimeout(flush, 3000)
    }
    emitSaved()
    return
  }
  if (pending.op === 'create') {
    globalThis.feegaSend?.(JSON.stringify({ kind: 'collections-list' }))
    if (!message.ok) {
      say([`problem\t${clean(message.reason || 'Could not create the entry')}`])
      emitView()
      return
    }
    state.set = pending.collection
    state.screen = 'entry'
    const path = message.path ?? ''
    const made = { path, slug: path.split('/').pop()?.replace(/\.\w+$/, '') ?? path, title: pending.title, text: message.text ?? '', body: blocksOf(bodyOf(message.text ?? '')), loaded: true, failed: '', saving: 'idle', problem: '', dirty: false, timer: undefined, latest: 0 }
    state.entry = made
    emitView()
    return
  }
  if (pending.op === 'remove') {
    if (!message.ok) {
      if (entry) {
        entry.problem = message.reason || 'Could not delete the entry'
        entry.saving = 'failed'
        emitSaved()
      }
      return
    }
    state.entry = null
    state.screen = 'collection'
    globalThis.feegaSend?.(JSON.stringify({ kind: 'collections-list' }))
    emitView()
  }
}

function act(m) {
  const op = m.op
  if (op === 'set') {
    state.set = m.id
    state.screen = 'collection'
    state.query = ''
    state.sort = 0
    state.entry = null
    emitView()
    return
  }
  if (op === 'home') {
    flush()
    state.screen = 'studio'
    state.set = ''
    state.entry = null
    emitView()
    return
  }
  if (op === 'open') {
    openEntry(m.path)
    return
  }
  if (op === 'back') {
    flush()
    state.screen = 'collection'
    state.entry = null
    globalThis.feegaSend?.(JSON.stringify({ kind: 'collections-list' }))
    emitView()
    return
  }
  if (op === 'query') {
    state.query = m.value
    emitView()
    return
  }
  if (op === 'sort') {
    state.sort = Number(m.idx) || 0
    emitView()
    return
  }
  if (op === 'field') {
    setFieldValue(m.key, m.value)
    return
  }
  if (op === 'draft') {
    const entry = state.entry
    const set = setOf(state.set)
    if (!entry || !set || !entry.loaded) return
    const control = draftControl(set, entry.text)
    if (!control) return
    const on = Boolean(Number(m.idx))
    entry.text = setField(entry.text, control.key, control.inverted ? !on : on)
    touch()
    say([`draft\t${flag(on)}`])
    return
  }
  if (op === 'line') {
    setLine(m.idx, m.line, m.value)
    return
  }
  if (op === 'wrap') {
    wrapMark(m.idx, m.key)
    return
  }
  if (op === 'convert') {
    convertBlock(m.idx, m.key, Number(m.level) || 2)
    return
  }
  if (op === 'move') {
    moveBlock(m.idx, Number(m.line))
    return
  }
  if (op === 'remove-block') {
    removeBlock(m.idx)
    return
  }
  if (op === 'add') {
    addBlock(m.idx, m.key)
    return
  }
  if (op === 'new') {
    createEntry(m.key, m.value)
    return
  }
  if (op === 'delete') {
    deleteEntry()
    return
  }
  if (op === 'flush') {
    flush()
    return
  }
  if (op === 'retry') {
    const entry = state.entry
    if (!entry) return
    entry.failed = ''
    entry.loaded = false
    emitView()
    readEntry()
    return
  }
  if (op === 'list') {
    globalThis.feegaSend?.(JSON.stringify({ kind: 'collections-list' }))
    return
  }
  if (op === 'copy-prompt') {
    state.rawSend?.(JSON.stringify({ kind: 'copy', text: DATA_VIEW_PROMPT }))
    say(['copied\t1'])
    return
  }
  if (op === 'close') {
    flush()
    return
  }
}

function wrapSend() {
  if (state.wrapped || !globalThis.feegaSend) return
  state.rawSend = globalThis.feegaSend
  globalThis.feegaSend = (json) => {
    let message
    try {
      message = JSON.parse(json)
    } catch {
      return state.rawSend(json)
    }
    if (message && message.kind === 'doc') return act(message)
    return state.rawSend(json)
  }
  state.wrapped = true
}

function ask() {
  globalThis.feegaSend?.(JSON.stringify({ kind: 'routes' }))
  globalThis.feegaSend?.(JSON.stringify({ kind: 'collections-list' }))
  if (state.views.length === 0) globalThis.feegaSend?.(JSON.stringify({ kind: 'data' }))
}

function hear(message) {
  if (!message || typeof message !== 'object') return
  if (message.kind === 'app') {
    ask()
    return
  }
  if (message.kind === 'routes') {
    const seen = new Set()
    state.routes = []
    for (const row of Array.isArray(message.routes) ? message.routes : []) {
      if (!row || typeof row.route !== 'string' || seen.has(row.route)) continue
      seen.add(row.route)
      state.routes.push({ route: row.route, dynamic: Boolean(row.dynamic) })
    }
    emitView()
    return
  }
  if (message.kind === 'collections') {
    state.sets = Array.isArray(message.collections) ? message.collections : []
    if (state.screen !== 'studio' && !setOf(state.set)) {
      state.screen = 'studio'
      state.set = ''
      state.entry = null
    }
    emitView()
    return
  }
  if (message.kind === 'data-list') {
    state.views = Array.isArray(message.views) ? message.views : []
    emitView()
    return
  }
  if (message.kind === 'entry-reply') {
    reply(message)
    return
  }
  if (message.kind === 'files-changed') {
    const files = Array.isArray(message.files) ? message.files : []
    if (!files.some((file) => /\.(md|mdx|markdown)$/i.test(file))) return
    globalThis.feegaSend?.(JSON.stringify({ kind: 'collections-list' }))
  }
}

addEventListener('feega-message', (event) => hear(event.detail))

addEventListener('feega-engine', () => {
  wrapSend()
  const up = Boolean(globalThis.feegaEngine?.linked)
  if (up !== state.linked) {
    state.linked = up
    state.inited = false
    state.pending.clear()
    if (!up) {
      state.sets = []
      state.views = []
      state.routes = []
      state.entry = null
      state.screen = 'studio'
    }
    emitView()
  }
  if (up && !state.inited) {
    state.inited = true
    ask()
  }
})
