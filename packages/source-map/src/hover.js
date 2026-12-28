import { forceElement, forceState } from './forced-state.js';

const ENTER = ['pointerover', 'pointerenter', 'mouseover', 'mouseenter'];
const LEAVE = ['pointerout', 'pointerleave', 'mouseout', 'mouseleave'];
const DOES_NOT_BUBBLE = new Set(['pointerenter', 'pointerleave', 'mouseenter', 'mouseleave']);
const HOVER = 'hover';
const MENUS = 'ul, ol, [role="menu"], [role="listbox"], nav, div, section';
const ITEMS = 'a, button, [role="menuitem"]';

const fire = (win, el, types) => types.forEach((type) => el.dispatchEvent(new win.MouseEvent(type, { bubbles: !DOES_NOT_BUBBLE.has(type), cancelable: true, view: win })));

const hovering = new WeakMap();

const stackOf = (doc) => {
  if (!hovering.has(doc)) {
    hovering.set(doc, []);
  }

  return hovering.get(doc);
};

const chainOf = (el) => {
  const chain = [];
  for (let node = el; node; node = node.parentElement) {
    chain.push(node);
  }

  return chain;
};

const heldBy = (stack) => new Set(stack.flatMap(chainOf));

function fireOn(win, target, nodes, types) {
  fire(win, target, types.filter((type) => !DOES_NOT_BUBBLE.has(type)));
  nodes.forEach((node) => fire(win, node, types.filter((type) => DOES_NOT_BUBBLE.has(type))));
}

export function hoverOn(win, el) {
  const stack = stackOf(el.ownerDocument);
  const held = heldBy(stack);
  const fresh = chainOf(el).filter((node) => !held.has(node));
  stack.push(el);
  forceElement(el.ownerDocument, el, HOVER);
  fireOn(win, el, fresh.reverse(), ENTER);
  el.focus?.({ preventScroll: true });
}

export function hoverOff(win, el) {
  const doc = el.ownerDocument;
  const stack = stackOf(doc);
  const at = stack.lastIndexOf(el);
  if (at >= 0) {
    stack.splice(at, 1);
  }
  const held = heldBy(stack);
  el.blur?.();
  fireOn(win, el, chainOf(el).filter((node) => !held.has(node)), LEAVE);
  const back = stack.at(-1);
  back ? forceElement(doc, back, HOVER) : forceState(doc, '', null);
}

export function shown(win, el) {
  for (let node = el; node; node = node.parentElement) {
    const style = win.getComputedStyle(node);
    if (style.display === 'none' || style.opacity === '0') {
      return false;
    }
  }

  return win.getComputedStyle(el).visibility !== 'hidden';
}

export const menusOf = (doc) => [...doc.querySelectorAll(MENUS)].filter((menu) => menu.querySelector(ITEMS));

export function hiddenNear(win, el) {
  const scope = el.parentElement;
  if (!scope) {
    return [];
  }

  return [...scope.querySelectorAll(MENUS)].filter((menu) => menu !== el && !menu.contains(el) && menu.querySelector(ITEMS) && !shown(win, menu));
}

export function settleMotion(el) {
  el.parentElement?.getAnimations?.({ subtree: true }).forEach((animation) => animation.finish());
}
