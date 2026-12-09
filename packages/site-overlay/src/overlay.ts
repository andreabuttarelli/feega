import { flat } from '@feega/site-text/flat';
import { Verdict } from '@feega/site-text/match';
import { createDrafts, occurrenceOf, ownTextOf } from './drafts';
import { HOST_TAG, textNodesOf, wrapped } from './page-texts';

export type OverlayField = { id: string; text: string; verdict: Verdict; note: string; inline?: boolean };

export type Hooks = { pick: (id: string) => void; edit: (id: string, text: string) => void };

export type Overlay = { load: (fields: OverlayField[]) => void; draft: (id: string, text: string) => void; reset: (id: string) => void; rebase: (id: string, text: string) => void; focus: (id: string) => void };

type Entry = { field: OverlayField; el: HTMLElement; nth: number };

type Session = { entry: Entry; before: string };

const MARK = 'data-feega';
const ACTIVE = 'data-feega-active';
const EDITING = 'data-feega-editing';
const HINT = 'data-feega-hint';
const HINT_TEXT = 'Set by the developer';
const HINT_GAP = 6;
const HINT_HEIGHT = 22;
const PLAIN = 'plaintext-only';
const ENTER = 'Enter';
const ESCAPE = 'Escape';
const ECHO_WAIT_MS = 400;
const ACCENT = '#ff5100';
const GREY = '#8a8a8a';
const OBSERVE = { childList: true, subtree: true, characterData: true };

const STYLE = `
[${MARK}="${Verdict.Editable}"], [${MARK}="${Verdict.Shared}"] { cursor: pointer; }
[${MARK}="${Verdict.Editable}"]:hover, [${MARK}="${Verdict.Shared}"]:hover { outline: 2px solid ${ACCENT}; outline-offset: 2px; }
[${MARK}="${Verdict.Locked}"]:hover { outline: 1px solid ${GREY}; outline-offset: 2px; cursor: not-allowed; }
[${ACTIVE}] { outline: 2px solid ${ACCENT} !important; outline-offset: 3px; }
[${EDITING}] { outline: 2px solid ${ACCENT} !important; outline-offset: 3px; cursor: text; }
[${HINT}] { position: fixed; z-index: 2147483647; padding: 3px 7px; border-radius: 6px; background: rgb(30 30 30 / 0.82); color: #fff; font: 11px/1.3 system-ui, sans-serif; pointer-events: none; }
`;

const TEXT_NODE = 3;

function addStyle(doc: Document, css: string) {
  const view = doc.defaultView!;
  if (!('replaceSync' in view.CSSStyleSheet.prototype)) {
    const style = doc.createElement('style');
    style.textContent = css;
    doc.head.append(style);

    return;
  }
  const sheet = new view.CSSStyleSheet();
  sheet.replaceSync(css);
  doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
}

export function mountOverlay(doc: Document, hooks: Hooks): Overlay {
  const entries = new Map<Element, Entry>();
  const byId = new Map<string, Entry>();
  const drafts = createDrafts(doc);
  const view = doc.defaultView!;
  const observer = new view.MutationObserver(() => reapply());
  let active: Element | null = null;
  let session: Session | null = null;
  let hint: HTMLElement | null = null;
  let awaiting: Entry | null = null;
  let starting: Entry | null = null;

  addStyle(doc, STYLE);

  function reapply() {
    observer.disconnect();
    drafts.apply();
    observer.observe(doc.body, OBSERVE);
  }

  function entryAt(target: EventTarget | null): Entry | null {
    for (let element = target as Element | null; element; element = element.parentElement) {
      const entry = entries.get(element);
      if (entry) {
        return entry;
      }
    }

    return null;
  }

  function onClick(event: Event) {
    const entry = entryAt(event.target);
    if (!entry || session?.entry === entry) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if ((event as MouseEvent).detail > 1) {
      return;
    }
    awaiting = entry;
    hooks.pick(entry.field.id);
  }

  const typeable = (entry: Entry) => entry.field.verdict !== Verdict.Locked && entry.field.inline !== false && entry.el.children.length === 0;

  function finish() {
    const done = session!;
    session = null;
    done.entry.el.removeAttribute('contenteditable');
    done.entry.el.removeAttribute(EDITING);
    observer.observe(doc.body, OBSERVE);

    return done;
  }

  function commit() {
    const text = flat(session!.entry.el.textContent ?? '');
    const { entry, before } = finish();
    flat(before) === text || hooks.edit(entry.field.id, text);
  }

  function cancel() {
    const { entry, before } = finish();
    entry.el.textContent = before;
  }

  function begin(entry: Entry) {
    starting = null;
    if (session || !entry.el.isConnected) {
      return;
    }
    hideHint();
    observer.disconnect();
    session = { entry, before: entry.el.textContent ?? '' };
    entry.el.setAttribute('contenteditable', PLAIN);
    entry.el.setAttribute(EDITING, '');
    entry.el.focus();
    view.getSelection()?.selectAllChildren(entry.el);
  }

  function onDoubleClick(event: Event) {
    const entry = entryAt(event.target);
    if (!entry || session || !typeable(entry)) {
      return;
    }
    event.preventDefault();
    if (!awaiting) {
      begin(entry);

      return;
    }
    starting = entry;
    view.setTimeout(() => starting === entry && begin(entry), ECHO_WAIT_MS);
  }

  function onKey(event: Event) {
    const { key, shiftKey } = event as KeyboardEvent;
    if (!session || !session.entry.el.contains(event.target as Node) || (key !== ENTER && key !== ESCAPE) || shiftKey) {
      return;
    }
    event.preventDefault();
    key === ENTER ? commit() : cancel();
  }

  function onBlur(event: Event) {
    session && event.target === session.entry.el && commit();
  }

  function hideHint() {
    hint?.remove();
    hint = null;
  }

  function onOver(event: Event) {
    const entry = entryAt(event.target);
    if (!entry || entry.field.verdict !== Verdict.Locked || hint) {
      return;
    }
    const box = entry.el.getBoundingClientRect();
    hint = doc.createElement(HOST_TAG);
    hint.setAttribute(HINT, '');
    hint.textContent = HINT_TEXT;
    hint.style.left = `${Math.max(HINT_GAP, box.left)}px`;
    hint.style.top = `${Math.max(HINT_GAP, box.top - HINT_HEIGHT - HINT_GAP)}px`;
    doc.body.append(hint);
  }

  function attach(node: Text, field: OverlayField) {
    const nth = occurrenceOf(doc, node);
    const parent = node.parentElement!;
    const mixed = [...parent.childNodes].filter((child) => child.nodeType === TEXT_NODE && flat((child as Text).data)).length > 1;
    const el = mixed ? wrapped(node) : parent;
    const entry = { field, el, nth };
    entries.set(el, entry);
    byId.set(field.id, entry);
    el.setAttribute(MARK, field.verdict);
    if (field.note && !el.getAttribute('title')) {
      el.setAttribute('title', field.note);
    }
    if (field.verdict !== Verdict.Locked) {
      drafts.track(field.id, el, field.text, nth);
    }
  }

  function load(fields: OverlayField[]) {
    const seen = new Map<string, number>();
    const nodes = textNodesOf(doc);
    for (const field of fields) {
      const nth = seen.get(field.text) ?? 0;
      seen.set(field.text, nth + 1);
      const node = nodes.filter((candidate) => flat(candidate.data) === field.text)[nth];
      if (node && !byId.has(field.id)) {
        attach(node, field);
      }
    }
    observer.observe(doc.body, OBSERVE);
  }

  function draft(id: string, text: string) {
    const entry = byId.get(id);
    if (!entry || entry.field.verdict === Verdict.Locked) {
      return;
    }
    drafts.set(id, flat(text));
    reapply();
  }

  function reset(id: string) {
    const entry = byId.get(id);
    const node = entry && ownTextOf(entry.el);
    if (!entry || !node) {
      return;
    }
    drafts.set(id, entry.field.text);
    observer.disconnect();
    node.data = node.data.replace(flat(node.data), entry.field.text);
    observer.observe(doc.body, OBSERVE);
  }

  function rebase(id: string, text: string) {
    const entry = byId.get(id);
    if (!entry || entry.field.verdict === Verdict.Locked) {
      return;
    }
    drafts.drop(id);
    entry.field = { ...entry.field, text: flat(text) };
    drafts.track(id, entry.el, entry.field.text, entry.nth);
  }

  function focus(id: string) {
    active?.removeAttribute(ACTIVE);
    active = byId.get(id)?.el ?? null;
    active?.setAttribute(ACTIVE, '');
    active?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    awaiting = null;
    starting && starting === byId.get(id) && begin(starting);
  }

  doc.addEventListener('click', onClick, true);
  doc.addEventListener('dblclick', onDoubleClick, true);
  doc.addEventListener('keydown', onKey, true);
  doc.addEventListener('blur', onBlur, true);
  doc.addEventListener('mouseover', onOver, true);
  doc.addEventListener('mouseout', hideHint, true);

  return { load, draft, reset, rebase, focus };
}
