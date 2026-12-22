import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { SOURCE_ATTR } from './runtime.js';
import { stampSources } from './framework-meta.js';

const withMeta = (doc: Document, selector: string, file: string) => {
  (doc.querySelector(selector) as unknown as { __svelte_meta: object }).__svelte_meta = { loc: { file, line: 1, column: 0 } };
};

function scansOf(doc: Document) {
  let scans = 0;
  const original = doc.body.querySelectorAll.bind(doc.body);
  doc.body.querySelectorAll = ((selector: string) => (scans++, original(selector))) as typeof doc.body.querySelectorAll;

  return () => scans;
}

describe('stampSources cost', () => {
  it('does not scan again a document nobody changed', () => {
    const doc = new JSDOM('<body><h1>a</h1><p>b</p></body>').window.document;
    withMeta(doc, 'h1', 'A.svelte');
    const scans = scansOf(doc);

    stampSources(doc);
    stampSources(doc);
    stampSources(doc);

    expect(scans()).toBe(1);
  });

  it('still stamps after the observer already delivered the change', async () => {
    const doc = new JSDOM('<body><h1>a</h1></body>').window.document;
    withMeta(doc, 'h1', 'A.svelte');
    stampSources(doc);

    doc.body.insertAdjacentHTML('beforeend', '<h2>later</h2>');
    withMeta(doc, 'h2', 'B.svelte');
    await Promise.resolve();
    stampSources(doc);

    expect(doc.querySelector('h2')?.getAttribute(SOURCE_ATTR)).toBe('B.svelte:1:1');
  });

  it('stamps what was added after the last pass', () => {
    const doc = new JSDOM('<body><h1>a</h1></body>').window.document;
    withMeta(doc, 'h1', 'A.svelte');
    stampSources(doc);

    doc.body.insertAdjacentHTML('beforeend', '<h2>later</h2>');
    withMeta(doc, 'h2', 'B.svelte');
    stampSources(doc);

    expect(doc.querySelector('h2')?.getAttribute(SOURCE_ATTR)).toBe('B.svelte:1:1');
  });
});
