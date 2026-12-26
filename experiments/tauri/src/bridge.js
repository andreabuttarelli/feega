(() => {
  const internals = window.__TAURI_INTERNALS__;
  if (window !== window.top || !internals) {
    return;
  }
  const invoke = (command, args) => internals.invoke(command, args);
  const listen = (event, handle) => invoke('plugin:event|listen', { event, target: { kind: 'WebviewWindow', label: internals.metadata.currentWindow.label }, handler: internals.transformCallback((heard) => handle(heard.payload)) });
  window.feegaDesktop = Object.assign(window.feegaDesktop ?? {}, {
    desk: {
      shell: 'tauri',
      foldersOnly: true,
      state: () => invoke('desk_state'),
      onState: (handle) => void listen('desk:state', handle),
      act: (act, key = '') => void invoke('desk_act', { act, key }),
      summary: ({ working, waiting }) => void invoke('desk_summary', { working, waiting })
    }
  });
})();
