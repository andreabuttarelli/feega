(() => {
  const internals = window.__TAURI_INTERNALS__;
  if (window !== window.top || !internals) {
    return;
  }
  const invoke = (command, args) => internals.invoke(command, args);
  const listen = (event, handle) => invoke('plugin:event|listen', { event, target: { kind: 'WebviewWindow', label: internals.metadata.currentWindow.label }, handler: internals.transformCallback((heard) => handle(heard.payload)) });
  window.feegaDesktop = Object.assign(window.feegaDesktop ?? {}, {
    show: (alert) => invoke('plugin:alerts|show', { alert }),
    clear: (chat) => void invoke('plugin:alerts|clear', { chat }),
    onOpen: (handle) => void listen('alerts:open', handle),
    report: (summary) => void invoke('plugin:alerts|report', { summary })
  });
})();
