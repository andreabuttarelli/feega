const RECONNECT_BASE_MS = 500
const RECONNECT_MAX_MS = 15000
const CONNECT_LIMIT_MS = 10000
const SOCKET_PATH = '/feega-host'
const ENDED_CODE = 4004
const OPEN = 1

const parsed = (text) => {
  try {
    const message = JSON.parse(text)
    return message && typeof message === 'object' ? message : null
  } catch {
    return null
  }
}

function openVscode({ window, acquireVsCodeApi, onOpen, onMessage, onClose }) {
  const api = acquireVsCodeApi()
  let closed = false
  const received = (event) => {
    const data = event.data
    if (!data || typeof data !== 'object' || typeof data.kind !== 'string' || data.type) return
    onMessage(data)
  }
  window.addEventListener('message', received)
  Promise.resolve().then(() => {
    if (!closed) onOpen()
  })

  return {
    kind: 'vscode',
    ended: false,
    send(message) {
      if (!closed) api.postMessage(message)
    },
    close() {
      if (closed) return
      closed = true
      window.removeEventListener('message', received)
      onClose?.({ code: 1000 })
    },
    state: {
      read: () => api.getState?.() ?? null,
      write: (value) => api.setState?.(value)
    }
  }
}

function openSocket({ window, WebSocket, location, setTimeout, clearTimeout, onOpen, onMessage, onClose }) {
  const scheme = location.protocol === 'https:' ? 'wss' : 'ws'
  let socket = null
  let closed = false
  let attempt = 0
  let retry = 0
  const link = { kind: 'socket', ended: false }

  function retrying() {
    if (closed) return
    clearTimeout(retry)
    retry = setTimeout(connect, Math.min(RECONNECT_BASE_MS * 2 ** attempt++, RECONNECT_MAX_MS))
  }

  function connect() {
    if (closed) return
    let current
    try {
      current = new WebSocket(`${scheme}://${location.host}${SOCKET_PATH}`)
    } catch {
      retrying()
      return
    }
    socket = current
    const limit = setTimeout(() => {
      if (current.readyState !== OPEN) current.close()
    }, CONNECT_LIMIT_MS)
    current.addEventListener('open', () => {
      clearTimeout(limit)
      if (socket !== current) return
      attempt = 0
      link.ended = false
      onOpen()
    })
    current.addEventListener('message', (event) => {
      if (socket !== current) return
      const message = parsed(String(event.data))
      if (message) onMessage(message)
    })
    current.addEventListener('close', (event) => {
      clearTimeout(limit)
      if (socket !== current) return
      socket = null
      if (closed) return
      const code = event?.code ?? 1006
      const ended = code === ENDED_CODE
      if (ended) link.ended = true
      onClose?.({ code, ended })
      if (!ended) retrying()
    })
    current.addEventListener('error', () => {})
  }

  link.send = (message) => {
    if (socket?.readyState === OPEN) socket.send(JSON.stringify(message))
  }
  link.close = () => {
    closed = true
    clearTimeout(retry)
    socket?.close()
    socket = null
  }
  link.state = { read: () => null, write: () => {} }
  connect()
  return link
}

export function openLink(options = {}) {
  const window = options.window ?? globalThis
  const acquireVsCodeApi = 'acquireVsCodeApi' in options ? options.acquireVsCodeApi : globalThis.acquireVsCodeApi
  const handlers = { onOpen: options.onOpen ?? (() => {}), onMessage: options.onMessage ?? (() => {}), onClose: options.onClose }
  if (typeof acquireVsCodeApi === 'function') {
    return openVscode({ window, acquireVsCodeApi, ...handlers })
  }
  return openSocket({
    window,
    WebSocket: options.WebSocket ?? globalThis.WebSocket,
    location: options.location ?? globalThis.location,
    setTimeout: options.setTimeout ?? globalThis.setTimeout.bind(globalThis),
    clearTimeout: options.clearTimeout ?? globalThis.clearTimeout.bind(globalThis),
    ...handlers
  })
}
