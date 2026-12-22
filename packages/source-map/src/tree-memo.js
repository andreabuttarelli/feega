import { SOURCE_ATTR, factsOf, familyOf, treeOf } from './runtime.js';
import { movesSource } from './track.js';

const TAGGED = `[${SOURCE_ATTR}]`;
const WATCHED = ['class', 'id', 'style', 'hidden', 'aria-label', 'aria-hidden', 'alt', 'src', SOURCE_ATTR];
const ELEMENT_NODE = 1;
const SHEETS = new Set(['STYLE', 'LINK']);
const REREAD_EACH_TIME = 60;
const TOO_MANY_RECORDS = 5000;

const isElement = (node) => node.nodeType === ELEMENT_NODE;
const isSheet = (node) => SHEETS.has(node.nodeName);
const restyles = ({ target, addedNodes, removedNodes }) => isSheet(target) || [...addedNodes, ...removedNodes].some(isSheet) || (target.parentNode !== null && isSheet(target.parentNode));

export function treeMemo(win, options) {
  const doc = win.document;
  let family = null;
  let facts = new WeakMap();
  let shown = new WeakMap();
  let records = [];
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

  function forget() {
    const heard = [...records, ...changes.takeRecords()];
    records = [];
    if (heard.some(movesSource)) {
      family = null;
    }
    if (heard.length > TOO_MANY_RECORDS || heard.some(restyles)) {
      forgetAll();
      return;
    }
    const near = new Set();
    const under = new Set();
    const styled = new Set();
    for (const { type, target, attributeName, addedNodes } of heard) {
      const element = isElement(target) ? target : target.parentElement;
      element && near.add(element);
      type === 'attributes' && (attributeName === 'style' ? styled : under).add(target);
      addedNodes.forEach((node) => isElement(node) && under.add(node));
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
    changes = new win.MutationObserver((heard) => {
      records = records.length > TOO_MANY_RECORDS ? records : [...records, ...heard];
    });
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
