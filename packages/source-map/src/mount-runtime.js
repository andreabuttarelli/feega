import { CANVAS_CSS, CANVAS_ID } from './focus.js';
import { gridOf } from './variant-grid.js';
import { propsOfHash } from './mount-hosts.js';
import { measureFrame } from './frame-facts.js';
import { watchPosts } from './post-shader.js';
import { AREA_ID, PROBE_PARAM, areaCss, extentOf, fixedOf } from './mount-area.js';
import { CELL_ATTR, INDEX_ATTR, NAME_INK, NAME_PX, ROW_CSS, cellRects, rowExtent, rowOf } from './variant-row.js';

import { DATE_MARK, FUNCTION_MARK, JSX_MARK, MOUNT_CONTROLS, MOUNT_FACTS, MOUNT_MEASURE, MOUNT_PROPS, MOUNT_STATUS, Status, TEXT_MARK } from './mount-protocol.js';

export const Reason = { NoExport: 'The component is not exported', Empty: 'It rendered nothing' };

const SETTLE_MS = 350;
const HARMLESS_ERROR = /ResizeObserver loop/i;
const GIVE_UP_MS = 8000;
const GAP_PX = 24;
const CAPTION_PX = 11;
const FIT_PARAM = 'fit';
const BARE_PARAM = 'bare';
const BARE_CSS = 'html,body{margin:0!important;padding:0!important;background:transparent!important}';
const FIT_PADDING_PX = 16;
const FILL_ATTR = 'data-feega-fill';
const FILL_CSS = `[${FILL_ATTR}]{flex:1 1 100%;min-width:0}`;
const BLOCK_LEVEL = /^(block|flex|grid|table|list-item|flow-root)/;
const OUT_OF_FLOW = /^(fixed|absolute)$/;
const FIT_CSS = `body{padding:${FIT_PADDING_PX}px!important}`;

const MARKS = [
  { mark: FUNCTION_MARK, matches: (value) => value === true, revive: () => () => undefined },
  { mark: JSX_MARK, matches: (value) => value === true, revive: () => undefined },
  { mark: TEXT_MARK, matches: (value) => typeof value === 'string', revive: (value) => value },
  { mark: DATE_MARK, matches: (value) => typeof value === 'string', revive: (value) => new Date(value) }
];

function reviveValue(value) {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  const marked = MARKS.find(({ mark, matches }) => matches(value[mark]));
  return marked ? marked.revive(value[marked.mark]) : value;
}

export function reviveProps(props) {
  return Object.fromEntries(Object.entries(props ?? {}).map(([name, value]) => [name, reviveValue(value)]));
}

export const rendersNothing = (container) => container.querySelector('*') === null && container.textContent.trim() === '';

function propsFor(base, extra) {
  return reviveProps({ ...base, ...extra });
}

function fillsWidth(win, container) {
  return [...container.children].some((child) => {
    const style = win.getComputedStyle(child);
    return BLOCK_LEVEL.test(style.display) || OUT_OF_FLOW.test(style.position);
  });
}

const TRANSPARENT_PAINT = /^rgba\(.*,\s*0\)$|^transparent$/;

function backdropOf(win) {
  const paints = [win.document.documentElement, win.document.body].filter(Boolean).map((el) => win.getComputedStyle(el).backgroundColor);

  return paints.find((paint) => paint && !TRANSPARENT_PAINT.test(paint)) ?? null;
}

export function runMount({ Target, name, file, props, controlsUrl, win = window, render, giveUpMs = GIVE_UP_MS }) {
  const doc = win.document;
  const container = doc.getElementById('root');
  const backdrop = backdropOf(win);
  const style = doc.createElement('style');
  style.id = CANVAS_ID;
  const fits = new URLSearchParams(win.location.search).has(FIT_PARAM);
  const bare = new URLSearchParams(win.location.search).has(BARE_PARAM);
  style.textContent = bare ? BARE_CSS : (fits ? CANVAS_CSS + FIT_CSS : CANVAS_CSS) + FILL_CSS;
  doc.head.append(style);
  const areaStyle = doc.createElement('style');
  areaStyle.id = AREA_ID;
  let fixed = fixedOf(win.location.search);
  const probing = new URLSearchParams(win.location.search).has(PROBE_PARAM);
  const applyArea = () => (areaStyle.textContent = areaCss(fixed));
  applyArea();
  doc.head.append(areaStyle);
  const markFill = () => container.toggleAttribute(FILL_ATTR, fillsWidth(win, container));
  new win.MutationObserver(markFill).observe(container, { childList: true });
  watchPosts(win, container, () => import('./post-stills.js'));

  const send = (message) => win.parent.postMessage(message, '*');
  const askedControls = () => Promise.resolve().then(() => win.fetch(controlsUrl)).then((r) => r.json()).then((body) => body.controls).catch(() => null);
  let controlsSent = false;
  const sendControls = async () => {
    if (controlsSent) {
      return;
    }
    controlsSent = true;
    send({ type: MOUNT_CONTROLS, controls: await askedControls() });
  };
  const post = (message) => {
    send({ type: MOUNT_STATUS, ...message });
    if (message.status === Status.Failed && message.reason !== Reason.NoExport) {
      void sendControls();
    }
  };
  if (!Target) {
    post({ status: Status.Failed, reason: Reason.NoExport });
    return;
  }

  let ready = false;
  const row = rowOf(win.location.search);
  let current = { props: { ...props, ...propsOfHash(win.location.hash) }, variants: row?.variants ?? null, row };
  const fail = (reason) => post({ status: ready ? Status.Error : Status.Failed, reason });
  const draw = render({ container, fail });

  const breaksMount = (event) => !ready && !HARMLESS_ERROR.test(String(event.message)) && rendersNothing(container);
  win.addEventListener('error', (event) => breaksMount(event) && post({ status: Status.Failed, reason: String(event.message) }));
  win.addEventListener('message', (event) => {
    if (event.data?.type === MOUNT_MEASURE) {
      send({ type: MOUNT_FACTS, facts: measureFrame(win, { width: event.data.width, height: event.data.height }) });
    }
    if (event.data?.type === MOUNT_PROPS) {
      const sentRow = event.data.row ? { variants: event.data.variants, width: event.data.row.width ?? 0, rev: event.data.row.rev ?? '' } : null;
      fixed = { w: Boolean(event.data.row?.fixed?.w), h: Boolean(event.data.row?.fixed?.h) };
      applyArea();
      current = { props: event.data.props ?? current.props, variants: event.data.variants ?? null, row: sentRow };
      draw(current);
      reportAfterRedraw();
    }
  });

  draw(current);
  const started = Date.now();
  let lastControls = null;
  const reportReady = () => {
    const box = container.getBoundingClientRect();
    const padding = fits && !fixed.w && !fixed.h ? FIT_PADDING_PX * 2 : 0;
    const cells = current.row ? cellRects(container) : [];
    const extent = cells.length > 0 ? rowExtent(container) : null;
    const width = extent ? extent.right - box.left : box.width;
    const height = extent ? extent.bottom - box.top : box.height;
    const first = probing ? container.querySelector('[' + CELL_ATTR + ']') : null;
    post({ status: Status.Ready, name, file, controls: lastControls, props: current.props, size: { width: Math.ceil(width) + padding, height: Math.ceil(height) + padding }, natural: { width: Math.ceil(width), height: Math.ceil(height) }, ...(first && { extent: extentOf(first), viewport: { width: win.innerWidth, height: win.innerHeight } }), ...(backdrop && { backdrop }), ...(current.row && { cells, rev: current.row.rev }) });
  };
  const reportAfterRedraw = () => ready && win.setTimeout(reportReady, SETTLE_MS);
  const watchRow = () => {
    if (!current.row || !win.ResizeObserver) {
      return;
    }
    const watcher = new win.ResizeObserver(reportAfterRedraw);
    watcher.observe(container);
    win.document.fonts?.ready.then(reportAfterRedraw);
    return watcher;
  };
  current.row && win.addEventListener('resize', reportAfterRedraw);
  const settle = async () => {
    if (rendersNothing(container)) {
      if (Date.now() - started < giveUpMs) {
        win.setTimeout(settle, SETTLE_MS);
        return;
      }
      post({ status: Status.Failed, reason: Reason.Empty });
      return;
    }
    lastControls = await askedControls();
    ready = true;
    reportReady();
    watchRow();
  };
  win.setTimeout(settle, SETTLE_MS);
}

export function startMount({ react, createRoot, mod, name, file, props, providers, controlsUrl, win = window, giveUpMs }) {
  const { createElement, Component, Fragment } = react;
  const Target = mod[name] ?? mod.default;

  const render = ({ container, fail }) => {
    let version = 0;

    class Boundary extends Component {
      state = { error: null };
      static getDerivedStateFromError(error) {
        return { error };
      }
      componentDidCatch(error) {
        fail(String(error?.message ?? error));
      }
      render() {
        return this.state.error ? null : this.props.children;
      }
    }

    const cell = (variant, current) => createElement('div', { key: variant.label, 'data-feega-variant': variant.label }, createElement(Target, propsFor(current.props, variant.props)));
    const caption = (key, text) => createElement('span', { key, style: { font: `${CAPTION_PX}px system-ui`, color: '#888', whiteSpace: 'nowrap' } }, text);
    const grid = (current) => {
      const { columnName, columns, rows } = gridOf(current.variants);
      const style = { display: 'grid', gridTemplateColumns: `max-content repeat(${columns.length}, 1fr)`, gap: GAP_PX, alignItems: 'center', justifyItems: 'start', width: 'max-content' };
      const head = [createElement('span', { key: 'corner' }), ...columns.map((column) => caption(`c-${column}`, `${columnName}=${column}`))];
      const body = rows.flatMap((row, at) => [caption(`h-${at}`, row.header), ...row.cells.map((variant, i) => (variant ? cell(variant, current) : createElement('span', { key: `x-${at}-${i}` })))]);
      return createElement('div', { style }, ...head, ...body);
    };
    const styled = (css) => Object.fromEntries(css.split(';').map((rule) => rule.split(':')).map(([name, value]) => [name.replace(/-(\w)/g, (_, letter) => letter.toUpperCase()), /^\d+$/.test(value) ? Number(value) : value]));
    const rowCell = (variant, at, current) => {
      const style = { ...styled(ROW_CSS.cell(0)), ...(current.row.width && { width: current.row.width }) };
      const shown = createElement(Target, propsFor(current.props, variant.props));
      const name = createElement('span', { key: 'name', style: { font: `${NAME_PX}px system-ui`, color: NAME_INK, whiteSpace: 'nowrap' } }, variant.label);

      return createElement('div', { key: at, [CELL_ATTR]: variant.label, [INDEX_ATTR]: at, style }, shown, name);
    };
    const row = (current) => createElement('div', { style: styled(ROW_CSS.row) }, ...current.variants.map((variant, at) => rowCell(variant, at, current)));
    const view = (current) => (current.row ? row(current) : current.variants ? grid(current) : createElement(Target, propsFor(current.props)));
    const root = createRoot(container);

    return (current) => root.render(createElement(Boundary, { key: ++version }, createElement(providers ?? Fragment, null, view(current))));
  };

  runMount({ Target, name, file, props, controlsUrl, win, render, giveUpMs });
}
