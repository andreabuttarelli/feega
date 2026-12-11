export const DATA_PREFIX = 'feega-data:';

const NOT_DATA = /^\/(@|node_modules\/|_app\/|\.svelte-kit\/|src\/)|\.(js|mjs|cjs|ts|css|map|svelte|vue|svg|png|jpe?g|gif|webp|avif|ico|woff2?|ttf|otf)$/i;
const FAILURE_STATUS = 500;
const FAILURE_BODY = '{"error":"feega"}';
const JSON_HEADERS = { 'content-type': 'application/json' };

const Mode = { Loading: 'loading', Error: 'error', Empty: 'empty' };

export function isDataRequest(url, origin) {
  const { pathname } = new URL(url, origin);

  return !NOT_DATA.test(pathname);
}

export function emptyOf(value) {
  if (Array.isArray(value)) {
    return [];
  }
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, one]) => [key, emptyOf(one)]));
  }

  return value;
}

const urlOf = (input) => (typeof input === 'string' ? input : (input?.url ?? String(input)));

async function emptied(win, original, args, state) {
  const response = await original(...args);
  const text = await response.clone().text();
  try {
    const before = JSON.parse(text);
    const after = emptyOf(before);
    if (JSON.stringify(after) === JSON.stringify(before)) {
      return response;
    }
    state.hits += 1;

    return new (win.Response ?? Response)(JSON.stringify(after), { status: response.status, statusText: response.statusText, headers: JSON_HEADERS });
  } catch {
    return response;
  }
}

function patchFetch(win, mode, state) {
  const original = win.fetch.bind(win);

  win.fetch = (...args) => {
    if (!isDataRequest(urlOf(args[0]), win.location.href)) {
      return original(...args);
    }
    if (mode === Mode.Loading) {
      state.hits += 1;
      return new Promise(() => undefined);
    }
    if (mode === Mode.Error) {
      state.hits += 1;
      return Promise.resolve(new (win.Response ?? Response)(FAILURE_BODY, { status: FAILURE_STATUS, headers: JSON_HEADERS }));
    }

    return emptied(win, original, args, state);
  };
}

function fail(win, xhr) {
  const facts = { readyState: 4, status: FAILURE_STATUS, statusText: 'Internal Server Error', responseText: FAILURE_BODY, response: FAILURE_BODY };
  for (const [name, value] of Object.entries(facts)) {
    Object.defineProperty(xhr, name, { value, configurable: true });
  }
  for (const type of ['readystatechange', 'load', 'loadend']) {
    xhr.dispatchEvent(new win.Event(type));
  }
}

function patchXhr(win, mode, state) {
  const proto = win.XMLHttpRequest?.prototype;
  if (!proto || mode === Mode.Empty) {
    return;
  }
  const open = proto.open;
  const send = proto.send;

  proto.open = function (method, url, ...rest) {
    this.__feegaUrl = String(url);
    return open.call(this, method, url, ...rest);
  };
  proto.send = function (...args) {
    if (!isDataRequest(this.__feegaUrl ?? '', win.location.href)) {
      return send.apply(this, args);
    }
    state.hits += 1;
    if (mode === Mode.Error) {
      win.setTimeout(() => fail(win, this), 0);
    }
  };
}

export function installDataStates(win) {
  if (!win.name?.startsWith(DATA_PREFIX)) {
    return false;
  }
  const mode = win.name.slice(DATA_PREFIX.length);
  const state = { hits: 0 };
  win.__feegaData = state;
  patchFetch(win, mode, state);
  patchXhr(win, mode, state);

  return true;
}
