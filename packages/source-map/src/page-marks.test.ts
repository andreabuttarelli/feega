import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { pageMarks } from './page-marks.js';

type Rule = { selector: string; style: { setProperty: (name: string, value: string) => void; facts: Record<string, string> } };

const box = (y: number) => ({ x: 10, y, width: 100, height: 40 }) as DOMRect;

const picture = (text: string) => ({ css: '.pick{}', vars: '--zoom:1', nodes: [{ tag: 'div', attributes: { class: 'pick' }, children: [text] }] });

function pageWith({ targetY = 200, hostY = 200 } = {}) {
  const win = new JSDOM('<body><h1>Title</h1><p>Text</p></body>').window;
  const frames: (() => void)[] = [];
  const rules: Rule[] = [];
  const reads = { count: 0 };
  class Sheet {
    cssRules = rules;
    replaceSync() {}
    deleteRule(at: number) {
      rules.splice(at, 1);
    }
    insertRule(text: string, at: number) {
      const facts: Record<string, string> = {};
      rules.splice(at, 0, { selector: text, style: { facts, setProperty: (name, value) => void (facts[name] = value) } });
    }
  }
  Object.assign(win, { CSSStyleSheet: Sheet, CSS: { supports: () => true }, requestAnimationFrame: (run: () => void) => frames.push(run) });
  Object.assign(win.document, { adoptedStyleSheets: [] });
  Object.defineProperty(win.document, 'readyState', { value: 'complete' });
  win.HTMLElement.prototype.getBoundingClientRect = function () {
    reads.count += 1;

    return box(this.hasAttribute('data-feega-mark') ? hostY : targetY);
  };
  const marks = pageMarks(win as unknown as Window, () => win.document.querySelector('h1'));
  const flush = () => frames.splice(0).forEach((run) => run());
  const host = () => win.document.querySelector('[data-feega-mark]')!;
  const hostRule = () => rules.find((rule) => rule.selector.includes('feega-mark'))!.style.facts;

  return { win, marks, flush, host, hostRule, frames, reads };
}

const draw = (text = 'Title') => ({ id: 'pick', at: { source: 'a', index: 0 }, picture: picture(text) });

describe('marks drawn inside the page', () => {
  it('are anchored to their element, outside the body', () => {
    const { win, marks, flush, host, hostRule } = pageWith();
    marks.draw(draw());
    flush();

    expect(host().parentElement).toBe(win.document.documentElement);
    expect(host().shadowRoot!.textContent).toBe('Title');
    expect(hostRule()['position-anchor']).toBe(`--feega-${win.document.querySelector('h1')!.getAttribute('data-feega-anchor')}`);
  });

  it('read nothing and ask for no frame while the page scrolls', () => {
    const { win, marks, flush, frames, reads } = pageWith();
    marks.draw(draw());
    flush();
    reads.count = 0;

    win.dispatchEvent(new win.Event('scroll'));

    expect(frames).toHaveLength(0);
    expect(reads.count).toBe(0);
  });

  it('correct a place the browser got wrong, as for a transformed element', () => {
    const { marks, flush, hostRule } = pageWith({ targetY: 200, hostY: 190 });
    marks.draw(draw());
    flush();

    expect(hostRule().translate).toBe('0px 10px');
  });

  it('leave the element as it was once erased, and keep the nodes that did not change', () => {
    const { win, marks, flush, host } = pageWith();
    marks.draw(draw());
    flush();
    const node = host().shadowRoot!.querySelector('.pick');
    marks.draw(draw('Other'));
    expect(host().shadowRoot!.querySelector('.pick')).toBe(node);

    marks.draw({ ...draw(), picture: null });

    expect(win.document.querySelector('h1')!.hasAttribute('data-feega-anchor')).toBe(false);
    expect(host().shadowRoot!.textContent).toBe('');
  });

  it('find their element again after the page renders it anew', async () => {
    const { win, marks, flush } = pageWith();
    marks.draw(draw());
    flush();
    const fresh = win.document.createElement('h1');
    win.document.querySelector('h1')!.replaceWith(fresh);
    await Promise.resolve();
    flush();

    expect(fresh.getAttribute('data-feega-anchor')).not.toBeNull();
  });

  it('do not ask for another frame because their own host was added', async () => {
    const { marks, flush, frames } = pageWith();
    marks.draw(draw());
    flush();
    await Promise.resolve();

    expect(frames).toHaveLength(0);
  });
});
