import { SOURCE_ATTR } from './runtime.js';

export const ErrorKind = { Console: 'console', Exception: 'exception', Request: 'request', Resource: 'resource' };

const MAX_ERRORS = 50;
const FAILED_STATUS = 400;
const MESSAGE_CAP = 300;
const IGNORED_MESSAGE = /^\[vite\]/;
const IGNORED_REQUEST = /(\/@vite\/|\/@id\/|\/__|webpack-hmr|\.map(\?|$)|hot-update|\/sockjs-node|\/node_modules\/\.vite\/)/;
const RESOURCE_TAGS = new Set(['IMG', 'SCRIPT', 'LINK', 'VIDEO', 'AUDIO', 'SOURCE', 'IFRAME']);

const textOf = (value) => {
  if (typeof value === 'string') {
    return value;
  }
  if (value instanceof Error) {
    return value.message;
  }
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
};

const pathOf = (win, url) => {
  try {
    const parsed = new URL(String(url), win.location.href);
    return parsed.origin === win.location.origin ? parsed.pathname + parsed.search : parsed.href;
  } catch {
    return String(url);
  }
};

const sourceOf = (element) => element.closest?.(`[${SOURCE_ATTR}]`)?.getAttribute(SOURCE_ATTR) ?? null;

export function watchErrors(win, changed) {
  const found = new Map();
  const rawFetch = win.fetch?.bind(win);

  function record(kind, message, src = null, status) {
    const text = message.slice(0, MESSAGE_CAP);
    const key = `${kind}|${text}|${src}`;
    const known = found.get(key);
    if (known) {
      known.count += 1;
      return;
    }
    if (found.size >= MAX_ERRORS) {
      return;
    }
    found.set(key, { kind, message: text, count: 1, src, ...(status === undefined ? {} : { status }) });
    changed?.();
  }

  const printed = win.console.error;
  win.console.error = (...args) => {
    const text = args.map(textOf).join(' ');
    if (!IGNORED_MESSAGE.test(text)) {
      record(ErrorKind.Console, text);
    }
    printed.apply(win.console, args);
  };

  win.addEventListener(
    'error',
    (event) => {
      const target = event.target;
      if (target && target !== win && RESOURCE_TAGS.has(target.tagName)) {
        const address = target.getAttribute('src') ?? target.getAttribute('href') ?? '';
        record(ErrorKind.Resource, `${target.tagName.toLowerCase()} failed to load: ${address}`, sourceOf(target));
        return;
      }
      const where = event.filename ? ` (${pathOf(win, event.filename)}:${event.lineno})` : '';
      record(ErrorKind.Exception, `${event.message}${where}`);
    },
    true
  );

  win.addEventListener('unhandledrejection', (event) => record(ErrorKind.Exception, `Unhandled rejection: ${textOf(event.reason)}`));

  function request(method, url, status) {
    const path = pathOf(win, url);
    if (IGNORED_REQUEST.test(path)) {
      return;
    }
    if (status === null) {
      record(ErrorKind.Request, `${method} ${path}: failed`);
    } else if (status >= FAILED_STATUS) {
      record(ErrorKind.Request, `${method} ${path}: ${status}`, null, status);
    }
  }

  if (rawFetch) {
    win.fetch = async (input, init) => {
      const method = (init?.method ?? input?.method ?? 'GET').toUpperCase();
      const url = input?.url ?? input;
      try {
        const response = await rawFetch(input, init);
        request(method, url, response.status);
        return response;
      } catch (error) {
        request(method, url, null);
        throw error;
      }
    };
  }

  const open = win.XMLHttpRequest?.prototype.open;
  if (open) {
    win.XMLHttpRequest.prototype.open = function (method, url, ...rest) {
      this.addEventListener('loadend', () => request(String(method).toUpperCase(), url, this.status === 0 ? null : this.status));
      return open.call(this, method, url, ...rest);
    };
  }

  function brokenImages() {
    for (const image of win.document.images) {
      const address = image.getAttribute('src');
      if (address && image.complete && image.naturalWidth === 0) {
        record(ErrorKind.Resource, `img failed to load: ${address}`, sourceOf(image));
      }
    }
  }

  const list = () => (brokenImages(), [...found.values()]);

  return { list, clear: () => found.clear(), quietFetch: (input, init) => rawFetch(input, init) };
}
