import { captureFull } from './capture.js';
import { SOURCE_ATTR } from './runtime.js';

export const MAX_BRANCHES = 8;
export const MAX_DEPTH = 2;
const LABEL_LENGTH = 40;
const CANDIDATES = '[aria-expanded], [aria-haspopup]:not([aria-haspopup="false"]), summary, [role="tab"], button[aria-controls], [commandfor]';
const SUBMITTERS = new Set(['submit', 'image']);

const Kind = { Menu: 'menu', Details: 'details', Tab: 'tab', Modal: 'modal' };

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

const safe = (el) => !el.disabled && visible(el) && !navigates(el) && !alreadyOpen(el);

const shownCandidates = (doc) => [...doc.querySelectorAll(CANDIDATES)].filter(visible);

export const triggersIn = (doc) => shownCandidates(doc).filter(safe);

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

const signatureOf = (doc) => doc.body.innerHTML;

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

function putBack(win, trigger, kind, selectedTab) {
  closeDialogs(win.document);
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

  async function visit(trigger, parent, level) {
    if (broken || found.length >= MAX_BRANCHES) {
      return;
    }
    const before = signatureOf(doc);
    const kind = kindOf(trigger, doc);
    const known = new Set(shownCandidates(doc));
    const selectedTab = kind === Kind.Tab ? trigger.parentElement?.querySelector('[role="tab"][aria-selected="true"]') : null;
    const box = boxOf(win, trigger);

    trigger.click();
    await pause(win, settle);
    if (signatureOf(doc) === before) {
      return;
    }
    const shot = await captureFull(win, { scale, maxHeight }, render);
    const id = `b${found.length + 1}`;
    found.push({ id, parent, label: labelOf(trigger), kind, src: trigger.getAttribute(SOURCE_ATTR), ...box, png: shot.png, height: shot.height, capped: shot.capped });

    if (level < depth) {
      for (const child of triggersIn(doc).filter((el) => !known.has(el))) {
        await visit(child, id, level + 1);
      }
    }
    putBack(win, trigger, kind, selectedTab);
    await pause(win, settle);
    broken = signatureOf(doc) !== before;
  }

  for (const trigger of triggersIn(doc)) {
    await visit(trigger, null, 1);
  }

  return found;
}
