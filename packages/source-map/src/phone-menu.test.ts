import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import { QUIET_MS } from './quiet.js';
import { replayStep } from './replay.js';
import { matchStep } from './step-match.js';

const SRC = 'data-feega-src="links.ts:1:1"';
const STEP = { kind: 'click', src: 'links.ts:1:1', name: 'pricing' };
const DESKTOP_LINK = `<a id="wide" ${SRC} style="display:none">pricing</a>`;
const MENU = `<details id="menu"><summary aria-label="Menu">menu</summary><nav><a id="narrow" ${SRC}>pricing</a></nav></details>`;

function page(html: string) {
  const win = new JSDOM(`<body>${html}</body>`, { url: 'http://localhost:5173/' }).window as unknown as Window & typeof globalThis;

  return { win, doc: win.document };
}

const foldOut = (doc: Document) => doc.querySelectorAll('summary').forEach((summary) => summary.addEventListener('click', () => ((summary.parentElement as HTMLDetailsElement).open = true)));

async function replay(html: string, wire: (doc: Document) => void = foldOut) {
  vi.useFakeTimers();
  const { win, doc } = page(html);
  wire(doc);
  const clicked: string[] = [];
  doc.addEventListener('click', (e) => {
    clicked.push((e.target as Element).id);
    e.preventDefault();
  });
  const answers: { ok?: boolean }[] = [];

  replayStep(win, STEP, (result: { ok?: boolean }) => answers.push(result));
  await vi.advanceTimersByTimeAsync(QUIET_MS * 6);
  vi.useRealTimers();

  return { doc, clicked, answers };
}

describe('matchStep on a phone layout', () => {
  it('prefers the copy a stylesheet shows over one it hides', () => {
    const { doc } = page(`<a id="wide" ${SRC} style="display:none">pricing</a><a id="narrow" ${SRC}>pricing</a>`);

    expect(matchStep(doc, STEP)!.element.id).toBe('narrow');
  });

  it('prefers a copy outside a shut details over one inside', () => {
    const { doc } = page(`<details><summary>menu</summary><a id="inside" ${SRC}>pricing</a></details><a id="outside" ${SRC}>pricing</a>`);

    expect(matchStep(doc, STEP)!.element.id).toBe('outside');
  });

  it('picks the link that carries the name when a loop of links shares one source', () => {
    const { doc } = page(`<a id="first" ${SRC}>download</a><a id="second" ${SRC}>pricing</a>`);

    expect(matchStep(doc, STEP)!.element.id).toBe('second');
  });

  it('still returns an element a stylesheet hides when nothing else matches', () => {
    const { doc } = page(DESKTOP_LINK);

    expect(matchStep(doc, STEP)!.element.id).toBe('wide');
  });
});

describe('replayStep on a phone layout', () => {
  it('opens the menu and taps the link inside it, not the desktop link a stylesheet hides', async () => {
    const { doc, clicked, answers } = await replay(`${DESKTOP_LINK}${MENU}`);

    expect(clicked).toEqual(['', 'narrow']);
    expect(doc.getElementById('menu')!.hasAttribute('open')).toBe(true);
    expect(answers).toMatchObject([{ ok: true }]);
  });

  it('opens a menu that a toggle button controls', async () => {
    const html = `<button id="burger" aria-expanded="false" aria-controls="panel" aria-label="Menu">menu</button><nav id="panel" hidden><a id="narrow" ${SRC}>pricing</a></nav>`;
    const reveal = (doc: Document) =>
      doc.getElementById('burger')!.addEventListener('click', () => {
        doc.getElementById('burger')!.setAttribute('aria-expanded', 'true');
        doc.getElementById('panel')!.hidden = false;
      });

    const { clicked, answers } = await replay(html, reveal);

    expect(clicked).toEqual(['burger', 'narrow']);
    expect(answers).toMatchObject([{ ok: true }]);
  });

  it('leaves the menu shut when the link is already showing', async () => {
    const { doc, clicked } = await replay(`<a id="wide" ${SRC}>pricing</a>${MENU}`);

    expect(clicked).toEqual(['wide']);
    expect(doc.getElementById('menu')!.hasAttribute('open')).toBe(false);
  });

  it('still clicks a hidden link that no menu can reveal, as before', async () => {
    const { clicked } = await replay(DESKTOP_LINK);

    expect(clicked).toEqual(['wide']);
  });
});
