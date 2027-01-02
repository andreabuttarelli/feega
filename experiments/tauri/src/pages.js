(() => {
  const PREFIX = 'feega-native:';
  const PAGES = `iframe[name^="${PREFIX}"]`;
  const SETTLE_MS = 500;
  const ZOOM_QUIET_MS = 160;
  const DOT_STRENGTH = 0.14;
  const post = (message) => window.webkit.messageHandlers.feegaPages.postMessage(message);

  if (window !== window.top) {
    if (!window.name.startsWith(PREFIX)) {
      return;
    }
    window.stop();
    window.feegaUp = (data) => window.parent.postMessage(data, '*');
    window.addEventListener('message', (event) => event.source === window.parent && post({ act: 'down', origin: location.origin, data: JSON.stringify(event.data), id: JSON.parse(window.name.slice(PREFIX.length)).id }));
    post({ act: 'open', url: location.href, ...JSON.parse(window.name.slice(PREFIX.length)) });
    return;
  }

  const markPlatform = () => {
    if (document.documentElement) {
      document.documentElement.dataset.platform ||= /mac/i.test(navigator.platform) ? 'darwin' : 'other';
    }
  };
  markPlatform();
  document.addEventListener('DOMContentLoaded', markPlatform);

  let named = 0;
  const ids = new WeakMap();
  const idOf = (frame) => {
    ids.has(frame) || ids.set(frame, JSON.parse(frame.name.slice(PREFIX.length)).id);
    return ids.get(frame);
  };
  const isPage = (node) => node instanceof HTMLIFrameElement && node.name.startsWith(PREFIX);
  const pages = () => [...document.querySelectorAll(PAGES)];
  const pageOf = (id) => pages().find((frame) => idOf(frame) === id);

  const ink = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  const inks = new Map();
  const inkOf = (color) => {
    if (!inks.has(color)) {
      ink.clearRect(0, 0, 1, 1);
      ink.fillStyle = color;
      ink.fillRect(0, 0, 1, 1);
      inks.set(color, [...ink.getImageData(0, 0, 1, 1).data].map((part) => part / 255));
    }
    return inks.get(color);
  };

  const boxOf = (node) => {
    const { x, y, width, height } = node.getBoundingClientRect();
    return { x, y, width, height };
  };

  let behind = null;
  let stageInk = null;
  let stageRadius = 0;
  let stage = null;

  function clear(canvas) {
    if (stage === canvas) {
      return;
    }
    document.querySelectorAll('[data-see-through]').forEach((node) => node.removeAttribute('data-see-through'));
    stage = canvas;
    if (!canvas) {
      return;
    }
    stageInk = inkOf(getComputedStyle(canvas).backgroundColor);
    stageRadius = 0;
    behind = null;
    for (let node = canvas; node; node = node.parentElement) {
      const { backgroundColor, borderRadius, overflow } = getComputedStyle(node);
      const color = inkOf(backgroundColor);
      const rounded = overflow === 'visible' ? 0 : parseFloat(borderRadius) || 0;
      stageRadius = Math.max(stageRadius, rounded);
      if (rounded > 0) {
        behind = null;
      } else if (node !== canvas && behind === null && color[3] === 1) {
        behind = color;
      }
      node.setAttribute('data-see-through', '');
    }
  }

  const reset = () => {
    const canvas = stage;
    clear(null);
    clear(canvas);
  };

  const placed = (frame) => {
    const { pointerEvents } = getComputedStyle(frame);
    return { id: idOf(frame), ...boxOf(frame), pageWidth: frame.offsetWidth, pageHeight: frame.offsetHeight, shown: frame.classList.contains('shown') && frame.checkVisibility(), takes: pointerEvents !== 'none', away: !frame.parentElement.checkVisibility({ visibilityProperty: true }) };
  };

  let scale = null;
  let zooming = 0;
  function lighten() {
    const now = stage?.querySelector('.world').style.transform.match(/scale\(([^)]+)\)/)?.[1] ?? null;
    if (now === scale) {
      return;
    }
    const first = scale === null;
    scale = now;
    if (first || !stage) {
      return;
    }
    clearTimeout(zooming);
    const canvas = stage;
    canvas.setAttribute('data-zooming', '');
    zooming = setTimeout(() => canvas.removeAttribute('data-zooming'), ZOOM_QUIET_MS);
  }

  let last = '';
  function sync() {
    clear([...document.querySelectorAll('.canvas')].find((node) => node.querySelector('.world') && node.checkVisibility()) ?? null);
    lighten();
    const [red, green, blue] = stage ? inkOf(getComputedStyle(stage).color) : [0, 0, 0];
    const now = { act: 'place', playing: document.querySelector('iframe[name="feega-play"]') !== null, behind, cut: JSON.parse(document.documentElement.dataset.cut ?? '[]'), stage: stage && { ...boxOf(stage), ink: stageInk, radius: stageRadius, dot: [red, green, blue, DOT_STRENGTH] }, pages: pages().map(placed) };
    const said = JSON.stringify(now);
    if (said !== last) {
      last = said;
      post(now);
    }
  }

  let until = 0;
  let following = false;
  function follow() {
    sync();
    following = performance.now() < until;
    following && requestAnimationFrame(follow);
  }

  function changed() {
    until = performance.now() + SETTLE_MS;
    sync();
    if (!following) {
      following = true;
      requestAnimationFrame(follow);
    }
  }

  const picture = (act, ask) => window.webkit.messageHandlers.feegaCapture.postMessage({ act, ask });
  const saved = (reply) => (reply && typeof reply === 'object' ? reply : reply ? { ok: true, file: reply } : { ok: false, cancelled: true });
  window.feegaCapture = {
    capturePage: (ask) => picture('frame', ask),
    snapPage: (ask) => picture('page', ask),
    savePng: (ask) => picture('save', ask).then((reply) => saved(reply).file ?? null),
    saveFile: (ask) => picture('save', ask).then(saved),
    reveal: (file) => void picture('reveal', file)
  };
  window.feegaDesktop && Object.assign(window.feegaDesktop, window.feegaCapture);

  window.feegaNativePages = {
    nameOf: (name = '') => PREFIX + JSON.stringify({ id: `${++named}`, name }),
    at: (x, y) => {
      const node = document.elementFromPoint(x, y);
      return isPage(node) ? idOf(node) : null;
    },
    loaded: (id) => pageOf(id)?.dispatchEvent(new Event('load'))
  };

  document.addEventListener('load', (event) => event.isTrusted && isPage(event.target) && event.stopImmediatePropagation(), true);
  window.addEventListener('resize', changed);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', reset);

  const watch = () => {
    const sheet = document.createElement('style');
    sheet.textContent = `
      [data-see-through] { background: transparent !important; }
      [data-see-through] .backdrop { background: transparent !important; }
      [data-see-through] .backdrop > .frame { visibility: hidden !important; }
      ${PAGES} { background: transparent !important; }
      [data-testid=canvas-frame]:has(> iframe.shown[name^="${PREFIX}"]) { background: transparent !important; }
      [data-testid=canvas-frame]:has(> iframe.shown[name^="${PREFIX}"]) > :is(.shot, .card) { visibility: hidden !important; }
      [data-zooming] .world > .frame { box-shadow: none !important; }
      [data-zooming] .world > .frame ~ :not([data-testid=canvas-frame]), [data-zooming] .world > .frame ~ :not([data-testid=canvas-frame]) * { visibility: hidden !important; }
    `;
    document.head.append(sheet);
    new MutationObserver(changed).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['style', 'class'] });
    new MutationObserver(reset).observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] });
    new MutationObserver(changed).observe(document.documentElement, { attributes: true, attributeFilter: ['data-cut'] });
    changed();
  };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', watch) : watch();
})();
