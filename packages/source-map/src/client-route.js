export const NAVIGATE = 'feega:navigate';
export const NAVIGATED = 'feega:navigated';

const POLL_MS = 16;
const CAP_MS = 3000;

const pathOf = (win) => `${win.location.pathname}${win.location.search}`;

const vueRouterOf = (doc) => [...doc.querySelectorAll('body > *')].map((el) => el.__vue_app__?.config?.globalProperties?.$router).find(Boolean);

function clickLink(win, path) {
  const link = win.document.createElement('a');
  link.href = path;
  link.hidden = true;
  win.document.body.appendChild(link);
  link.click();
  link.remove();
}

const pusher = (router) => (typeof router?.push === 'function' ? (path) => router.push(path) : null);

const ROUTERS = [(win) => pusher(win.next?.router), (win) => pusher(vueRouterOf(win.document)), (win) => (path) => clickLink(win, path)];

const STEERING = Symbol.for('feega.client-route.steering');

export const steered = (win) => win[STEERING] !== undefined;

export function navigateTo(win, path, done, { pollMs = POLL_MS, capMs = CAP_MS } = {}) {
  const push = ROUTERS.map((routerOf) => routerOf(win)).find(Boolean);
  const token = {};
  const started = Date.now();
  const mine = () => win[STEERING] === token;
  const finish = (ok) =>
    win.setTimeout(() => {
      if (mine()) {
        delete win[STEERING];
        done({ ok, path: pathOf(win) });
      }
    }, 0);
  const poll = () => {
    if (!mine()) {
      return;
    }
    if (pathOf(win) === path) {
      finish(true);
      return;
    }
    if (Date.now() - started >= capMs) {
      finish(false);
      return;
    }
    win.setTimeout(poll, pollMs);
  };

  win[STEERING] = token;
  void Promise.resolve(push(path)).catch(() => undefined);
  poll();
}
