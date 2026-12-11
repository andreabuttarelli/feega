export const QUIET_MS = 300;
export const QUIET_CAP_MS = 3000;

export function waitQuiet(win, done) {
  let quietTimer = null;
  let capTimer = null;
  let observer = null;

  function end() {
    win.clearTimeout(quietTimer);
    win.clearTimeout(capTimer);
    observer?.disconnect();
    observer = null;
    done();
  }

  quietTimer = win.setTimeout(end, QUIET_MS);
  capTimer = win.setTimeout(end, QUIET_CAP_MS);
  observer = new win.MutationObserver(() => {
    win.clearTimeout(quietTimer);
    quietTimer = win.setTimeout(end, QUIET_MS);
  });
  observer.observe(win.document, { subtree: true, childList: true, attributes: true, characterData: true });

  return function cancel() {
    win.clearTimeout(quietTimer);
    win.clearTimeout(capTimer);
    observer?.disconnect();
    observer = null;
  };
}
