const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const say = (rows) => { globalThis.feegaSay?.('git', rows) }
const send = (message) => { globalThis.feegaSend?.(JSON.stringify(message)) }
const now = () => Date.now()
const MINUTE_MS = 60000
const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS
const JUST_NOW_MS = MINUTE_MS

function agoOf(time, at) {
  const age = at - time
  if (time === 0) return ''
  if (age < JUST_NOW_MS) return 'just now'
  if (age < HOUR_MS) return `${Math.floor(age / MINUTE_MS)} min ago`
  if (age < DAY_MS) return `${Math.floor(age / HOUR_MS)} h ago`
  return `${Math.floor(age / DAY_MS)} d ago`
}

const canvas = document.createElement('canvas')
const measure = canvas.getContext('2d')

function textWidth(text, font) {
  measure.font = font
  return measure.measureText(text).width
}

let projectName = ''
let branchName = ''
let lastChipKey = ''
let agents = []
let selectedAgent = null

function emitChip() {
  if (!branchName) {
    if (lastChipKey !== '0') {
      lastChipKey = '0'
      say(['chip\t0\t0\t0\t0'])
    }
    return
  }
  const nameW = projectName ? textWidth(projectName, '500 13px "Feega Layout", system-ui, sans-serif') : 0
  const x = 52 + 22 + (projectName ? nameW + 14 : 0)
  const branchW = textWidth(branchName, '400 12px "Feega Layout", system-ui, sans-serif')
  const w = 8 + 12 + 5 + branchW + 10
  const key = `${x.toFixed(2)}|${w.toFixed(2)}|${branchName}`
  if (key === lastChipKey) return
  lastChipKey = key
  say([`chip\t${x.toFixed(2)}\t14\t${w.toFixed(2)}\t24`])
}

function emitAgent() {
  const chosen = selectedAgent !== null ? agents.find((a) => a && a.id === selectedAgent) : agents.find((a) => a && a.installed)
  if (!chosen) {
    say(['agent\t\t'])
    return
  }
  say([`agent\t${clean(chosen.id)}\t${clean(chosen.label ?? chosen.id)}`])
}

function treesRows(message) {
  const view = message?.view ?? {}
  const rows = [`trees\t${clean(view.state ?? 'off')}\t${clean(view.base ?? '')}\t${view.gh ? 1 : 0}\t${view.peek ? 1 : 0}`]
  const trees = Array.isArray(view.trees) ? view.trees : []
  trees.forEach((tree, at) => {
    const path = tree?.path == null ? '' : clean(tree.path)
    const pr = tree?.pr && typeof tree.pr === 'object' ? Number(tree.pr.number) || 0 : 0
    const chats = Array.isArray(tree?.chats) ? tree.chats : []
    rows.push(['tree', path, clean(tree?.branch), tree?.current ? 1 : 0, tree?.primary ? 1 : 0, tree?.running ? 1 : 0, pr, clean(tree?.pr?.url ?? ''), clean(tree?.run ?? ''), chats.length].join('\t'))
    chats.forEach((chat) => {
      rows.push(['chat', at, clean(chat?.id), clean(chat?.title), chat?.state === 'running' ? 1 : 0, clean(agoOf(Number(chat?.at) || 0, now()))].join('\t'))
    })
  })
  const closed = Array.isArray(view.closed) ? view.closed : []
  closed.forEach((row) => {
    rows.push(['closed', clean(row?.name), clean(row?.reason)].join('\t'))
  })
  return rows
}

function branchRows(message) {
  const view = message?.view ?? {}
  const has = typeof view.branch === 'string'
  const text = has ? clean(view.branch) : clean(view.detached ?? '')
  const rows = [`bview\t${clean(view.state ?? 'off')}\t${has ? 1 : 0}\t${text}\t${Number(view.dirty) || 0}\t${view.canOpenWorktree ? 1 : 0}`]
  for (const row of Array.isArray(view.branches) ? view.branches : []) {
    rows.push(['branch', clean(row?.name), row?.current ? 1 : 0, Math.round(Number(row?.at) || 0)].join('\t'))
  }
  for (const row of Array.isArray(view.worktrees) ? view.worktrees : []) {
    rows.push(['worktree', clean(row?.path), row?.branch == null ? '' : clean(row.branch), row?.current ? 1 : 0].join('\t'))
  }
  for (const row of Array.isArray(view.commits) ? view.commits : []) {
    const meta = `${clean(row?.author)} · ${agoOf((Number(row?.at) || 0) * 1000, now())}`
    rows.push(['commit', clean(row?.sha), clean(row?.short), clean(row?.subject), clean(meta)].join('\t'))
  }
  return rows
}

function refresh() {
  if (!globalThis.feegaEngine?.linked) return
  send({ kind: 'trees' })
  send({ kind: 'git-branches' })
}

let booted = false

addEventListener('feega-engine', () => {
  const linked = !!globalThis.feegaEngine?.linked
  if (linked && !booted) {
    booted = true
    send({ kind: 'trees' })
    send({ kind: 'git-branches' })
    send({ kind: 'ai-list' })
    emitChip()
  }
  if (!linked && booted) {
    booted = false
    projectName = ''
    branchName = ''
    lastChipKey = ''
    agents = []
    selectedAgent = null
    say(['reset'])
  }
})

addEventListener('feega-message', (event) => {
  const message = event.detail
  if (!message || typeof message !== 'object') return
  switch (message.kind) {
    case 'app':
      projectName = clean(message.project)
      emitChip()
      send({ kind: 'trees' })
      send({ kind: 'git-branches' })
      break
    case 'git-branches': {
      const view = message.view ?? {}
      const detached = typeof view.branch !== 'string'
      const shown = typeof view.branch === 'string' ? clean(view.branch) : clean(view.detached ?? '')
      branchName = shown
      if (detached) globalThis.feegaSay?.('engine', [`branch\t${shown}`])
      emitChip()
      say(branchRows(message))
      break
    }
    case 'trees':
      say(treesRows(message))
      break
    case 'tree-result':
      say([`tree-result\t${clean(message.outcome)}\t${clean(message.text)}`])
      setTimeout(refresh, 120)
      break
    case 'git-branch-result':
      say([`branch-result\t${clean(message.outcome)}\t${clean(message.text)}`])
      setTimeout(refresh, 120)
      break
    case 'ai-agents':
      agents = Array.isArray(message.agents) ? message.agents : []
      emitAgent()
      break
    case 'ai-state':
      if (typeof message.agent === 'string') selectedAgent = message.agent
      emitAgent()
      break
  }
})

document.fonts?.ready?.then(emitChip)
