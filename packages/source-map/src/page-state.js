export const PAGE_STATE_KEY = 'feega-state';

const DEFAULT_STATE = 'default';

export function applyPageState(win, state) {
  state === DEFAULT_STATE ? win.sessionStorage.removeItem(PAGE_STATE_KEY) : win.sessionStorage.setItem(PAGE_STATE_KEY, state);
  win.location.reload();
}
