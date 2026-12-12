import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { openPath, performStep } from './replay.js';

function page(html: string) {
  const win = new JSDOM(`<body>${html}</body>`, { url: 'http://localhost:5173/' }).window as unknown as Window & typeof globalThis;

  return { win, doc: win.document };
}

describe('performStep', () => {
  it('clicks the element found by its source', () => {
    const { win, doc } = page('<button data-feega-src="a.svelte:2:1" id="b">Go</button>');
    let clicks = 0;
    doc.getElementById('b')!.addEventListener('click', () => clicks++);

    expect(performStep(win, { kind: 'click', src: 'a.svelte:2:1' })).toBe(true);
    expect(clicks).toBe(1);
  });

  it('types into a field and tells the page, the way a user would', () => {
    const { win, doc } = page('<input data-feega-src="a.svelte:3:1" id="i">');
    const seen: string[] = [];
    doc.getElementById('i')!.addEventListener('input', () => seen.push('input'));
    doc.getElementById('i')!.addEventListener('change', () => seen.push('change'));

    expect(performStep(win, { kind: 'input', src: 'a.svelte:3:1', value: 'Acme' })).toBe(true);
    expect((doc.getElementById('i') as HTMLInputElement).value).toBe('Acme');
    expect(seen).toEqual(['input', 'change']);
  });

  it('fails a typing step when the element at that source is no field', () => {
    const { win } = page('<button data-feega-src="a.svelte:3:1">Go</button>');

    expect(performStep(win, { kind: 'input', src: 'a.svelte:3:1', value: 'Acme' })).toBe(false);
  });

  it('reports a missing element as a failed step', () => {
    const { win } = page('<p>nothing</p>');

    expect(performStep(win, { kind: 'click', src: 'gone.svelte:1:1' })).toBe(false);
  });

  it('fails a step that has no source to look for', () => {
    const { win } = page('<button>Go</button>');

    expect(performStep(win, { kind: 'click', src: null })).toBe(false);
  });

  it('does nothing and succeeds for a navigation, which the driver handles', () => {
    const { win } = page('');

    expect(performStep(win, { kind: 'navigate', src: null })).toBe(true);
  });

  it('ignores an element that is hidden, as a user could not click it', () => {
    const { win } = page('<button data-feega-src="a.svelte:2:1" hidden>Go</button>');

    expect(performStep(win, { kind: 'click', src: 'a.svelte:2:1' })).toBe(false);
  });

  it('finds the nth element of a source shared by a list, even when it is hidden', () => {
    const { win, doc } = page('<ul><li><a data-feega-src="n.svelte:1:1" id="a">A</a></li><li hidden><a data-feega-src="n.svelte:1:1" id="b">B</a></li></ul>');
    const clicked: string[] = [];
    doc.addEventListener('click', (e) => clicked.push((e.target as Element).id));

    expect(performStep(win, { kind: 'click', src: 'n.svelte:1:1', nth: 1 })).toBe(true);
    expect(clicked).toEqual(['b']);
  });

  it('hovers an element the way a pointer would and leaves it hovered', () => {
    const { win, doc } = page('<style>.m{display:none}li:hover .m{display:block}</style><li><a data-feega-src="h.svelte:1:1" id="a">A</a><ul class="m" id="m"><li>x</li></ul></li>');

    expect(performStep(win, { kind: 'hover', src: 'h.svelte:1:1', nth: 0 })).toBe(true);
    expect(win.getComputedStyle(doc.getElementById('m')!).display).toBe('block');
  });
});

describe('openPath', () => {
  it('runs the steps in order and says it worked', async () => {
    const { win, doc } = page('<button data-feega-src="a:1:1" id="a">A</button><button data-feega-src="b:1:1" id="b">B</button>');
    const order: string[] = [];
    doc.addEventListener('click', (e) => order.push((e.target as Element).id));

    const result = await new Promise((resolve) => openPath(win, [{ kind: 'click', src: 'a:1:1', nth: 0 }, { kind: 'click', src: 'b:1:1', nth: 0 }], resolve));

    expect(order).toEqual(['a', 'b']);
    expect(result).toEqual({ ok: true });
  });

  it('stops at the first step it cannot find', async () => {
    const { win, doc } = page('<button data-feega-src="b:1:1" id="b">B</button>');
    const order: string[] = [];
    doc.addEventListener('click', (e) => order.push((e.target as Element).id));

    const result = await new Promise((resolve) => openPath(win, [{ kind: 'click', src: 'gone:1:1', nth: 0 }, { kind: 'click', src: 'b:1:1', nth: 0 }], resolve));

    expect(order).toEqual([]);
    expect(result).toEqual({ ok: false });
  });
});
