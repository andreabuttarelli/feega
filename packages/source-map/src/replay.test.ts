import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { performStep } from './replay.js';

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
});
