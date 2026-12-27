export {}
const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const say = (rows) => { globalThis.feegaSay?.('add', rows) }

function componentRows(components) {
  const out = ['components']
  for (const row of components) {
    out.push(['comp', clean(row?.name), clean(row?.file), clean(row?.folder ?? '')].join('\t'))
  }
  return out
}

function libraryRows(items) {
  const out = ['library']
  for (const item of items) {
    out.push([
      'item',
      clean(item?.id),
      clean(item?.name),
      clean(item?.description),
      clean(item?.category),
      clean(item?.tier),
      clean(item?.collection),
      clean((item?.tags ?? []).join(' '))
    ].join('\t'))
  }
  return out
}

addEventListener('feega-message', (event) => {
  const message = event.detail
  if (!message || typeof message !== 'object') return
  switch (message.kind) {
    case 'components':
      say(componentRows(Array.isArray(message.components) ? message.components : []))
      break
    case 'library':
      say(libraryRows(Array.isArray(message.items) ? message.items : []))
      break
  }
})
