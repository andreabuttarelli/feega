(() => {
  const internals = window.__TAURI_INTERNALS__;
  if (window !== window.top || !internals) {
    return;
  }
  const invoke = (command, args) => internals.invoke(command, args);
  const waiting = [];
  let draw = () => {};
  invoke('plugin:event|listen', {
    event: 'pane:view',
    target: { kind: 'WebviewWindow', label: internals.metadata.currentWindow.label },
    handler: internals.transformCallback(({ payload }) => {
      waiting.splice(0).forEach((give) => give(payload));
      draw(payload);
    })
  });
  const tell = (heard) => void invoke('plugin:panes|tell', { heard });
  const ask = (heard) => new Promise((give) => (waiting.push(give), tell(heard)));
  window.feegaPane = { tell, onView: (handle) => (draw = handle) };
  window.feegaWake = { read: () => ask({ say: 'pane', pane: 'wake' }), change: (edit) => ask({ say: 'wake-change', edit }) };
})();
