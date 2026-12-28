const DEVICE_WIDTH = { 0: 1440, 1: 390, 2: 768, 3: 1920 }
const pages = new Map()
const tellHost = (body) => globalThis.webkit?.messageHandlers?.feega?.postMessage(body)

function standIn(slot) {
  if (pages.has(slot)) return pages.get(slot)
  const wrap = document.createElement('div')
  const frame = document.createElement('iframe')
  const contentWindow = { postMessage: (message) => tellHost({ slot, post: JSON.stringify(message) }) }

  wrap.className = 'page'
  wrap.style.cssText = `position:absolute;left:-10000px;top:0;width:${DEVICE_WIDTH[slot]}px;height:900px`
  frame.dataset.slot = String(slot)
  frame.title = 'Live page'
  frame.style.cssText = 'border:0;width:100%;height:100%'
  Object.defineProperty(frame, 'contentWindow', { value: contentWindow })
  Object.defineProperty(frame, 'src', { get: () => globalThis.feegaEngine?.url || location.href })
  wrap.append(frame)
  const after = [...pages.keys()].filter((one) => one > slot).sort((a, b) => a - b)[0]
  document.body.insertBefore(wrap, after === undefined ? null : pages.get(after).parentElement)
  pages.set(slot, frame)
  return frame
}

globalThis.feegaStandIns = pages

globalThis.feegaPageSaid = (slot, data) => {
  if (!(slot in DEVICE_WIDTH)) return
  const event = new Event('message')
  Object.defineProperties(event, { data: { value: data }, source: { value: standIn(slot).contentWindow }, origin: { value: location.origin } })
  dispatchEvent(event)
}
