import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import { treeOf } from './runtime.js';
import { treeMemo } from './tree-memo.js';

const ROWS = 200;
const rows = Array.from({ length: ROWS }, (_, i) => `<p class="row" data-feega-src="src/Row.svelte:${i + 2}:1">Row ${i}</p>`).join('');

function crowded() {
  const win = new JSDOM(`<head><style id="app">.gone { display: none; }</style></head><body><main data-feega-src="src/Page.svelte:1:1"><section data-feega-src="src/Page.svelte:2:1">${rows}</section><i id="dot" data-feega-src="src/Page.svelte:3:1"></i></main></body>`).window;
  const memo = treeMemo(win as unknown as Window, { bare: false });

  return { win, doc: win.document, memo, whole: () => treeOf(win.document) };
}

describe('the page tree read again after a change', () => {
  it('reads a few elements, not the whole page, when one dot blinks', () => {
    const { win, doc, memo } = crowded();
    memo.build();
    memo.build();
    const reads = vi.spyOn(win, 'getComputedStyle');

    doc.getElementById('dot')!.setAttribute('style', 'width: 9px');
    memo.build();

    expect(reads.mock.calls.length).toBeLessThan(ROWS);
  });

  const CHANGES: Record<string, (doc: Document) => void> = {
    'a text': (doc) => (doc.querySelector('.row')!.textContent = 'Hello'),
    'a text node': (doc) => ((doc.querySelector('.row')!.firstChild as Text).data = 'Hello'),
    'a class that hides what is inside': (doc) => (doc.querySelector('section')!.className = 'gone'),
    'a style that hides what is inside': (doc) => doc.querySelector('section')!.setAttribute('style', 'visibility: hidden'),
    'a stylesheet': (doc) => (doc.getElementById('app')!.textContent = '.row { display: flex; }'),
    'a new stylesheet': (doc) => doc.head.insertAdjacentHTML('beforeend', '<style>.row { visibility: hidden; }</style>'),
    'an element added': (doc) => doc.querySelector('section')!.insertAdjacentHTML('afterbegin', '<h2 data-feega-src="src/Title.svelte:1:1">Title</h2>'),
    'an element removed': (doc) => doc.querySelector('.row')!.remove(),
    'an element moved into another component': (doc) => doc.querySelector('main')!.append(doc.querySelector('.row')!),
    'a source stamped later': (doc) => doc.querySelector('.row')!.setAttribute('data-feega-src', 'src/Other.svelte:9:9'),
    'aria-hidden above': (doc) => doc.querySelector('section')!.setAttribute('aria-hidden', 'true')
  };

  it.each(Object.entries(CHANGES))('gives the same tree as a whole read after %s', async (_, change) => {
    const { doc, memo, whole } = crowded();
    memo.build();

    change(doc);
    expect(memo.build()).toEqual(whole());

    await Promise.resolve();
    change(doc);
    await Promise.resolve();
    expect(memo.build()).toEqual(whole());
  });

  it('keeps the same object for an element nobody touched', () => {
    const { doc, memo } = crowded();
    memo.build();
    const seenOfLast = () => (memo.build()[0] as { children: { children: { children: { seen: object }[] }[] }[] }).children.at(-1)!.children[0].children[0].seen;
    for (let i = 0; i < 10; i++) {
      memo.build();
    }
    const before = seenOfLast();

    doc.getElementById('dot')!.setAttribute('style', 'width: 9px');

    expect([before]).toContainEqual(seenOfLast());
  });

  it('sees in the end what no change of the page announced', () => {
    const { doc, memo, whole } = crowded();
    memo.build();

    (doc.styleSheets[0] as CSSStyleSheet).insertRule('.row { display: flex; }', 0);
    for (let i = 0; i < 6; i++) {
      memo.build();
    }

    expect(memo.build()).toEqual(whole());
  });

  it('lets go of what left the page when nobody reads the tree again', async () => {
    setFlagsFromString('--expose-gc');
    const collect = runInNewContext('gc') as () => void;
    const { doc, memo } = crowded();
    memo.build();
    const gone: WeakRef<Element>[] = [];

    for (let round = 0; round < 5; round++) {
      const page = doc.createElement('article');
      page.innerHTML = '<video></video>';
      doc.body.append(page);
      gone.push(new WeakRef(page));
      await new Promise((done) => setTimeout(done));
      doc.body.lastElementChild!.remove();
      await new Promise((done) => setTimeout(done));
    }
    collect();
    await new Promise((done) => setTimeout(done));
    collect();

    expect(gone.slice(0, -1).filter((one) => one.deref()).length).toBe(0);
  });
});
