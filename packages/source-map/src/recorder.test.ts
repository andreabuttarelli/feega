import { JSDOM } from 'jsdom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QUIET_MS, STEP, STEP_QUIET, actionOf, recorderOf } from './recorder.js';

type Win = Window & typeof globalThis;

function page(html: string) {
  const dom = new JSDOM(`<body>${html}</body>`, { url: 'http://localhost:5173/', pretendToBeVisual: true });
  const win = dom.window as unknown as Win;
  for (const el of win.document.querySelectorAll('[data-feega-src]')) {
    (el as HTMLElement).getBoundingClientRect = () => ({ x: 10, y: 20, left: 10, top: 20, right: 90, bottom: 50, width: 80, height: 30, toJSON: () => ({}) });
  }
  const sent: Record<string, unknown>[] = [];
  const recorder = recorderOf(win, (message: Record<string, unknown>) => sent.push(message));

  return { win, sent, recorder, doc: win.document };
}

afterEach(() => vi.useRealTimers());

describe('actionOf', () => {
  it.each([
    ['<a href="/signup" data-feega-src="a.svelte:1:1">Sign up</a>', 'click', 'Sign up'],
    ['<button data-feega-src="a.svelte:1:1" aria-haspopup="true">Products</button>', 'open', 'Products'],
    ['<button data-feega-src="a.svelte:1:1" aria-expanded="false">More</button>', 'open', 'More'],
    ['<details><summary data-feega-src="a.svelte:1:1">Details</summary></details>', 'open', 'Details'],
    ['<button data-feega-src="a.svelte:1:1" aria-label="Close"><svg></svg></button>', 'click', 'Close']
  ])('reads %s', (html, kind, label) => {
    const { doc } = page(html);
    const target = doc.querySelector('[data-feega-src]') as Element;

    expect(actionOf(target)).toMatchObject({ kind, text: label, src: 'a.svelte:1:1' });
  });

  it('climbs from a child to the control around it', () => {
    const { doc } = page('<a href="/x" data-feega-src="a.svelte:1:1"><span id="in">Go</span></a>');

    expect(actionOf(doc.getElementById('in') as Element)?.text).toBe('Go');
  });

  it('ignores a click on plain content', () => {
    const { doc } = page('<p id="p">Hello</p>');

    expect(actionOf(doc.getElementById('p') as Element)).toBeNull();
  });
});

describe('recorderOf', () => {
  it('reports nothing until started', () => {
    const { doc, sent } = page('<button id="b" data-feega-src="a.svelte:1:1">Go</button>');

    (doc.getElementById('b') as HTMLElement).click();

    expect(sent).toEqual([]);
  });

  it('reports a click with its label, source and rect, then is quiet once the page settles', () => {
    vi.useFakeTimers();
    const { doc, sent, recorder } = page('<button id="b" data-feega-src="src/a.svelte:4:3">Sign up</button>');
    recorder.start();

    (doc.getElementById('b') as HTMLElement).click();
    vi.advanceTimersByTime(QUIET_MS + 10);

    expect(sent).toEqual([
      { type: STEP, step: { kind: 'click', text: 'Sign up', src: 'src/a.svelte:4:3', rect: { x: 10, y: 20, w: 80, h: 30 }, url: '/' } },
      { type: STEP_QUIET, url: '/', viewport: { w: 1024, h: 768 } }
    ]);
  });

  it('waits for the page to stop changing before it is quiet', async () => {
    vi.useFakeTimers();
    const { win, doc, sent, recorder } = page('<button id="b" data-feega-src="a.svelte:1:1">Go</button><div id="x"></div>');
    recorder.start();
    (doc.getElementById('b') as HTMLElement).click();

    await vi.advanceTimersByTimeAsync(QUIET_MS - 50);
    doc.getElementById('x')!.append(doc.createElement('p'));
    await vi.advanceTimersByTimeAsync(QUIET_MS - 50);

    expect(sent.filter((m) => m.type === STEP_QUIET)).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(200);
    expect(sent.filter((m) => m.type === STEP_QUIET)).toHaveLength(1);
    expect(win).toBeTruthy();
  });

  it('reports a submit once, not the click on its button too', () => {
    vi.useFakeTimers();
    const { doc, sent, recorder } = page('<form id="f"><button type="submit" data-feega-src="a.svelte:2:1">Create account</button></form>');
    (doc.getElementById('f') as HTMLFormElement).addEventListener('submit', (e) => e.preventDefault());
    recorder.start();

    (doc.querySelector('button') as HTMLElement).click();

    expect(sent.filter((m) => m.type === STEP).map((m) => (m.step as { kind: string }).kind)).toEqual(['submit']);
  });

  it('reports typing once after a pause, with a masked value for secrets', () => {
    vi.useFakeTimers();
    const { doc, sent, recorder } = page('<input id="e" name="email" type="email" aria-label="Email" data-feega-src="a.svelte:3:1"><input id="c" name="company" aria-label="Company" data-feega-src="a.svelte:4:1">');
    recorder.start();
    const type = (id: string, value: string) => {
      const input = doc.getElementById(id) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new (doc.defaultView as Win).Event('input', { bubbles: true }));
    };

    type('e', 'a');
    type('e', 'a@b.co');
    type('c', 'Acme');
    vi.advanceTimersByTime(2000);

    const steps = sent.filter((m) => m.type === STEP).map((m) => m.step as { kind: string; text: string; value: string });
    expect(steps.map((s) => [s.kind, s.text, s.value])).toEqual([
      ['input', 'Email', '••••'],
      ['input', 'Company', 'Acme']
    ]);
  });

  it('stops reporting when stopped', () => {
    const { doc, sent, recorder } = page('<button id="b" data-feega-src="a.svelte:1:1">Go</button>');
    recorder.start();
    recorder.stop();

    (doc.getElementById('b') as HTMLElement).click();

    expect(sent).toEqual([]);
  });

  it('reports quiet on its own when started on a page that just loaded', () => {
    vi.useFakeTimers();
    const { sent, recorder } = page('<p>hi</p>');

    recorder.start({ quiet: true });
    vi.advanceTimersByTime(QUIET_MS + 10);

    expect(sent).toEqual([{ type: STEP_QUIET, url: '/', viewport: { w: 1024, h: 768 } }]);
  });
});
