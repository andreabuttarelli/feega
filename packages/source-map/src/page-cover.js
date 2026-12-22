export const COVER_ATTR = 'data-feega-cover';

const COVER_STYLE = 'all:initial;display:block;position:fixed;inset:0;z-index:2147483647;cursor:pointer;will-change:transform';
const SCROLLS = /auto|scroll|overlay/;

const isCover = (element) => element?.hasAttribute?.(COVER_ATTR) === true;

export function elementUnder(doc, x, y) {
  const top = doc.elementFromPoint(x, y);

  return isCover(top) ? (doc.elementsFromPoint(x, y).find((element) => !isCover(element)) ?? null) : top;
}

function scrollsItself(win, element) {
  const wide = element.scrollWidth > element.clientWidth;
  const tall = element.scrollHeight > element.clientHeight;
  if (!wide && !tall) {
    return false;
  }
  const style = win.getComputedStyle(element);

  return (wide && SCROLLS.test(style.overflowX)) || (tall && SCROLLS.test(style.overflowY));
}

function scrollerOf(win, element) {
  const { documentElement, scrollingElement } = win.document;
  for (let at = element; at && at !== documentElement; at = at.parentElement) {
    if (at !== scrollingElement && scrollsItself(win, at)) {
      return at;
    }
  }

  return null;
}

export function coverPage(win) {
  const doc = win.document;
  let cover = null;
  let scroller = null;

  function place() {
    if (cover && !cover.isConnected && doc.readyState === 'complete') {
      doc.documentElement.append(cover);
    }
  }

  function letThrough(through) {
    const events = through ? 'none' : 'auto';
    if (cover && cover.style.pointerEvents !== events) {
      cover.style.pointerEvents = events;
    }
  }

  win.addEventListener('load', place);

  return {
    on() {
      cover = doc.createElement('div');
      cover.setAttribute(COVER_ATTR, '');
      cover.setAttribute('aria-hidden', 'true');
      cover.style.cssText = COVER_STYLE;
      place();
    },

    off() {
      cover?.remove();
      cover = null;
      scroller = null;
    },

    aim({ x, y }) {
      place();
      scroller = scrollerOf(win, elementUnder(doc, x, y));
      letThrough(scroller !== null);
    },

    scroller: () => (scroller?.isConnected ? scroller : null)
  };
}
