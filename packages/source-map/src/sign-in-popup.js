export const POPUP_NAME = 'feega-sign-in';

const CHANNEL = 'feega-sign-in';
const SETTLE_MS = 1500;
const POPUP_FEATURES = 'popup,width=520,height=720';
const WEB_PROTOCOLS = new Set(['http:', 'https:']);
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

function leavesForSignIn(url, here) {
  if (!URL.canParse(url)) {
    return false;
  }
  const target = new URL(url);

  return WEB_PROTOCOLS.has(target.protocol) && target.origin !== here.origin && !LOOPBACK.has(target.hostname);
}

function finishInPopup(win, channel) {
  win.setTimeout(() => {
    channel.postMessage({ signedIn: true });
    win.close();
  }, SETTLE_MS);
}

export function watchSignIn(win) {
  if (!win.BroadcastChannel) {
    return;
  }
  const channel = new win.BroadcastChannel(CHANNEL);

  if (win.name === POPUP_NAME) {
    finishInPopup(win, channel);
    return;
  }

  channel.addEventListener('message', (event) => {
    if (event.data?.signedIn) {
      win.location.reload();
    }
  });

  win.navigation?.addEventListener('navigate', (event) => {
    if (!event.cancelable || !leavesForSignIn(event.destination.url, win.location)) {
      return;
    }
    event.preventDefault();
    win.open(event.destination.url, POPUP_NAME, POPUP_FEATURES);
  });
}
