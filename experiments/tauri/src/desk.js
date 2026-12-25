(() => {
  if (window !== window.top) {
    return;
  }
  let state = null;
  let hear = () => {};
  const waiting = [];
  window.feegaDeskState = (next) => {
    state = next;
    waiting.splice(0).forEach((give) => give(state));
    hear(state);
  };
  let acts = 0;
  const act = (name, key = '') => {
    document.title = `desk:${(acts += 1)}:${name}:${key}`;
  };
  const desk = {
    foldersOnly: true,
    state: () => (state ? Promise.resolve(state) : new Promise((give) => waiting.push(give))),
    onState: (handle) => (hear = handle),
    act,
    summary: () => {},
    takeAsks: () => Promise.resolve([]),
    onAsk: () => {}
  };
  window.feegaDesk = desk;
})();
