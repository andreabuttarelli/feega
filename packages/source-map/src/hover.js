import { forceElement, forceState } from './forced-state.js';

const ENTER = ['pointerover', 'pointerenter', 'mouseover', 'mouseenter'];
const LEAVE = ['pointerout', 'pointerleave', 'mouseout', 'mouseleave'];
const DOES_NOT_BUBBLE = new Set(['pointerenter', 'pointerleave', 'mouseenter', 'mouseleave']);
const HOVER = 'hover';
const MENUS = 'ul, ol, [role="menu"], [role="listbox"], nav, div, section';
const ITEMS = 'a, button, [role="menuitem"]';

const fire = (win, el, types) => types.forEach((type) => el.dispatchEvent(new win.MouseEvent(type, { bubbles: !DOES_NOT_BUBBLE.has(type), cancelable: true, view: win })));

export function hoverOn(win, el) {
  forceElement(el.ownerDocument, el, HOVER);
  fire(win, el, ENTER);
  el.focus?.({ preventScroll: true });
}

export function hoverOff(win, el) {
  el.blur?.();
  fire(win, el, LEAVE);
  forceState(el.ownerDocument, '', null);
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
