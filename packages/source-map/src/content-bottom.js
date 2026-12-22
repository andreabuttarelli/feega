const CLIPPING = new Set(['hidden', 'clip', 'scroll', 'auto']);
const LEAF_TAGS = new Set(['svg', 'canvas', 'img', 'video', 'iframe', 'picture']);
const SAME_PIXEL = 1;

const px = (value) => Number.parseFloat(value) || 0;

const kidsOf = (win, el) =>
  [...(el.children ?? [])].flatMap((kid) => {
    const style = win.getComputedStyle(kid);
    if (style.display === 'none' || style.position === 'fixed') {
      return [];
    }

    return style.display === 'contents' ? kidsOf(win, kid) : [kid];
  });

const marginOf = (win, el) => px(win.getComputedStyle(el).marginBottom);

function settled(win, el, floor) {
  const rect = el.getBoundingClientRect();
  if (rect.bottom < floor - SAME_PIXEL) {
    return rect.bottom;
  }

  const kids = LEAF_TAGS.has(el.tagName?.toLowerCase()) ? [] : kidsOf(win, el);
  if (kids.length === 0) {
    return rect.bottom;
  }

  const style = win.getComputedStyle(el);
  const inner = Math.max(...kids.map((kid) => settled(win, kid, floor) + marginOf(win, kid)));
  const grown = inner + px(style.paddingBottom) + px(style.borderBottomWidth);

  return CLIPPING.has(style.overflowY) ? Math.min(grown, rect.bottom) : grown;
}

export function contentBottom(win) {
  const body = win.document.body;
  if (!body) {
    return null;
  }

  return Math.ceil(settled(win, body, win.innerHeight) + marginOf(win, body) + (win.scrollY || 0));
}
