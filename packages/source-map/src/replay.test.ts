import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import { NAVIGATION_CAP_MS, NAVIGATION_POLL_MS } from './navigation.js';
import { QUIET_MS } from './quiet.js';
import { TYPING_CHECKS, TYPING_RECHECK_MS, locateStep, observeStep, openPath, performStep, replayStep } from './replay.js';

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

describe('typing into a field named by its label', () => {
  it('types into the field the label belongs to, not into the label', () => {
    const { win, doc } = page('<form><label class="sr" for="u">page address</label><input id="u" type="text"></form>');

    const ok = performStep(win, { kind: 'input', src: 'a.svelte', name: 'page address', value: 'yoursite.com' });

    expect(ok).toBe(true);
    expect((doc.getElementById('u') as HTMLInputElement).value).toBe('yoursite.com');
  });
});

describe('replayStep typing on a page that is still hydrating', () => {
  it('types again when the page wipes the field after it was typed', async () => {
    vi.useFakeTimers();
    const { win, doc } = page('<input id="u" type="text" data-feega-src="a.tsx:1:1">');
    const input = doc.getElementById('u') as HTMLInputElement;
    win.setTimeout(() => (input.value = ''), 600);
    const answers: { ok?: boolean }[] = [];

    replayStep(win, { kind: 'input', src: 'a.tsx:1:1', value: 'feega.app' }, (result: { ok?: boolean }) => answers.push(result));
    await vi.advanceTimersByTimeAsync(TYPING_RECHECK_MS * TYPING_CHECKS + QUIET_MS * 3);

    expect(answers).toMatchObject([{ ok: true }]);
    expect(input.value).toBe('feega.app');
    vi.useRealTimers();
  });

  it('does not answer while the field is still being wiped', async () => {
    vi.useFakeTimers();
    const { win, doc } = page('<input id="u" type="text" data-feega-src="a.tsx:1:1">');
    const input = doc.getElementById('u') as HTMLInputElement;
    win.setTimeout(() => (input.value = ''), 600);
    const answers: unknown[] = [];

    replayStep(win, { kind: 'input', src: 'a.tsx:1:1', value: 'x' }, (result: unknown) => answers.push(result));
    await vi.advanceTimersByTimeAsync(TYPING_RECHECK_MS + 10);

    expect(answers).toEqual([]);
    vi.useRealTimers();
  });
});

describe('steps by what a person sees', () => {
  it('clicks a link by its visible text when it has no source', () => {
    const { win, doc } = page('<a id="a">About</a><a id="p">Pricing</a>');
    const clicked: string[] = [];
    doc.addEventListener('click', (e) => clicked.push((e.target as Element).id));

    expect(performStep(win, { kind: 'click', src: null, text: 'pricing' })).toBe(true);
    expect(clicked).toEqual(['p']);
  });

  it('types into a field found by its placeholder', () => {
    const { win, doc } = page('<input id="i" placeholder="you@company.com">');

    expect(performStep(win, { kind: 'input', src: null, text: 'company.com', value: 'a@b.co' })).toBe(true);
    expect((doc.getElementById('i') as HTMLInputElement).value).toBe('a@b.co');
  });

  it('prefers the exact text over a longer one that contains it', () => {
    const { win, doc } = page('<button id="long">Start free trial</button><button id="short">Start</button>');
    const clicked: string[] = [];
    doc.addEventListener('click', (e) => clicked.push((e.target as Element).id));
    performStep(win, { kind: 'click', src: null, text: 'Start' });

    expect(clicked).toEqual(['short']);
  });

  it('scrolls the page by the asked distance', () => {
    const { win } = page('');
    const asked: unknown[] = [];
    win.scrollBy = ((options: unknown) => asked.push(options)) as typeof win.scrollBy;

    expect(performStep(win, { kind: 'scroll', src: null, by: 600 })).toBe(true);
    expect(asked).toEqual([{ top: 600, behavior: 'smooth' }]);
  });
});

describe('locateStep', () => {
  it('says where the element is on the page without touching it', () => {
    const { win, doc } = page('<a id="p">Pricing</a>');
    const link = doc.getElementById('p')!;
    let clicks = 0;
    link.addEventListener('click', () => clicks++);
    link.getBoundingClientRect = () => ({ left: 40, top: 10, width: 80, height: 20 }) as DOMRect;

    expect(locateStep(win, { kind: 'locate', src: null, text: 'Pricing' })).toEqual({ x: 40, y: 10, w: 80, h: 20 });
    expect(clicks).toBe(0);
  });

  it('answers null when nothing matches', () => {
    const { win } = page('<p>x</p>');

    expect(locateStep(win, { kind: 'locate', src: null, text: 'Pricing' })).toBeNull();
  });

  it('is handed back with the rect by replayStep, without waiting for the page', () => {
    const { win, doc } = page('<a id="p">Pricing</a>');
    doc.getElementById('p')!.getBoundingClientRect = () => ({ left: 1, top: 2, width: 3, height: 4 }) as DOMRect;
    let answered: unknown;
    replayStep(win, { kind: 'locate', src: null, text: 'Pricing' }, (result: unknown) => (answered = result));

    expect(answered).toMatchObject({ ok: true, rect: { x: 1, y: 2, w: 3, h: 4 } });
  });
});

describe('scroll positions of a page', () => {
  it('reads the page and every inner scroller that is scrolled, and no other', () => {
    const { win, doc } = page('<main><div id="list" class="a"></div><div id="still"></div></main>');
    const list = doc.getElementById('list')!;
    list.scrollTop = 120;
    Object.defineProperty(win, 'scrollY', { value: 640 });
    let answered: any;

    replayStep(win, { kind: 'scrolls' }, (result: unknown) => (answered = result));

    expect(answered).toMatchObject({ ok: true, scrollY: 640 });
    expect(answered.inner).toEqual([{ selector: '#list', top: 120, left: 0 }]);
  });

  it('puts the page and an inner scroller back where they were', async () => {
    vi.useFakeTimers();
    const { win, doc } = page('<div id="list"></div>');
    const list = doc.getElementById('list')!;
    const to = vi.fn();
    win.scrollTo = to as never;
    list.scrollTo = ((options: ScrollToOptions) => ((list as any).scrollTop = options.top)) as never;
    let answered: any;

    replayStep(win, { kind: 'restore', scroll: 900, inner: [{ selector: '#list', top: 70, left: 0 }, { selector: '#gone', top: 5, left: 0 }] }, (result: unknown) => (answered = result));
    vi.advanceTimersByTime(QUIET_MS + 10);
    vi.useRealTimers();

    expect(to).toHaveBeenCalledWith({ top: 900, behavior: 'instant' });
    expect(list.scrollTop).toBe(70);
    expect(answered).toMatchObject({ ok: false });
  });
});

describe('scroll to the element with a text', () => {
  it('lands on the heading, not on a button that mentions it', () => {
    vi.useFakeTimers();
    const { win, doc } = page('<button>See the FAQ</button><div><h2 id="faq">FAQ</h2></div>');
    const to = vi.fn();
    win.scrollTo = to as never;
    Object.defineProperty(win, 'scrollY', { value: 100 });
    doc.getElementById('faq')!.getBoundingClientRect = (() => ({ top: 700 })) as never;
    let answered: any;

    replayStep(win, { kind: 'restore', scroll: 0, inner: [], text: 'FAQ' }, (result: unknown) => (answered = result));
    vi.advanceTimersByTime(QUIET_MS + 10);
    vi.useRealTimers();

    expect(to).toHaveBeenCalledWith({ top: 784, behavior: 'instant' });
    expect(answered).toMatchObject({ ok: true });
  });

  it('says it could not run when no element has the text', () => {
    vi.useFakeTimers();
    const { win } = page('<h2>Plans</h2>');
    win.scrollTo = vi.fn() as never;
    let answered: any;

    replayStep(win, { kind: 'restore', scroll: 0, inner: [], text: 'FAQ' }, (result: unknown) => (answered = result));
    vi.advanceTimersByTime(QUIET_MS + 10);
    vi.useRealTimers();

    expect(answered).toMatchObject({ ok: false });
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
    expect(result).toEqual({ ok: false, index: 0, reason: 'not-found', step: 'element at gone:1:1' });
  });

  it('finds a moved button by its role and name', async () => {
    const { win, doc } = page('<button data-feega-src="a:9:9" id="a">Add</button>');
    const order: string[] = [];
    doc.addEventListener('click', (e) => order.push((e.target as Element).id));

    const result = await new Promise((resolve) => openPath(win, [{ kind: 'click', src: 'a:1:1', nth: 0, role: 'button', name: 'Add' }], resolve));

    expect(order).toEqual(['a']);
    expect(result).toEqual({ ok: true });
  });

  it('names the failed step by role and name', async () => {
    const { win } = page('<button data-feega-src="a:9:9">Create</button>');

    const result = await new Promise((resolve) => openPath(win, [{ kind: 'click', src: 'a:1:1', nth: 0, role: 'button', name: 'Add' }], resolve));

    expect(result).toEqual({ ok: false, index: 0, reason: 'not-found', step: "button 'Add'" });
  });

  it('fails a trigger that no longer opens anything', async () => {
    const { win } = page('<button data-feega-src="a:1:1" id="a">New event</button>');

    const result = await new Promise((resolve) => openPath(win, [{ kind: 'click', src: 'a:1:1', nth: 0, role: 'button', name: 'New event', opens: 'menu' }], resolve));

    expect(result).toEqual({ ok: false, index: 0, reason: 'no-open', step: "menu 'New event'" });
  });

  it('accepts a trigger that opens something', async () => {
    const { win, doc } = page('<button data-feega-src="a:1:1" id="a">New event</button>');
    doc.getElementById('a')!.addEventListener('click', () => doc.body.append(Object.assign(doc.createElement('ul'), { id: 'menu' })));

    const result = await new Promise((resolve) => openPath(win, [{ kind: 'click', src: 'a:1:1', nth: 0, role: 'button', name: 'New event', opens: 'menu' }], resolve));

    expect(result).toEqual({ ok: true });
  });
});

describe('observeStep', () => {
  const SHOP = '<a href="/pricing" id="a">Pricing</a><button id="b">Buy</button><input id="i" placeholder="Email"><p>text</p><a href="/x" hidden>Hidden</a>';

  it('lists the visible actionable elements with a ref, text, role and rect', () => {
    const { win, doc } = page(SHOP);
    doc.getElementById('a')!.getBoundingClientRect = () => ({ left: 4, top: 5, width: 60, height: 20 }) as DOMRect;

    const seen = observeStep(win);

    expect(seen.map((e: { ref: string; text: string; role: string }) => [e.ref, e.text, e.role])).toEqual([['e0', 'Pricing', 'link'], ['e1', 'Buy', 'button'], ['e2', 'Email', 'input']]);
    expect(seen[0]).toMatchObject({ rect: { x: 4, y: 5, w: 60, h: 20 }, href: '/pricing' });
  });

  it('lets a ref be clicked, located and typed into', () => {
    const { win, doc } = page(SHOP);
    let clicks = 0;
    doc.getElementById('b')!.addEventListener('click', () => clicks++);

    expect(performStep(win, { kind: 'click', ref: 'e1' })).toBe(true);
    expect(performStep(win, { kind: 'input', ref: 'e2', value: 'a@b.co' })).toBe(true);
    expect(clicks).toBe(1);
    expect((doc.getElementById('i') as HTMLInputElement).value).toBe('a@b.co');
    expect(locateStep(win, { kind: 'locate', ref: 'e0' })).toMatchObject({ w: 0 });
  });

  it('refuses a ref that is not on the page', () => {
    const { win } = page(SHOP);

    expect(performStep(win, { kind: 'click', ref: 'e99' })).toBe(false);
  });

  it('answers an observe step with the elements and the url', () => {
    const { win } = page(SHOP);
    let answered: any;
    replayStep(win, { kind: 'observe' }, (result: unknown) => (answered = result));

    expect(answered.ok).toBe(true);
    expect(answered.elements).toHaveLength(3);
    expect(answered.url).toBe('/');
    expect(answered.text).toContain('text');
  });
});

describe('go step', () => {
  it('answers before it navigates, so the answer is not lost with the page', () => {
    const order: string[] = [];
    const win = { location: { pathname: '/', search: '', assign: (url: string) => order.push(`assign ${url}`) }, setTimeout: (run: () => void) => run() };

    replayStep(win, { kind: 'go', url: '/signup' }, () => order.push('answered'));

    expect(order).toEqual(['answered', 'assign /signup']);
  });
});

describe('performStep on a click', () => {
  it('presses the control down before it clicks, as menus that open on pointerdown expect', () => {
    const { win, doc } = page('<button id="b" data-feega-src="a.tsx:1:1">Menu</button>');
    const seen: string[] = [];
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
      doc.getElementById('b')!.addEventListener(type, () => seen.push(type));
    }

    performStep(win, { kind: 'click', src: 'a.tsx:1:1' });

    expect(seen).toEqual(['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']);
  });
});

describe('replayStep on a link to another site', () => {
  it('answers with where the link goes, since the page is gone and cannot say', async () => {
    vi.useFakeTimers();
    const { win, doc } = page('<a id="a" href="https://oh.feega.app/login" data-feega-src="a.tsx:1:1">sign in</a>');
    doc.getElementById('a')!.addEventListener('click', (e) => e.preventDefault());
    const answers: { url?: string }[] = [];

    replayStep(win, { kind: 'click', src: 'a.tsx:1:1' }, (result: { url?: string }) => answers.push(result));
    await vi.advanceTimersByTimeAsync(1);

    expect(answers).toEqual([{ ok: true, url: 'https://oh.feega.app/login' }]);
    vi.useRealTimers();
  });
});

describe('replayStep on a click that loads another page', () => {
  const link = '<a id="a" href="/next" data-feega-src="a.tsx:1:1">Next</a>';

  it('answers with the page it arrived at, not the one it left', async () => {
    vi.useFakeTimers();
    const { win, doc } = page(link);
    doc.getElementById('a')!.addEventListener('click', (e) => e.preventDefault());
    const answers: { url?: string }[] = [];

    replayStep(win, { kind: 'click', src: 'a.tsx:1:1' }, (result: { url?: string }) => answers.push(result));
    await vi.advanceTimersByTimeAsync(QUIET_MS * 5);
    expect(answers).toEqual([]);

    win.history.pushState({}, '', '/next');
    await vi.advanceTimersByTimeAsync(NAVIGATION_POLL_MS + QUIET_MS + 10);

    expect(answers).toMatchObject([{ ok: true, url: '/next' }]);
    vi.useRealTimers();
  });

  it('waits for the page after a form that the page does not handle itself', async () => {
    vi.useFakeTimers();
    const { win, doc } = page('<form id="f"><button id="b" type="submit" data-feega-src="a.tsx:2:1">Go</button></form>');
    doc.getElementById('f')!.addEventListener('submit', () => undefined);
    const answers: { url?: string }[] = [];

    replayStep(win, { kind: 'submit', src: 'a.tsx:2:1' }, (result: { url?: string }) => answers.push(result));
    await vi.advanceTimersByTimeAsync(QUIET_MS * 5);
    expect(answers).toEqual([]);

    win.history.pushState({}, '', '/done');
    await vi.advanceTimersByTimeAsync(NAVIGATION_POLL_MS + QUIET_MS + 10);

    expect(answers).toMatchObject([{ ok: true, url: '/done' }]);
    vi.useRealTimers();
  });

  it('answers at once when the page handles the form itself', async () => {
    vi.useFakeTimers();
    const { win, doc } = page('<form id="f"><button id="b" type="submit" data-feega-src="a.tsx:2:1">Go</button></form>');
    doc.getElementById('f')!.addEventListener('submit', (e) => e.preventDefault());
    const answers: { url?: string }[] = [];

    replayStep(win, { kind: 'submit', src: 'a.tsx:2:1' }, (result: { url?: string }) => answers.push(result));
    await vi.advanceTimersByTimeAsync(QUIET_MS + 10);

    expect(answers).toMatchObject([{ ok: true, url: '/' }]);
    vi.useRealTimers();
  });

  it('answers from the same page when the click goes nowhere', async () => {
    vi.useFakeTimers();
    const { win, doc } = page(link);
    doc.getElementById('a')!.addEventListener('click', (e) => e.preventDefault());
    const answers: { url?: string }[] = [];

    replayStep(win, { kind: 'click', src: 'a.tsx:1:1' }, (result: { url?: string }) => answers.push(result));
    await vi.advanceTimersByTimeAsync(NAVIGATION_CAP_MS + QUIET_MS + NAVIGATION_POLL_MS * 2);

    expect(answers).toMatchObject([{ ok: true, url: '/' }]);
    vi.useRealTimers();
  });
});

describe('replayStep and where the element stood', () => {
  const shown = (win: Window, id: string, box: { left: number; top: number; width: number; height: number }) => {
    const element = win.document.getElementById(id)!;
    element.getBoundingClientRect = () => ({ ...box, x: box.left, y: box.top, right: box.left + box.width, bottom: box.top + box.height, toJSON: () => ({}) });
  };

  it('answers with the box of the clicked element in the view, taken before the click moves anything', async () => {
    vi.useFakeTimers();
    const { win, doc } = page('<button id="b" data-feega-src="a.tsx:1:1">Go</button>');
    shown(win, 'b', { left: 30, top: 40, width: 120, height: 36 });
    doc.getElementById('b')!.addEventListener('click', () => shown(win, 'b', { left: 0, top: 0, width: 1, height: 1 }));
    const answers: { hit?: unknown }[] = [];

    replayStep(win, { kind: 'click', src: 'a.tsx:1:1' }, (result: { hit?: unknown }) => answers.push(result));
    await vi.advanceTimersByTimeAsync(QUIET_MS * 3);

    expect(answers[0].hit).toEqual({ x: 30, y: 40, w: 120, h: 36 });
    vi.useRealTimers();
  });

  it('says nothing about the box of an element that takes no room', async () => {
    vi.useFakeTimers();
    const { win } = page('<button id="b" data-feega-src="a.tsx:1:1">Go</button>');
    const answers: { hit?: unknown }[] = [];

    replayStep(win, { kind: 'click', src: 'a.tsx:1:1' }, (result: { hit?: unknown }) => answers.push(result));
    await vi.advanceTimersByTimeAsync(QUIET_MS * 3);

    expect('hit' in answers[0]).toBe(false);
    vi.useRealTimers();
  });
});

describe('replayStep on a scroll step', () => {
  it('scrolls to the saved offset at once and answers', async () => {
    vi.useFakeTimers();
    const { win } = page('<p>long</p>');
    const scrolled: unknown[] = [];
    win.scrollTo = ((options: unknown) => scrolled.push(options)) as never;
    const answers: { ok?: boolean }[] = [];

    replayStep(win, { kind: 'scroll', scroll: 900 }, (result: { ok?: boolean }) => answers.push(result));
    await vi.advanceTimersByTimeAsync(QUIET_MS * 3);

    expect(scrolled).toEqual([{ top: 900, behavior: 'instant' }]);
    expect(answers).toMatchObject([{ ok: true }]);
    vi.useRealTimers();
  });
});

describe('replayStep peeking at a target', () => {
  const SRC = 'data-feega-src="links.ts:1:1"';
  const STEP = { kind: 'peek', src: 'links.ts:1:1', name: 'pricing' };
  const MENU = `<a id="wide" ${SRC} style="display:none">pricing</a><details id="menu"><summary id="sum" data-feega-src="nav.ts:2:2" aria-label="Menu">menu</summary><nav><a id="narrow" ${SRC}>pricing</a></nav></details>`;

  async function peek(html: string, scrollY = 0) {
    vi.useFakeTimers();
    const { win, doc } = page(html);
    Object.defineProperty(win, 'scrollY', { value: scrollY });
    const clicked: string[] = [];
    doc.addEventListener('click', (e) => clicked.push((e.target as Element).id));
    const answers: Record<string, unknown>[] = [];

    replayStep(win, STEP, (result: Record<string, unknown>) => answers.push(result));
    await vi.advanceTimersByTimeAsync(QUIET_MS * 3);
    vi.useRealTimers();

    return { clicked, answer: answers[0] };
  }

  it('names the toggle a hidden target needs, without pressing it', async () => {
    const { clicked, answer } = await peek(MENU);

    expect(clicked).toEqual([]);
    expect(answer).toMatchObject({ ok: true, toggle: { src: 'nav.ts:2:2', name: 'Menu' } });
  });

  it('says where a showing target stands, and how far the page is scrolled', async () => {
    const html = `<a id="x" ${SRC}>pricing</a>`;
    const { win } = page(html);
    void win;
    const shown = page(html);
    shown.doc.getElementById('x')!.getBoundingClientRect = () => ({ x: 5, y: 600, left: 5, top: 600, right: 65, bottom: 640, width: 60, height: 40, toJSON: () => ({}) });
    vi.useFakeTimers();
    Object.defineProperty(shown.win, 'scrollY', { value: 250 });
    const answers: Record<string, unknown>[] = [];

    replayStep(shown.win, STEP, (result: Record<string, unknown>) => answers.push(result));
    await vi.advanceTimersByTimeAsync(QUIET_MS * 3);
    vi.useRealTimers();

    expect(answers[0]).toEqual({ ok: true, url: '/', hit: { x: 5, y: 600, w: 60, h: 40 }, scrollY: 250 });
  });
});

describe('performStep with a gesture', () => {
  it('presses the recorded keys on the element, and Escape closes its dialog', () => {
    const { win, doc } = page('<dialog open><button data-feega-src="a.svelte:1:1">Ok</button></dialog>');
    const seen: string[] = [];
    doc.querySelector('dialog')!.close = function (this: HTMLDialogElement) { this.removeAttribute('open'); };
    doc.addEventListener('keydown', (event) => seen.push((event as KeyboardEvent).key));

    expect(performStep(win, { kind: 'click', src: 'a.svelte:1:1', gesture: { type: 'key', keys: ['ArrowDown', 'Escape'] } })).toBe(true);
    expect(seen).toEqual(['ArrowDown', 'Escape']);
    expect(doc.querySelector('dialog')!.open).toBe(false);
  });

  it('scrolls the recorded container, not the page', () => {
    const { win, doc } = page('<div id="list"></div>');
    const moved: unknown[] = [];
    doc.getElementById('list')!.scrollTo = ((to: unknown) => moved.push(to)) as typeof Element.prototype.scrollTo;

    expect(performStep(win, { kind: 'scroll', src: null, scroll: 0, gesture: { type: 'scroll', within: '#list', top: 120, left: 0 } })).toBe(true);
    expect(moved).toEqual([{ top: 120, left: 0, behavior: 'instant' }]);
  });

  it('drags from the recorded point by the recorded distance, without clicking', () => {
    const { win, doc } = page('<div data-feega-src="a.svelte:1:1" id="track"></div>');
    const track = doc.getElementById('track')!;
    track.getBoundingClientRect = () => ({ x: 100, y: 0, left: 100, top: 0, width: 200, height: 20 }) as DOMRect;
    const seen: [string, number][] = [];
    for (const type of ['pointerdown', 'pointerup', 'click']) {
      track.addEventListener(type, (event) => seen.push([type, (event as MouseEvent).clientX]));
    }

    performStep(win, { kind: 'click', src: 'a.svelte:1:1', gesture: { type: 'drag', dx: 80, dy: 0, pointer: 'mouse', from: { x: 0.25, y: 0.5 } } });

    expect(seen).toEqual([['pointerdown', 150], ['pointerup', 230]]);
  });
});

describe('replay when the recorded value was masked', () => {
  const MASK = '••••';
  const formWith = (attrs: string) => `<form><input data-feega-src="a.tsx:1:1" ${attrs}></form>`;

  it('types a valid email sample instead of the mask', () => {
    const { win, doc } = page(formWith('type="email" name="email" required'));
    const field = doc.querySelector('input')!;

    expect(performStep(win, { kind: 'input', src: 'a.tsx:1:1', value: MASK })).toBe(true);
    expect(field.value).toBe('test@example.com');
    expect(field.checkValidity()).toBe(true);
  });

  it('keeps a tel sample inside maxlength', () => {
    const { win, doc } = page(formWith('type="tel" name="phone" maxlength="6" required'));
    const field = doc.querySelector('input')!;

    performStep(win, { kind: 'input', src: 'a.tsx:1:1', value: MASK });

    expect(field.value).toMatch(/^\d+$/);
    expect(field.value.length).toBeLessThanOrEqual(6);
    expect(field.checkValidity()).toBe(true);
  });

  it('fits a password sample to minlength and maxlength', () => {
    const { win, doc } = page(formWith('type="password" minlength="12" maxlength="14" required'));
    const field = doc.querySelector('input')!;

    performStep(win, { kind: 'input', src: 'a.tsx:1:1', value: MASK });

    expect(field.value.length).toBeGreaterThanOrEqual(12);
    expect(field.value.length).toBeLessThanOrEqual(14);
    expect(field.checkValidity()).toBe(true);
  });

  it('compares the field with the sample while keeping what was typed', async () => {
    vi.useFakeTimers();
    const { win, doc } = page(formWith('type="email" name="email" required'));
    const field = doc.querySelector('input')!;
    let typed = 0;
    field.addEventListener('input', () => typed++);
    const answers: { ok?: boolean }[] = [];

    replayStep(win, { kind: 'input', src: 'a.tsx:1:1', value: MASK }, (result: { ok?: boolean }) => answers.push(result));
    await vi.advanceTimersByTimeAsync(TYPING_RECHECK_MS * TYPING_CHECKS + QUIET_MS * 3);

    expect(answers).toMatchObject([{ ok: true }]);
    expect(typed).toBe(1);
    expect(field.value).toBe('test@example.com');
    vi.useRealTimers();
  });
});

describe('replay on a form the browser does not send', () => {
  const FORM = '<form id="f"><label for="email">Email</label><input id="email" name="email" type="email" required><input name="other" required><button type="submit" data-feega-src="a.tsx:2:1">Send</button></form>';

  it('fails a submit step naming the first invalid field', async () => {
    vi.useFakeTimers();
    const { win } = page(FORM);
    const answers: { ok?: boolean; error?: string }[] = [];

    replayStep(win, { kind: 'submit', src: 'a.tsx:2:1' }, (result: { ok?: boolean; error?: string }) => answers.push(result));
    await vi.advanceTimersByTimeAsync(QUIET_MS * 3);

    expect(answers).toMatchObject([{ ok: false }]);
    expect(answers[0].error).toContain('Email');
    vi.useRealTimers();
  });

  it('fails a click on a submit control naming the first invalid field', async () => {
    vi.useFakeTimers();
    const { win } = page(FORM);
    const answers: { ok?: boolean; error?: string }[] = [];

    replayStep(win, { kind: 'click', src: 'a.tsx:2:1' }, (result: { ok?: boolean; error?: string }) => answers.push(result));
    await vi.advanceTimersByTimeAsync(QUIET_MS * 3);

    expect(answers).toMatchObject([{ ok: false }]);
    expect(answers[0].error).toContain('Email');
    vi.useRealTimers();
  });

  it('does not fail the form when novalidate lets the browser try to send it', async () => {
    vi.useFakeTimers();
    const { win, doc } = page(FORM.replace('<form id="f">', '<form id="f" novalidate>'));
    doc.getElementById('f')!.addEventListener('submit', (e) => e.preventDefault());
    const answers: { ok?: boolean }[] = [];

    replayStep(win, { kind: 'submit', src: 'a.tsx:2:1' }, (result: { ok?: boolean }) => answers.push(result));
    await vi.advanceTimersByTimeAsync(QUIET_MS * 3);

    expect(answers).toMatchObject([{ ok: true }]);
    vi.useRealTimers();
  });

  it('passes a form that was sent and then emptied itself', async () => {
    vi.useFakeTimers();
    const { win, doc } = page(FORM);
    const form = doc.getElementById('f') as HTMLFormElement;
    doc.querySelectorAll('input').forEach((field) => (field.value = 'me@example.com'));
    form.addEventListener('submit', (e) => (e.preventDefault(), form.reset(), form.checkValidity()));
    const answers: { ok?: boolean }[] = [];

    replayStep(win, { kind: 'submit', src: 'a.tsx:2:1' }, (result: { ok?: boolean }) => answers.push(result));
    await vi.advanceTimersByTimeAsync(QUIET_MS * 3);

    expect(answers).toMatchObject([{ ok: true }]);
    vi.useRealTimers();
  });
});
