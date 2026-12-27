import { SOURCE_ATTR, factsOf, familyOf, treeOf } from './runtime.js';
import { movesSource } from './track.js';

const TAGGED = `[${SOURCE_ATTR}]`;
const WATCHED = ['class', 'id', 'style', 'hidden', 'aria-label', 'aria-hidden', 'alt', 'src', SOURCE_ATTR];
const ELEMENT_NODE = 1;
const SHEETS = new Set(['STYLE', 'LINK']);
const REREAD_EACH_TIME = 60;
const TOO_MANY_CHANGED = 5000;

const isElement = (node) => node.nodeType === ELEMENT_NODE;
const isSheet = (node) => SHEETS.has(node.nodeName);
const onPage = (elements) => new Set([...elements].filter((element) => element.isConnected));
const noChanges = () => ({ near: new Set(), under: new Set(), styled: new Set(), all: false });
const restyles = ({ target, addedNodes, removedNodes }) => isSheet(target) || [...addedNodes, ...removedNodes].some(isSheet) || (target.parentNode !== null && isSheet(target.parentNode));

export function treeMemo(win, options) {
  const doc = win.document;
  let family = null;
  let facts = new WeakMap();
  let shown = new WeakMap();
  let changed = noChanges();
  let turn = 0;
  let changes = null;

  function forgetAll() {
    facts = new WeakMap();
    shown = new WeakMap();
  }

  function forgetUnder(element) {
    facts.delete(element);
    element.querySelectorAll(TAGGED).forEach((each) => facts.delete(each));
  }

  function forgetAbove(elements) {
    const done = new Set();
    for (const element of elements) {
      for (let at = element; at && !done.has(at); at = at.parentElement) {
        done.add(at);
        facts.delete(at);
      }
    }
  }

  function showsAsBefore(element) {
    const { display, visibility } = win.getComputedStyle(element);
    const { width, height } = element.getBoundingClientRect();
    const now = `${display}|${visibility}|${width >= 0.5}|${height >= 0.5}`;
    const before = shown.get(element);
    shown.set(element, now);

    return before === now;
  }

  function hear(records) {
    if (records.some(movesSource)) {
      family = null;
    }
    if (changed.all || records.some(restyles)) {
      changed = { ...noChanges(), all: true };
      return;
    }
    for (const { type, target, attributeName, addedNodes } of records) {
      const element = isElement(target) ? target : target.parentElement;
      element && changed.near.add(element);
      type === 'attributes' && (attributeName === 'style' ? changed.styled : changed.under).add(target);
      addedNodes.forEach((node) => isElement(node) && changed.under.add(node));
    }
    if (records.some(({ removedNodes }) => removedNodes.length > 0)) {
      changed = { near: onPage(changed.near), under: onPage(changed.under), styled: onPage(changed.styled), all: false };
    }
    if (changed.near.size + changed.under.size + changed.styled.size > TOO_MANY_CHANGED) {
      changed = { ...noChanges(), all: true };
    }
  }

  function forget() {
    hear(changes.takeRecords());
    const { near, under, styled, all } = changed;
    changed = noChanges();
    if (all) {
      forgetAll();
      return;
    }
    forgetAbove(near);
    styled.forEach((element) => showsAsBefore(element) || under.add(element));
    under.forEach(forgetUnder);
  }

  function rereadSome() {
    const { tagged } = family;
    for (let i = 0; i < Math.min(REREAD_EACH_TIME, tagged.length); i++) {
      facts.delete(tagged[turn % tagged.length]);
      turn += 1;
    }
  }

  function factOf(element, parent) {
    const known = facts.get(element);
    if (known) {
      return known;
    }
    const read = factsOf(element, parent);
    facts.set(element, read);

    return read;
  }

  function watch() {
    changes = new win.MutationObserver(hear);
    changes.observe(doc.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: WATCHED });
  }

  return {
    build() {
      changes ?? watch();
      forget();
      family ??= familyOf(doc);
      rereadSome();

      return treeOf(doc, { ...options, family, factOf });
    },
    forgetAll
  };
}
