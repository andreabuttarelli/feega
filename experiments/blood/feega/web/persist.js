const enc = new TextEncoder()
const dec = new TextDecoder()
const SAVE_MS = 1000

export function createPersist({ blood = () => globalThis.blood, link = () => globalThis.feegaLink } = {}) {
  let last = ''
  let timer = 0

  function snapshot() {
    const b = blood()
    if (!b?.e?.read_state || !b.handle) return null
    const probe = b.e.blood_alloc(1, 16) >>> 0
    if (!probe) return null
    let needed = 0
    try { needed = b.e.read_state(b.handle, probe, 0) >>> 0 } finally { b.e.blood_free(probe, 1) }
    if (!needed) return null
    const ptr = b.e.blood_alloc(needed, 16) >>> 0
    if (!ptr) return null
    try {
      const got = b.e.read_state(b.handle, ptr, needed) >>> 0
      if (got > needed) return null
      return dec.decode(new Uint8Array(b.e.memory.buffer, ptr, got))
    } finally { b.e.blood_free(ptr, needed) }
  }

  function restore() {
    const saved = link()?.state?.read?.()
    if (!saved || typeof saved.state !== 'string' || saved.state.length === 0) return false
    const b = blood()
    if (!b?.e?.write_state || !b.handle) return false
    const bytes = enc.encode(saved.state)
    const ptr = b.e.blood_alloc(bytes.length, 16) >>> 0
    if (!ptr) return false
    try {
      new Uint8Array(b.e.memory.buffer, ptr, bytes.length).set(bytes)
      const ok = b.e.write_state(b.handle, ptr, bytes.length)
      last = saved.state
      return Boolean(ok)
    } finally { b.e.blood_free(ptr, bytes.length) }
  }

  function save() {
    const state = snapshot()
    const store = link()?.state
    if (!state || state === last || !store?.write) return state
    last = state
    store.write({ state })
    return state
  }

  function start() {
    if (timer || link()?.kind !== 'vscode') return
    timer = setInterval(save, SAVE_MS)
    globalThis.addEventListener?.('pagehide', save)
  }

  return { snapshot, restore, save, start }
}

const persist = createPersist()
globalThis.feegaRestore = () => {
  const restored = persist.restore()
  persist.start()
  return restored
}
