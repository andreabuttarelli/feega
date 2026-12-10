// @ts-nocheck
const NULL_BODY_STATUSES = new Set([101, 103, 204, 205, 304]);

self.Response = class extends Response {
  constructor(body, init) {
    super(NULL_BODY_STATUSES.has(init?.status) ? null : body, init);
  }
};

const PREVIEW_PATH = /^\/preview\/(\d+)\//;
const PAGE_OWNED = /^\/(app\/(cloud|p)|_app|\.vite-deps)\//;

function fromPreview(request) {
  const referrer = request.referrer;
  return Boolean(referrer) && portOfReferrer(referrer) !== null;
}

function ownedByWebApp(event, url) {
  return url.origin === self.location.origin && portOfPath(url.pathname) === null && !fromPreview(event.request);
}

self.vvPageOwnedReferrer = (pathname) => PAGE_OWNED.test(pathname);
const framePorts = new Map();

function portOfPath(path) {
  const match = PREVIEW_PATH.exec(path);
  return match ? Number(match[1]) : null;
}

function portOfReferrer(referrer) {
  if (!referrer) {
    return null;
  }

  const url = new URL(referrer);
  return url.origin === self.location.origin ? portOfPath(url.pathname) : null;
}

function rememberFrame(event, url) {
  const port = portOfPath(url.pathname);
  if (port !== null && event.resultingClientId) {
    framePorts.set(event.resultingClientId, port);
  }
}

function previewRouteOf(event, url) {
  if (url.origin !== self.location.origin || portOfPath(url.pathname) !== null) {
    return null;
  }

  const port = portOfReferrer(event.request.referrer) ?? framePorts.get(event.clientId) ?? null;
  if (port === null) {
    return null;
  }

  const stripped = url.pathname + url.search;
  return { port, route: { full: `/preview/${port}${stripped}`, stripped, kernel: null } };
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (!framePorts.has(event.clientId) && ownedByWebApp(event, url)) {
    event.stopImmediatePropagation();
    return;
  }

  if (event.request.mode === 'navigate') {
    rememberFrame(event, url);
    return;
  }

  const target = previewRouteOf(event, url);
  if (!target) {
    return;
  }

  event.stopImmediatePropagation();
  event.respondWith(handlePreview(event, target.port, target.route));
});

