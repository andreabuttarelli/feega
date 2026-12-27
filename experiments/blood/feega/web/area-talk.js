export {}

const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const flag = (b) => (b ? '1' : '0')
const num = (n) => (typeof n === 'number' && Number.isFinite(n) ? String(n) : '0')

let linked = false
let inited = false
let openedChat = null
let currentChat = null
let reqN = 0
let rawSend = null
let wrapped = false
const mineReq = new Set()

const emit = (rows) => {
  if (rows.length > 0 && globalThis.feegaSay) globalThis.feegaSay('talk', rows)
}

const chipOf = (ctx) => {
  if (!ctx) return null
  const proposal = /^Proposal: (.+)$/m.exec(ctx)
  if (proposal) return { name: 'Proposal', place: proposal[1] }
  const board = /^Board: (.+) \(.+\)$/m.exec(ctx)
  if (board) return { name: 'Board', place: board[1] }
  const many = /^Feega selection: (\d+ elements)/.exec(ctx)
  if (many) return { name: many[1], place: '' }
  const source = /^source: (.+?):(\d+):\d+$/m.exec(ctx)
  const selector = /^selector: (.+)$/m.exec(ctx)
  if (source) {
    const tag = (selector?.[1]?.split('.')[0]) ?? ''
    const names = { h1: 'Heading 1', h2: 'Heading 2', h3: 'Heading 3', h4: 'Heading 4', h5: 'Heading 5', h6: 'Heading 6', p: 'Paragraph', span: 'Text', button: 'Button', a: 'Link', img: 'Image', svg: 'Icon', ul: 'List', ol: 'List', li: 'List item', nav: 'Navigation' }
    return { name: names[tag] ?? 'Element', place: `${source[1].split('/').pop()}:${source[2]}` }
  }
  const focused = /^focused component: (.+?) \((.+?):(\d+):\d+\)$/m.exec(ctx)
  if (focused) return { name: focused[1], place: `${focused[2].split('/').pop()}:${focused[3]}` }
  const route = /^page: (.+)$/m.exec(ctx)
  if (route) return { name: 'Page', place: route[1] }
  return null
}

const splitPaste = (text) => {
  const pasted = []
  const re = /<<<pasted-text lines=(\d+) kind=(text|code)>>>\n([\s\S]*?)\n<<<end-pasted-text>>>/g
  const words = String(text ?? '').replace(re, (_, lines, kind, body) => {
    const all = body.split('\n')
    const first = (all.find((line) => line.trim()) ?? '').trim().slice(0, 60)
    pasted.push({ first, lines: Number(lines) || all.length, kind })
    return ''
  }).trim()
  return { words, pasted }
}

const pathsOf = (tool) => (tool?.diffs ?? []).map((diff) => clean(diff.path)).filter(Boolean).join(' | ')

const toolRow = (tool) => `item\ttool\t${clean(tool.id)}\t${clean(tool.title)}\t${clean(tool.kind)}\t${clean(tool.status)}\t${clean(tool.command)}\t${pathsOf(tool)}\t${(tool.images ?? []).length}\t${clean(tool.subagent)}\t${clean(tool.parent)}`

const itemRows = (item) => {
  if (!item || typeof item !== 'object') return []
  if (item.kind === 'user') {
    const chip = chipOf(item.context)
    const { words, pasted } = splitPaste(item.text)
    const rows = [`item\tuser\t${clean(words)}\t${chip ? clean(chip.name) : ''}\t${chip ? clean(chip.place) : ''}\t${(item.images ?? []).length}`]
    for (const one of pasted) rows.push(`pasted\t${clean(one.first)}\t${one.lines}\t${clean(one.kind)}`)
    return rows
  }
  if (item.kind === 'agent' || item.kind === 'thought' || item.kind === 'error' || item.kind === 'note') return [`item\t${item.kind}\t${clean(item.text)}`]
  if (item.kind === 'tool') return [toolRow(item.tool)]
  if (item.kind === 'plan') {
    const rows = ['item\tplan']
    for (const entry of item.entries ?? []) rows.push(`planentry\t${clean(entry.status)}\t${clean(entry.content)}`)
    return rows
  }
  if (item.kind === 'permission') {
    const tool = item.tool ?? {}
    const rows = [`item\tpermission\t${clean(item.id)}\t${clean(tool.id)}\t${clean(tool.title)}\t${clean(tool.kind)}\t${clean(tool.status)}\t${clean(tool.command)}\t${pathsOf(tool)}\t${clean(item.reason)}`]
    for (const option of item.options ?? []) rows.push(`option\t${clean(option.id)}\t${clean(option.name)}\t${flag(option.allows)}`)
    return rows
  }
  if (item.kind === 'peer') return [`item\tpeer\t${clean(item.from?.name ?? item.from?.slug ?? '')}\t${clean(item.peer)}\t${clean(item.text)}`]
  return []
}

const configRows = (configs) => {
  const list = configs ?? []
  const rows = [`configs\t${list.length}`]
  for (const config of list) {
    rows.push(`config\t${clean(config.id)}\t${clean(config.name)}\t${clean(config.category)}\t${clean(config.current)}`)
    for (const value of config.values ?? []) rows.push(`cvalue\t${clean(value.id)}\t${clean(value.name)}\t${clean(value.description)}`)
  }
  return rows
}

const modeRows = (modes, current) => {
  const list = modes ?? []
  const rows = [`modes\t${clean(current)}\t${list.length}`]
  for (const mode of list) rows.push(`mode\t${clean(mode.id)}\t${clean(mode.name)}\t${clean(mode.description)}`)
  return rows
}

const queueRows = (queue) => {
  const list = queue ?? []
  const rows = [`queue\t${list.length}`]
  for (const one of list) rows.push(`queued\t${clean(one.id)}\t${clean(one.text)}\t${one.images ?? 0}\t${one.files ?? 0}\t${flag(one.atNextStep)}`)
  return rows
}

const upgradeRow = (upgrade) => `upgrade\t${clean(upgrade?.phase ?? 'none')}\t${clean(upgrade?.to?.name ?? '')}\t${clean(upgrade?.reason ?? '')}`

const openChat = (chat, request) => {
  const message = { kind: 'ai-open', chat }
  if (request) {
    message.request = request
    mineReq.add(request)
  }
  rawSend(JSON.stringify(message))
  openedChat = chat
  currentChat = chat
}

const asks = (m) => {
  const policies = { every: 'ask', big: 'edits', never: 'auto', plan: 'ask' }
  const policy = policies[m.choice]
  if (policy) rawSend(JSON.stringify({ kind: 'ai-policy', policy }))
  if (m.mode) {
    const mode = { kind: 'ai-mode', id: m.mode }
    if (m.chat) mode.chat = m.chat
    rawSend(JSON.stringify(mode))
  }
}

const wrap = () => {
  if (wrapped || !globalThis.feegaSend) return
  rawSend = globalThis.feegaSend
  globalThis.feegaSend = (json) => {
    let m
    try { m = JSON.parse(json) } catch { return rawSend(json) }
    if (m && m.kind === 'talk-asks') return asks(m)
    if (m && m.kind === 'ai-open' && !m.request) {
      m.request = `talk-${++reqN}`
      mineReq.add(m.request)
      return rawSend(JSON.stringify(m))
    }
    rawSend(json)
  }
  wrapped = true
}

const init = () => {
  if (inited || !rawSend) return
  inited = true
  rawSend(JSON.stringify({ kind: 'ai-list' }))
  rawSend(JSON.stringify({ kind: 'agent-defs-list' }))
}

const hear = (m) => {
  if (!m || typeof m !== 'object') return
  const kind = m.kind
  if (kind === 'ai-agents') {
    const list = m.agents ?? []
    const rows = [`agents\t${list.length}`]
    for (const agent of list) rows.push(`agent\t${clean(agent.id)}\t${clean(agent.label)}\t${flag(agent.installed)}\t${clean(agent.install)}\t${flag(agent.adapter)}`)
    return emit(rows)
  }
  if (kind === 'agent-defs') {
    const list = m.agents ?? []
    const rows = [`defs\t${list.length}`]
    for (const def of list) rows.push(`def\t${clean(def.slug)}\t${clean(def.name)}\t${clean(def.role)}\t${clean(def.provider)}`)
    return emit(rows)
  }
  if (kind === 'ai-chats') {
    const list = m.chats ?? []
    const rows = [`chats\t${clean(m.active)}`]
    for (const chat of list) rows.push(`chat\t${clean(chat.id)}\t${clean(chat.agent)}\t${clean(chat.slug)}\t${clean(chat.title)}\t${clean(chat.last)}\t${num(chat.updatedAt)}\t${flag(chat.running)}\t${flag(chat.waiting)}\t${num(chat.queued)}`)
    emit(rows)
    const active = clean(m.active)
    if (active && openedChat === null) openChat(active, `talk-${++reqN}`)
    return
  }
  if (kind === 'ai-chat') {
    if (m.request) {
      if (!mineReq.has(m.request)) return
      mineReq.delete(m.request)
    }
    if (m.chat) currentChat = m.chat
    openedChat = m.chat ?? openedChat
    const usage = m.usage ?? null
    const rows = [`snapshot\t${clean(m.chat)}\t${clean(m.agent)}\t${clean(m.state)}\t${clean(m.mode)}\t${flag(m.images)}\t${flag((m.configs ?? []).length > 0)}\t${flag(usage !== null)}\t${usage ? num(usage.used) : '0'}\t${usage ? num(usage.size) : '0'}\t${clean(m.upgrade?.phase ?? 'none')}\t${clean(m.upgrade?.to?.name ?? '')}\t${clean(m.upgrade?.reason ?? '')}`]
    for (const mode of m.modes ?? []) rows.push(`mode\t${clean(mode.id)}\t${clean(mode.name)}\t${clean(mode.description)}`)
    rows.push(...configRows(m.configs))
    for (const item of m.items ?? []) rows.push(...itemRows(item))
    rows.push(...queueRows(m.queue))
    return emit(rows)
  }
  if (kind === 'ai-state') {
    if (m.chat && currentChat && m.chat !== currentChat) return
    return emit([`state\t${clean(m.state)}\t${clean(m.agent ?? '')}\t${m.images === undefined ? '' : flag(m.images)}\t${clean(m.chat ?? '')}`])
  }
  if (kind === 'ai-event') {
    if (m.chat && currentChat && m.chat !== currentChat) return
    const event = m.event
    if (!event || typeof event !== 'object') return
    if (event.kind === 'text' || event.kind === 'thought' || event.kind === 'notice') {
      const kind = event.kind === 'text' ? 'agent' : event.kind === 'thought' ? 'thought' : 'note'
      return emit([`item\t${kind}\t${clean(event.text)}`])
    }
    if (event.kind === 'tool') return emit([toolRow(event.tool)])
    if (event.kind === 'plan') {
      const rows = ['item\tplan']
      for (const entry of event.entries ?? []) rows.push(`planentry\t${clean(entry.status)}\t${clean(entry.content)}`)
      return emit(rows)
    }
    if (event.kind === 'permission') {
      const tool = event.tool ?? {}
      const rows = [`item\tpermission\t${clean(event.id)}\t${clean(tool.id)}\t${clean(tool.title)}\t${clean(tool.kind)}\t${clean(tool.status)}\t${clean(tool.command)}\t${pathsOf(tool)}\t${clean(event.reason)}`]
      for (const option of event.options ?? []) rows.push(`option\t${clean(option.id)}\t${clean(option.name)}\t${flag(option.allows)}`)
      return emit(rows)
    }
    if (event.kind === 'modes') return emit(modeRows(event.available, event.current))
    if (event.kind === 'config') return emit(configRows(event.options))
    if (event.kind === 'usage') return emit([`usage\t${num(event.used)}\t${num(event.size)}`])
    if (event.kind === 'failed') return emit([`item\terror\t${clean(event.reason)}`])
    if (event.kind === 'done') return emit([`done\t${clean(event.reason)}`])
    return
  }
  if (kind === 'ai-queue') {
    if (m.chat && currentChat && m.chat !== currentChat) return
    return emit(queueRows(m.queue))
  }
  if (kind === 'ai-upgrade') {
    if (m.chat && currentChat && m.chat !== currentChat) return
    return emit([upgradeRow(m.upgrade)])
  }
  if (kind === 'ai-policy') return emit([`policy\t${clean(m.policy)}`])
  if (kind === 'ai-credits') {
    const credits = m.credits
    if (!credits) return emit(['credits\t0\t0\t0\t'])
    return emit([`credits\t1\t${num(credits.balance)}\t${flag(credits.enabled)}\t${clean(credits.buyUrl ?? '')}`])
  }
  if (kind === 'ai-image-picked') return emit([`picked\t${clean(m.name)}\t${clean((m.data ?? '').length)}`])
  if (kind === 'show-chat') {
    if (m.chat) openChat(m.chat, `talk-${++reqN}`)
    return
  }
  if (kind === 'message-refused') return emit([`item\terror\t${clean(m.reason ?? 'the message was refused')}`])
}

addEventListener('feega-message', (event) => hear(event.detail))

addEventListener('feega-engine', () => {
  wrap()
  const up = Boolean(globalThis.feegaEngine?.linked)
  if (up !== linked) {
    linked = up
    if (!up) {
      inited = false
      openedChat = null
      currentChat = null
      mineReq.clear()
    } else {
      inited = false
      openedChat = null
      currentChat = null
    }
  }
  if (up) init()
  emit([`link\t${flag(up)}`])
})
