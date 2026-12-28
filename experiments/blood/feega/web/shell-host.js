export const SHELL_HOST_WEB = 'host\tweb'

export const isDesktopBridge = ({ pathname, tauri }) => pathname === '/bridge.html' || tauri === true

export const shellHostRow = (env) => (isDesktopBridge(env) ? null : SHELL_HOST_WEB)
