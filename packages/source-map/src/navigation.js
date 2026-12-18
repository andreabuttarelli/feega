export const NAVIGATION_CAP_MS = 15000;
export const NAVIGATION_POLL_MS = 100;

const pathOf = (win) => `${win.location.pathname}${win.location.search}`;

export function leavesPage(win, element) {
  if (element.tagName !== 'A' || !element.href || (element.target && element.target !== '_self')) {
    return false;
  }
  const to = new URL(element.href, win.location.href);

  return to.origin === win.location.origin && `${to.pathname}${to.search}` !== pathOf(win);
}

export function waitArrival(win, done) {
  const from = pathOf(win);
  let polls = 0;
  const timer = win.setInterval(() => {
    polls += 1;
    if (pathOf(win) === from && polls * NAVIGATION_POLL_MS < NAVIGATION_CAP_MS) {
      return;
    }
    win.clearInterval(timer);
    done();
  }, NAVIGATION_POLL_MS);

  return () => win.clearInterval(timer);
}

export function otherSiteOf(win, element) {
  if (element.tagName !== 'A' || !element.href || (element.target && element.target !== '_self')) {
    return null;
  }
  const to = new URL(element.href, win.location.href);

  return to.origin === win.location.origin ? null : to.href;
}
