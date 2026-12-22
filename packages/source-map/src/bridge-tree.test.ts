import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import { installBridge } from './bridge.js';
import { latestTree } from './tree-replies';
import { GUESS_ATTR, HTML_SOURCE, PAGE_SOURCE, inspectElement, treeOf } from './runtime.js';

const textOf = (n: { source: { file: string; line: number; col: number } | null }) => (n.source ? `${n.source.file}:${n.source.line}:${n.source.col}` : null);

const page = `<main data-feega-src="src/routes/+page.svelte:1:1">
  <section class="hero big" data-feega-src="src/lib/Hero.svelte:1:1">
    <h1 id="title" data-feega-src="src/lib/Hero.svelte:2:3"><span data-feega-src="src/lib/Hero.svelte:2:20">a</span></h1>
    <p class="lead" data-feega-src="src/lib/Hero.svelte:3:3">b</p>
    <a data-feega-src="src/lib/Hero.svelte:4:3">c</a>
  </section>
</main>`;

const domOf = () => new JSDOM(`<body>${page}</body>`).window;

describe('ancestors', () => {
  it('lists the mapped ancestors from the root, named by component or readable type', () => {
    const info = inspectElement(domOf().document.querySelector('span')!)!;

    expect(info.name).toBe('a');
    expect(info.ancestors.map((a: { name: string }) => a.name)).toEqual(['html', 'body', 'Main', 'Hero', 'Heading 1']);
    expect(info.ancestors[3].source).toEqual({ file: 'src/lib/Hero.svelte', line: 1, col: 1 });
  });
});

describe('layers tree', () => {
  it('flags a node whose position was guessed', () => {
    const win = new JSDOM(`<body><main data-feega-src="a.tsx:1:1" ${GUESS_ATTR}=""><p data-feega-src="a.tsx:2:1">x</p></main></body>`).window;
    const [html] = treeOf(win.document);
    const [main] = html.children[0].children;

    expect(main.guessed).toBe(true);
    expect(main.children[0].guessed).toBeUndefined();
  });

  it('builds the mapped tree with names, folding repeated items into one node', () => {
    const win = new JSDOM(`<body><ul data-feega-src="a.svelte:1:1"><li data-feega-src="a.svelte:2:3">a</li><li data-feega-src="a.svelte:2:3">b</li><li data-feega-src="a.svelte:2:3">c</li></ul></body>`).window;

    const [html] = treeOf(win.document);
    const [body] = html.children;

    expect(body.children).toEqual([
      expect.objectContaining({ name: 'List', tag: 'ul', display: 'block', source: { file: 'a.svelte', line: 1, col: 1 }, component: false, count: 1, children: [expect.objectContaining({ name: 'a', tag: 'li', source: { file: 'a.svelte', line: 2, col: 3 }, component: false, count: 3, children: [] })] })
    ]);
  });
});

describe('head group', () => {
  const doc = () => new JSDOM(`<head><title data-feega-src="a.svelte:1:1">t</title><meta name="d" data-feega-src="a.svelte:2:1"></head><body><main data-feega-src="a.svelte:4:1"></main></body>`).window.document;

  it('the root is html, holding a Head group then body', () => {
    const tree = treeOf(doc());

    expect(tree.map((n: { name: string }) => n.name)).toEqual(['html']);
    expect(textOf(tree[0])).toBe(HTML_SOURCE);
    expect(tree[0].children.map((n: { name: string }) => n.name)).toEqual(['Head', 'body']);
  });

  it('the Head group has no source and counts its elements', () => {
    const [head] = treeOf(doc())[0].children;

    expect(head.source).toBeNull();
    expect(head.count).toBe(2);
    expect(head.children.map((n: { tag: string }) => n.tag)).toEqual(['title', 'meta']);
  });

  it('body is selectable and holds the page tree', () => {
    const body = treeOf(doc())[0].children[1];

    expect(textOf(body)).toBe(PAGE_SOURCE);
    expect(body.children.map((n: { tag: string }) => n.tag)).toEqual(['main']);
  });

  it('a page without head elements has no Head group', () => {
    const win = new JSDOM(`<body><main data-feega-src="a.svelte:1:1"></main></body>`).window;

    expect(treeOf(win.document)[0].children.map((n: { name: string }) => n.name)).toEqual(['body']);
  });
});

describe('moving the selection', () => {
  function ask(move: string, from: string) {
    const win = domOf();
    installBridge(win as unknown as Window);
    const replies: { result: { name: string } | null }[] = [];
    const parent = { postMessage: (data: { result: { name: string } | null }) => replies.push(data) };
    win.dispatchEvent(new win.MessageEvent('message', { data: { type: 'feega:inspect', id: 1, from, move }, source: parent as unknown as Window }));
    return replies[0].result?.name ?? null;
  }

  it('parent, first child, next and previous sibling', () => {
    expect(ask('parent', 'src/lib/Hero.svelte:3:3')).toBe('Hero');
    expect(ask('child', 'src/lib/Hero.svelte:1:1')).toBe('Heading 1');
    expect(ask('next', 'src/lib/Hero.svelte:3:3')).toBe('c');
    expect(ask('previous', 'src/lib/Hero.svelte:3:3')).toBe('Heading 1');
  });

  it('past the last sibling there is nothing to move to', () => {
    expect(ask('next', 'src/lib/Hero.svelte:4:3')).toBeNull();
  });
});

describe('a tree asked before the app rendered', () => {
  it('is sent again once the page fills in', async () => {
    const win = new JSDOM('<body><div id="root"></div></body>').window;
    installBridge(win as unknown as Window);
    const replies: { type: string; tree?: unknown; ops?: { at: (string | number)[]; set: unknown }[] }[] = [];
    const parent = { postMessage: (data: { type: string }) => replies.push(data) };
    win.dispatchEvent(new win.MessageEvent('message', { data: { type: 'feega:tree' }, source: parent as unknown as Window }));
    win.document.getElementById('root')!.innerHTML = '<main data-feega-src="src/App.jsx:3:5">hi</main>';
    await new Promise((resolve) => setTimeout(resolve, 400));

    const trees = replies.filter((r) => r.type.startsWith('feega:tree:'));
    expect(trees.length).toBeGreaterThan(1);
    expect(JSON.stringify(latestTree(replies))).toContain('src/App.jsx');
  });
});

describe('a tree asked before the page changed in place', () => {
  const askTree = (win: JSDOM['window']) => {
    const replies: { type: string; tree?: unknown; ops?: { at: (string | number)[]; set: unknown }[] }[] = [];
    const parent = { postMessage: (data: { type: string }) => replies.push(data) };
    win.dispatchEvent(new win.MessageEvent('message', { data: { type: 'feega:tree' }, source: parent as unknown as Window }));
    return () => JSON.stringify(latestTree(replies));
  };
  const settle = () => new Promise((resolve) => setTimeout(resolve, 400));

  it('is sent again when a class renames a node', async () => {
    const win = new JSDOM('<body><main data-feega-src="src/App.jsx:3:5" class="old"></main></body>').window;
    installBridge(win as unknown as Window);
    const latest = askTree(win);

    win.document.querySelector('main')!.className = 'fresh';
    await settle();

    expect(latest()).toContain('"name":"Fresh"');
  });

  it('is sent again when the source position of a node moves', async () => {
    const win = new JSDOM('<body><main data-feega-src="src/App.jsx:3:5"></main></body>').window;
    installBridge(win as unknown as Window);
    const latest = askTree(win);

    win.document.querySelector('main')!.setAttribute('data-feega-src', 'src/App.jsx:9:5');
    await settle();

    expect(latest()).toContain('"line":9');
  });

  it('is sent again when an inline style changes the display', async () => {
    const win = new JSDOM('<body><main data-feega-src="src/App.jsx:3:5"></main></body>').window;
    installBridge(win as unknown as Window);
    const latest = askTree(win);

    win.document.querySelector('main')!.style.display = 'flex';
    await settle();

    expect(latest()).toContain('"display":"flex"');
  });
});

describe('layers tree position', () => {
  it('carries the computed position of every node', () => {
    const win = new JSDOM(`<body><main data-feega-src="a.svelte:1:1"><div style="position:absolute" data-feega-src="a.svelte:2:3">a</div><div style="position:sticky" data-feega-src="a.svelte:3:3">b</div><div data-feega-src="a.svelte:4:3">c</div></main></body>`).window;

    const [html] = treeOf(win.document);
    const [body] = html.children;
    const [main] = body.children;

    expect(main.position).toBe('static');
    expect(main.children.map((c: { position: string }) => c.position)).toEqual(['absolute', 'sticky', 'static']);
    expect(html.position).toBe('static');
    expect(body.position).toBe('static');
  });
});

describe('multi-root components', () => {
  const fragment = (n: number) => `<div data-feega-src="src/App.tsx:${n}:5">a</div><h1 data-feega-src="src/App.tsx:${n + 1}:5">b</h1><p data-feega-src="src/App.tsx:${n + 2}:5">c</p>`;
  const bodyOf = (inner: string) => treeOf(new JSDOM(`<body><div id="root" data-feega-src="index.html:1:1">${inner}</div></body>`).window.document)[0].children[0].children[0];

  it('groups the roots of one fragment instance under one component row', () => {
    const root = bodyOf(fragment(10));

    expect(root.children.map((n: { name: string }) => n.name)).toEqual(['App']);
    expect(root.children[0]).toEqual(expect.objectContaining({ component: true, source: { file: 'src/App.tsx', line: 10, col: 5 }, instance: 0 }));
    expect(root.children[0].children.map((n: { tag: string; component: boolean }) => [n.tag, n.component])).toEqual([['div', false], ['h1', false], ['p', false]]);
  });

  it('keeps two instances of a fragment component as two rows', () => {
    const root = bodyOf(fragment(10) + fragment(10));

    expect(root.children.map((n: { name: string; instance: number }) => [n.name, n.instance])).toEqual([['App', 0], ['App', 1]]);
    expect(root.children[1].children).toHaveLength(3);
  });

  it('leaves single-root component instances unchanged', () => {
    const root = bodyOf(`<section data-feega-src="src/Card.svelte:1:1"></section><section data-feega-src="src/Card.svelte:1:1"></section>`);

    expect(root.children).toEqual([expect.objectContaining({ name: 'Card', component: true, count: 2 })]);
  });

  it('says what the page shows of each node', () => {
    const win = new JSDOM(`<body><main data-feega-src="a.tsx:1:1"><p data-feega-src="a.tsx:2:1" style="visibility:hidden">x</p><div aria-hidden="true"><p data-feega-src="a.tsx:3:1">y</p></div></main></body>`).window;
    const [main] = treeOf(win.document)[0].children[0].children;
    const [hidden, covered] = main.children;

    expect(hidden.seen).toEqual({ display: 'block', visibility: 'hidden', width: 0, height: 0, ariaHidden: false, text: 'x' });
    expect(covered.seen.ariaHidden).toBe(true);
    expect(covered.seen.text).toBe('y');
  });
});

describe('a tree kept fresh on a page that never stops changing', () => {
  const treesOf = (win: JSDOM['window']) => {
    const replies: { type: string }[] = [];
    const parent = { postMessage: (data: { type: string }) => replies.push(data) };
    win.dispatchEvent(new win.MessageEvent('message', { data: { type: 'feega:tree' }, source: parent as unknown as Window }));
    const sent = () => replies.filter((r) => r.type.startsWith('feega:tree:')).length;

    return Object.assign(sent, { replies });
  };
  const restOf = (win: JSDOM['window'], on: boolean) => win.dispatchEvent(new win.MessageEvent('message', { data: { type: 'feega:rest', on } }));
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const keepChanging = (win: JSDOM['window'], ms: number) => {
    const main = win.document.querySelector('main')!;
    const timer = setInterval(() => (main.textContent = String(Math.random())), 20);
    return wait(ms).then(() => clearInterval(timer));
  };
  const pageWith = () => new JSDOM('<body><main data-feega-src="src/App.jsx:3:5">x</main></body>').window;

  it('waits longer after a slow build, so the page keeps most of the thread', async () => {
    const win = pageWith();
    let clock = 0;
    Object.defineProperty(win, 'performance', { value: { now: () => (clock += 100) } });
    installBridge(win as unknown as Window);
    const sent = treesOf(win);

    await keepChanging(win, 1500);

    expect(sent()).toBeLessThanOrEqual(3);
  });

  it('sends the whole tree first and only the changed field after', async () => {
    const win = pageWith();
    installBridge(win as unknown as Window);
    const sent = treesOf(win);

    await keepChanging(win, 400);

    const [first, ...later] = sent.replies as { type: string; seq: number; ops?: unknown[] }[];
    expect({ first: first.type, later: [...new Set(later.map((m) => m.type))], seqs: sent.replies.map((m) => (m as { seq: number }).seq) }).toEqual({ first: 'feega:tree:result', later: ['feega:tree:patch'], seqs: sent.replies.map((_, i) => i + 1) });
  });

  it('says nothing when an element only changes its size in pixels', async () => {
    const win = pageWith();
    let px = 8;
    win.Element.prototype.getBoundingClientRect = () => ({ width: px, height: px }) as DOMRect;
    installBridge(win as unknown as Window);
    const sent = treesOf(win);

    px = 9;
    win.document.querySelector('main')!.setAttribute('style', 'width:9px');
    await wait(400);

    expect(sent()).toBe(1);
  });

  it('is not rebuilt while the frame rests, and comes back when it wakes', async () => {
    const win = pageWith();
    installBridge(win as unknown as Window);
    const sent = treesOf(win);
    restOf(win, true);
    const whileResting = sent();

    await keepChanging(win, 500);
    const afterResting = sent();
    restOf(win, false);
    await wait(400);

    expect({ grewWhileResting: afterResting - whileResting, grewOnWake: sent() - afterResting > 0 }).toEqual({ grewWhileResting: 0, grewOnWake: true });
  });
});

describe('a frame at rest', () => {
  it('rests the frames embedded in the page too', () => {
    const win = new JSDOM('<body><iframe></iframe></body>').window;
    installBridge(win as unknown as Window);
    const told = vi.spyOn(win.document.querySelector('iframe')!.contentWindow!, 'postMessage');

    win.dispatchEvent(new win.MessageEvent('message', { data: { type: 'feega:rest', on: true } }));

    expect(told).toHaveBeenCalledWith({ type: 'feega:rest', on: true }, '*');
  });
});
