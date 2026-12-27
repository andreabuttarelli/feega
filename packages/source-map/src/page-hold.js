export const HOLD = 'feega:page-hold';
const HOLD_PATH = '/__feega/hold';

export function holdPage(win, turn) {
  const request = new win.XMLHttpRequest();
  try {
    request.open('GET', `${HOLD_PATH}?turn=${turn}`, false);
    request.send();
  } catch {
    return;
  }
}
