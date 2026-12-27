import { redraw } from './mark-dom.js';
import { nextFrame } from './rest.js';
import { ANCHOR_ATTR, MARK_ATTR } from './runtime.js';

export const MARK = 'feega:mark';

const FRAME_MS = 16;
const FRONT = 2147483000;
const EDGE_PX = 2;
const CLOSE_PX = 0.05;
const GLIDE = { duration: 900, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' };
const CALM_QUERY = '(prefers-reduced-motion: reduce)';
const RAISED = ':modal, :popover-open';
const ANCHORED = { top: 'anchor(top)', left: 'anchor(left)', width: 'calc(anchor-size(width) + var(--wider, 0px))', height: 'calc(anchor-size(height) + var(--taller, 0px))', 'position-visibility': 'anchors-visible' };
const LOOSE = { top: '0', left: '0', width: 'var(--wider, 0px)', height: 'var(--taller, 0px)' };
const HOST = { all: 'initial', display: 'block', position: 'fixed', margin: '0', 'pointer-events': 'none' };
const ROOT_STYLE = 'position:absolute;inset:0;';
const PRINT_SHEET = '@media print{:host>*{display:none!important}}';
const WATCHED = { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'style'] };
const STIRS = ['transitionrun', 'transitionend', 'animationstart', 'animationend'];

const anchorName = (number) => `--feega-${number}`;
const centreOf = ({ x, y, width, height }) => ({ x: x + width / 2, y: y + height / 2 });
const insetAt = (gap) => (Math.abs(gap) < EDGE_PX ? EDGE_PX - gap : 0);

function ruleBook(win) {
  const doc = win.document;
  let sheet = null;

  return {
    add(attribute, number) {
      sheet ??= new win.CSSStyleSheet();
      sheet.insertRule(`[${attribute}="${number}"]{}`, sheet.cssRules.length);

      return sheet.cssRules[sheet.cssRules.length - 1];
    },

    drop: (rule) => sheet.deleteRule([...sheet.cssRules].indexOf(rule)),

    keep() {
      if (sheet && !doc.adoptedStyleSheets.includes(sheet)) {
        doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
      }
    }
  };
}

const style = (rule, facts) => Object.entries(facts).forEach(([name, value]) => rule.style.setProperty(name, value, 'important'));

export function pageMarks(win, find) {
  const doc = win.document;
  const anchored = win.CSS?.supports?.('position-anchor', '--feega') === true;
  const rules = ruleBook(win);
  const marks = new Map();
  const anchors = new Map();
  const spare = [];
  let numbers = 0;
  let queued = false;
  let scrolled = false;

  const targetOf = ({ source, index, selector }) => (selector ? doc.querySelector(selector) : find({ source, index }));

  function anchorOf(element) {
    const known = anchors.get(element);
    if (known) {
      return known.name;
    }
    numbers += 1;
    const own = win.getComputedStyle(element).anchorName;
    const name = anchorName(numbers);
    const rule = rules.add(ANCHOR_ATTR, numbers);
    style(rule, { 'anchor-name': own && own !== 'none' ? `${own}, ${name}` : name });
    element.setAttribute(ANCHOR_ATTR, String(numbers));
    anchors.set(element, { name, rule });

    return name;
  }

  function dropUnused() {
    const used = new Set([...marks.values()].map((mark) => mark.target));
    for (const [element, { rule }] of anchors) {
      if (used.has(element)) {
        continue;
      }
      anchors.delete(element);
      element.removeAttribute(ANCHOR_ATTR);
      rules.drop(rule);
    }
  }

  function raise(host, element) {
    if (typeof host.showPopover !== 'function') {
      return;
    }
    if (host.hasAttribute('popover')) {
      host.removeAttribute('popover');
    }
    if (element.closest(RAISED)) {
      host.popover = 'manual';
      host.showPopover();
    }
  }

  function fix(mark, sides) {
    mark.fix = sides;
    style(mark.rule, { translate: `${sides.x}px ${sides.y}px`, '--wider': `${sides.width}px`, '--taller': `${sides.height}px` });
  }

  function attach(mark) {
    const target = targetOf(mark.at);
    if (!mark.host.isConnected) {
      doc.documentElement.append(mark.host);
    }
    if (target === mark.target) {
      return;
    }
    mark.left = mark.glide && mark.target && target ? centreOf(mark.host.getBoundingClientRect()) : null;
    mark.target = target;
    style(mark.rule, { display: target ? 'block' : 'none' });
    if (!target) {
      return;
    }
    fix(mark, { x: 0, y: 0, width: 0, height: 0 });
    raise(mark.host, target);
    if (anchored) {
      style(mark.rule, { 'position-anchor': anchorOf(target) });
    }
  }

  function settle({ mark, box, drawn }) {
    const now = Object.fromEntries(Object.entries(mark.fix).map(([side, px]) => [side, px + box[side] - drawn[side]]));
    if (Object.keys(now).some((side) => Math.abs(now[side] - mark.fix[side]) > CLOSE_PX)) {
      fix(mark, now);
    }
    if (mark.fill) {
      mark.root.style.inset = `${insetAt(box.y + win.scrollY)}px ${insetAt(doc.documentElement.clientWidth - box.x - box.width)}px 0 ${insetAt(box.x)}px`;
    }
    if (mark.left && !win.matchMedia(CALM_QUERY).matches) {
      const to = centreOf(box);
      mark.root.animate([{ translate: `${mark.left.x - to.x}px ${mark.left.y - to.y}px` }, { translate: '0px 0px' }], GLIDE);
    }
    mark.left = null;
  }

  const stirs = (elements) => (doc.getAnimations?.() ?? []).some(({ playState, effect }) => playState === 'running' && elements.some((element) => effect?.target?.contains(element)));

  function place() {
    queued = false;
    rules.keep();
    marks.forEach(attach);
    dropUnused();
    const shown = [...marks.values()].filter((mark) => mark.target);
    if (shown.length === 0) {
      return;
    }
    if (scrolled && anchored) {
      scrolled = false;
      schedule();
      return;
    }
    shown.map((mark) => ({ mark, box: mark.target.getBoundingClientRect(), drawn: mark.host.getBoundingClientRect() })).forEach(settle);
    if (stirs(shown.map((mark) => mark.target))) {
      schedule();
    }
  }

  function schedule() {
    if (queued || marks.size === 0 || doc.readyState !== 'complete') {
      return;
    }
    queued = true;
    (nextFrame(win) ?? ((run) => win.setTimeout(run, FRAME_MS)))(place);
  }

  function create() {
    numbers += 1;
    const host = doc.createElement('div');
    host.setAttribute(MARK_ATTR, String(numbers));
    host.setAttribute('aria-hidden', 'true');
    const shadow = host.attachShadow({ mode: 'open' });
    const sheet = new win.CSSStyleSheet();
    shadow.adoptedStyleSheets = [sheet];
    const root = shadow.appendChild(doc.createElement('div'));
    const rule = rules.add(MARK_ATTR, numbers);
    style(rule, { ...HOST, ...(anchored ? ANCHORED : LOOSE), zoom: String(1 / (doc.documentElement.currentCSSZoom ?? 1)) });

    return { host, root, sheet, rule, css: null, vars: null, target: null, left: null };
  }

  function paint(mark, { css, vars, nodes }) {
    if (mark.css !== css) {
      mark.css = css;
      mark.sheet.replaceSync(PRINT_SHEET + css);
    }
    if (mark.vars !== vars) {
      mark.vars = vars;
      mark.root.style.cssText = ROOT_STYLE + vars;
    }
    redraw(mark.root, nodes);
  }

  function erase(id) {
    const mark = marks.get(id);
    if (!mark) {
      return;
    }
    marks.delete(id);
    mark.target = null;
    style(mark.rule, { display: 'none' });
    mark.root.replaceChildren();
    spare.push(mark);
    dropUnused();
  }

  function onScroll() {
    scrolled = true;
    if (!anchored) {
      schedule();
    }
  }

  win.addEventListener('scroll', onScroll, { capture: true, passive: true });
  win.addEventListener('load', schedule);
  const isMarkHost = (node) => node.nodeType === 1 && node.hasAttribute(MARK_ATTR);
  const pageChanged = (record) => record.type !== 'childList' || [...record.addedNodes, ...record.removedNodes].some((node) => !isMarkHost(node));
  new win.MutationObserver((records) => records.some(pageChanged) && schedule()).observe(doc, WATCHED);
  STIRS.forEach((type) => doc.addEventListener(type, schedule, true));

  return {
    draw({ id, at, order = 0, fill = false, glide = false, picture }) {
      if (picture === null) {
        erase(id);
        return;
      }
      const mark = marks.get(id) ?? spare.pop() ?? create();
      marks.set(id, Object.assign(mark, { at, fill, glide }));
      style(mark.rule, { 'z-index': String(FRONT + order) });
      paint(mark, picture);
      schedule();
    },

    refresh: schedule
  };
}
