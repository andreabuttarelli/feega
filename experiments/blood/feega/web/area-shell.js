import { shellHostRow } from './shell-host.js'

const environment = () => ({
  pathname: globalThis.location?.pathname ?? '/',
  tauri: '__TAURI_INTERNALS__' in globalThis || '__TAURI__' in globalThis
})

function announce() {
  if (typeof globalThis.feegaSay !== 'function') {
    setTimeout(announce, 30)
    return
  }
  const row = shellHostRow(environment())
  if (row) {
    globalThis.feegaSay('shell', [row])
  }
}

announce()
