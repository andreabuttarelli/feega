import { captureFull } from './capture.js';
import { stampSources } from './framework-meta.js';
import { hiddenNear, hoverOff, hoverOn, settleMotion, shown } from './hover.js';
import { signatureOf } from './replay.js';
import { SOURCE_ATTR } from './runtime.js';
import { nameOf, roleOf } from './step-match.js';

export const MAX_BRANCHES = 8;
export const MAX_DEPTH = 3;
const LABEL_LENGTH = 40;
const CANDIDATES = '[aria-expanded], [aria-haspopup]:not([aria-haspopup="false"]), summary, [role="tab"], button[aria-controls], [commandfor], [role="menuitem"]';
const HOVER_HOSTS = 'a, button, [role="menuitem"], [aria-haspopup], [tabindex], li > span';
const NAV_AREAS = 'nav, header, [role="menubar"], [role="navigation"], [role="menu"]';
export const MAX_PROBES = 24;
const DESTRUCTIVE = /delete|remove|sign.?out|log.?out|destroy|archive/i;
const SUBMITTERS = new Set(['submit', 'image']);

const Kind = { Menu: 'menu', Details: 'details', Tab: 'tab', Modal: 'modal' };
const Act = { Click: 'click', Hover: 'hover' };

const visible = (el) => (el.checkVisibility ? el.checkVisibility() : !el.closest('[hidden]'));

function navigates(el) {
  if (el.tagName === 'A') {
    return el.hasAttribute('href') && !el.getAttribute('href').startsWith('#');
  }
  if (el.tagName === 'INPUT') {
    return SUBMITTERS.has(el.type);
  }

  return el.tagName === 'BUTTON' && Boolean(el.form) && !['button', 'reset'].includes(el.getAttribute('type'));
}

const alreadyOpen = (el) => el.getAttribute('aria-expanded') === 'true' || el.getAttribute('aria-selected') === 'true' || el.closest('details')?.open === true;

const harmless = (el) => !DESTRUCTIVE.test(el.textContent) && !DESTRUCTIVE.test(el.getAttribute('aria-label') ?? '');

const safe = (el) => !el.disabled && visible(el) && !navigates(el) && !alreadyOpen(el) && harmless(el);

const shownCandidates = (doc) => [...doc.querySelectorAll(CANDIDATES)].filter(visible);

export const triggersIn = (doc) => shownCandidates(doc).filter(safe);

const hoverHostsIn = (win) => [...win.document.querySelectorAll(HOVER_HOSTS)].filter((el) => el.closest(NAV_AREAS) && visible(el));

const byPage = (a, b) => (a.compareDocumentPosition(b) & 4 ? -1 : 1);

const candidatesIn = (win) => [...new Set([...shownCandidates(win.document), ...hoverHostsIn(win)])].sort(byPage);

const clickable = (el) => el.matches(CANDIDATES) && safe(el);

const NO_PLACE = -1;

function placeOf(doc, el) {
  const src = el.getAttribute(SOURCE_ATTR);
  const nth = src ? [...doc.querySelectorAll(`[${SOURCE_ATTR}="${src}"]`)].indexOf(el) : NO_PLACE;

  return { src, nth, role: roleOf(el), name: nameOf(el) };
}

function kindOf(el, doc) {
  if (el.tagName === 'SUMMARY') {
    return Kind.Details;
  }
  if (el.getAttribute('role') === 'tab') {
    return Kind.Tab;
  }
  const controlled = doc.getElementById(el.getAttribute('aria-controls') ?? '');

  return el.getAttribute('aria-haspopup') === 'dialog' || controlled?.tagName === 'DIALOG' ? Kind.Modal : Kind.Menu;
}

const labelOf = (el) => (el.getAttribute('aria-label') || el.textContent.replace(/\s+/g, ' ').trim() || el.id || el.tagName.toLowerCase()).slice(0, LABEL_LENGTH);

const pause = (win, ms) => new Promise((resolve) => win.setTimeout(resolve, ms));

function boxOf(win, el) {
  const box = el.getBoundingClientRect();

  return { x: box.left + win.scrollX, y: box.top + win.scrollY, w: box.width, h: box.height };
}

function closeDialogs(doc) {
  for (const dialog of doc.querySelectorAll('dialog[open]')) {
    typeof dialog.close === 'function' ? dialog.close() : dialog.removeAttribute('open');
  }
}

function putBack(win, trigger, kind, selectedTab, act) {
  closeDialogs(win.document);
  if (act === Act.Hover) {
    hoverOff(win, trigger);
    return;
  }
  if (kind === Kind.Tab) {
    selectedTab?.click();
    return;
  }
  if (kind === Kind.Details) {
    trigger.click();
    return;
  }
  if (trigger.getAttribute('aria-expanded') === 'true') {
    trigger.click();
  }
}

export async function branchesOf(win, { scale, maxHeight, settle, depth = MAX_DEPTH }, render) {
  const doc = win.document;
  const found = [];
  let broken = false;

  let probes = 0;

  async function reveal(trigger, before) {
    const menus = hiddenNear(win, trigger);
    if (menus.length > 0 || probes++ < MAX_PROBES) {
      hoverOn(win, trigger);
      await pause(win, settle);
      if (menus.some((menu) => shown(win, menu)) || signatureOf(doc) !== before) {
        settleMotion(trigger);
        return Act.Hover;
      }
      hoverOff(win, trigger);
    }
    if (!clickable(trigger)) {
      return null;
    }
    trigger.click();
    await pause(win, settle);

    return signatureOf(doc) === before ? null : Act.Click;
  }

  async function reopen(trigger, act) {
    if (act === Act.Hover) {
      hoverOn(win, trigger);
    } else if (trigger.getAttribute('aria-expanded') !== 'true') {
      trigger.click();
    }
    await pause(win, settle);
  }

  async function visit(trigger, parent, level, again) {
    if (broken || found.length >= MAX_BRANCHES) {
      return;
    }
    const before = signatureOf(doc);
    const kind = kindOf(trigger, doc);
    const known = new Set(candidatesIn(win));
    const selectedTab = kind === Kind.Tab ? trigger.parentElement?.querySelector('[role="tab"][aria-selected="true"]') : null;
    const box = boxOf(win, trigger);
    stampSources(doc);
    const place = placeOf(doc, trigger);
    const act = await reveal(trigger, before);
    if (act === null) {
      return;
    }
    const shot = await captureFull(win, { scale, maxHeight }, render);
    const id = `b${found.length + 1}`;
    found.push({ id, parent, label: labelOf(trigger), kind, src: trigger.getAttribute(SOURCE_ATTR), step: { ...place, act, opens: kind }, ...box, png: shot.png, height: shot.height, capped: shot.capped });

    if (level < depth) {
      const reopenThis = () => reopen(trigger, act);
      for (const child of candidatesIn(win).filter((el) => !known.has(el))) {
        if (!visible(child)) {
          await reopenThis();
        }
        await visit(child, id, level + 1, reopenThis);
      }
    }
    putBack(win, trigger, kind, selectedTab, act);
    await pause(win, settle);
    if (signatureOf(doc) !== before && again) {
      await again();
    }
    broken = signatureOf(doc) !== before;
  }

  for (const trigger of candidatesIn(win)) {
    await visit(trigger, null, 1, null);
  }

  return found;
}
