import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { ANNOTATE_SCRIPT, KEEP_TEXT_SCRIPT, KEEP_TEXT_TAG, withKeepText } from './keep-text';

const SETTLE_MS = 700;
const ORIGINAL = '<p class="a">Hello</p><p class="b">World</p><svg><text>icon</text></svg><script>var x = 1;</script>';

const pageOf = () => new JSDOM(`<body><div id="container">${ORIGINAL}</div></body>`, { runScripts: 'outside-only', pretendToBeVisual: true });

const settle = () => new Promise((resolve) => setTimeout(resolve, SETTLE_MS));

const textOf = (dom: JSDOM) => [...dom.window.document.querySelectorAll('#container p')].map((p) => p.textContent);

describe('keep text', () => {
  it('marks each element that holds text and skips scripts and svg', () => {
    const dom = pageOf();

    const count = dom.window.eval(ANNOTATE_SCRIPT);

    expect(count).toBe(2);
    expect(dom.window.document.querySelector('p.b')?.getAttribute('data-feega-i')).toBe('1');
    expect(dom.window.document.querySelector('text')?.hasAttribute('data-feega-i')).toBe(false);
  });

  it('puts an edited text back after the runtime draws the page again', async () => {
    const dom = pageOf();
    dom.window.eval(ANNOTATE_SCRIPT);
    dom.window.document.querySelector('p.a')!.textContent = 'Hi there';

    dom.window.eval(KEEP_TEXT_SCRIPT);
    setTimeout(() => (dom.window.document.getElementById('container')!.innerHTML = ORIGINAL), 50);
    await settle();

    expect(textOf(dom)).toEqual(['Hi there', 'World']);
  });

  it('leaves text nobody edited to the runtime', async () => {
    const dom = pageOf();
    dom.window.eval(ANNOTATE_SCRIPT);
    dom.window.eval(KEEP_TEXT_SCRIPT);

    setTimeout(() => (dom.window.document.getElementById('container')!.innerHTML = ORIGINAL.replace('World', 'Typed')), 50);
    await settle();

    expect(textOf(dom)).toEqual(['Hello', 'Typed']);
  });

  it('does not touch the elements that kept their marks', async () => {
    const dom = pageOf();
    dom.window.eval(ANNOTATE_SCRIPT);
    dom.window.document.querySelector('p.a')!.textContent = 'Hi there';

    dom.window.eval(KEEP_TEXT_SCRIPT);
    await settle();

    expect(textOf(dom)).toEqual(['Hi there', 'World']);
  });

  it('adds the script to a page that has marks and to none other', () => {
    expect(withKeepText('<body><p data-feega-i="0">a</p></body>')).toBe(`<body><p data-feega-i="0">a</p>${KEEP_TEXT_TAG}</body>`);
    expect(withKeepText('<body><p>a</p></body>')).toBe('<body><p>a</p></body>');
  });
});
