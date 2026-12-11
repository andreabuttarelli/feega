import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { hiddenNear, hoverOff, hoverOn, shown } from './hover.js';

const STYLE = `<style>.menu{display:none}li:hover > .menu{display:block}.fade{opacity:0}</style>`;

function page(html: string) {
  const win = new JSDOM(`<head>${STYLE}</head><body>${html}</body>`, { url: 'http://localhost/', pretendToBeVisual: true }).window as unknown as Window & typeof globalThis;

  return { win, doc: win.document };
}

describe('hoverOn', () => {
  it('reveals a menu that only the :hover rule shows, and hoverOff hides it again', () => {
    const { win, doc } = page('<nav><ul><li><a id="a">Products</a><ul class="menu" id="m"><li>One</li></ul></li></ul></nav>');
    const link = doc.getElementById('a')!;
    const menu = doc.getElementById('m')!;

    expect(shown(win, menu)).toBe(false);
    hoverOn(win, link);
    expect(shown(win, menu)).toBe(true);
    hoverOff(win, link);
    expect(shown(win, menu)).toBe(false);
    expect(doc.body.innerHTML).not.toContain('data-feega-force');
  });

  it('tells the page the pointer entered, for menus opened by script', () => {
    const { win, doc } = page('<nav><a id="a">Docs</a></nav>');
    const seen: string[] = [];
    for (const type of ['mouseenter', 'mouseover', 'pointerover']) {
      doc.getElementById('a')!.addEventListener(type, () => seen.push(type));
    }

    hoverOn(win, doc.getElementById('a')!);

    expect(seen).toEqual(['pointerover', 'mouseover', 'mouseenter']);
  });
});

describe('hoverOn on a nested item', () => {
  it('also enters the elements around it, as a real pointer does', () => {
    const { win, doc } = page('<ul id="u"><li id="li"><a id="a">Docs</a></li></ul>');
    const entered: string[] = [];
    for (const id of ['u', 'li', 'a']) {
      doc.getElementById(id)!.addEventListener('mouseenter', () => entered.push(id));
    }

    hoverOn(win, doc.getElementById('a')!);

    expect(entered).toEqual(['u', 'li', 'a']);
  });

  it('leaves them again on hoverOff', () => {
    const { win, doc } = page('<ul id="u"><li id="li"><a id="a">Docs</a></li></ul>');
    const left: string[] = [];
    for (const id of ['li', 'a']) {
      doc.getElementById(id)!.addEventListener('mouseleave', () => left.push(id));
    }

    hoverOn(win, doc.getElementById('a')!);
    hoverOff(win, doc.getElementById('a')!);

    expect(left).toEqual(['a', 'li']);
  });
});

describe('hiddenNear', () => {
  it('finds the hidden menu next to an item and ignores visible blocks', () => {
    const { win, doc } = page('<nav><li><a id="a">A</a><ul class="menu" id="m"><li><a>x</a></li></ul><div id="v">shown</div></li></nav>');

    expect(hiddenNear(win, doc.getElementById('a')!).map((m) => m.id)).toEqual(['m']);
  });

  it('counts a transparent menu as hidden', () => {
    const { win, doc } = page('<nav><li><a id="a">A</a><div class="fade" id="m"><a>x</a></div></li></nav>');

    expect(hiddenNear(win, doc.getElementById('a')!).map((m) => m.id)).toEqual(['m']);
  });

  it('finds nothing for an item with no menu beside it', () => {
    const { win, doc } = page('<nav><li><a id="a">A</a></li></nav>');

    expect(hiddenNear(win, doc.getElementById('a')!)).toEqual([]);
  });
});
