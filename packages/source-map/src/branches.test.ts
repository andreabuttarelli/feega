import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { MAX_BRANCHES, branchesOf } from './branches.js';

const PNG = 'iVBORw0KGgo=';
const render = async () => `data:image/png;base64,${PNG}`;

const SCRIPT = `
  const toggle = (el, name) => el.setAttribute(name, el.getAttribute(name) === 'true' ? 'false' : 'true');
  const menu = document.getElementById('menu');
  const list = document.getElementById('list');
  menu.onclick = () => { toggle(menu, 'aria-expanded'); list.hidden = menu.getAttribute('aria-expanded') !== 'true'; };
  const more = document.getElementById('more');
  const sub = document.getElementById('sub');
  more.onclick = () => { toggle(more, 'aria-expanded'); sub.hidden = more.getAttribute('aria-expanded') !== 'true'; };
  const tabs = [...document.querySelectorAll('[role=tab]')];
  tabs.forEach((tab) => (tab.onclick = () => tabs.forEach((t) => t.setAttribute('aria-selected', String(t === tab)))));
  const dlg = document.getElementById('dlg');
  document.getElementById('open').onclick = () => dlg.setAttribute('open', '');
`;

const page = (extra = '') =>
  new JSDOM(
    `<body>
      <nav>
        <button id="menu" aria-expanded="false" aria-haspopup="true" data-feega-src="src/Nav.svelte:3:5">Products</button>
        <ul id="list" hidden><li><button id="more" aria-expanded="false" aria-haspopup="true">More</button><ul id="sub" hidden><li>Deep</li></ul></li></ul>
      </nav>
      <details><summary>FAQ</summary><p>answer</p></details>
      <div role="tablist"><button role="tab" aria-selected="true">One</button><button role="tab" aria-selected="false">Two</button></div>
      <button id="open" aria-haspopup="dialog" aria-controls="dlg">Open modal</button><dialog id="dlg"><p>hello</p></dialog>
      <a href="/elsewhere" aria-haspopup="true">Go</a>
      <form><button>Send</button><button type="submit" aria-expanded="false">Send too</button></form>
      ${extra}
      <script>${SCRIPT}</script>
    </body>`,
    { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' }
  ).window as unknown as Window;

const run = (win: Window, options = {}) => branchesOf(win, { scale: 1, maxHeight: 15000, settle: 0, ...options }, render);

describe('branchesOf', () => {
  it('opens each menu, details, tab and modal, and names it by its trigger', async () => {
    const found = await run(page());

    expect(found.map((b) => [b.id, b.parent, b.label])).toEqual([
      ['b1', null, 'Products'],
      ['b2', 'b1', 'More'],
      ['b3', null, 'FAQ'],
      ['b4', null, 'Two'],
      ['b5', null, 'Open modal']
    ]);
  });

  it('draws each branch and says where its trigger was', async () => {
    const [menu] = await run(page());

    expect(menu).toMatchObject({ png: PNG, src: 'src/Nav.svelte:3:5', kind: 'menu' });
  });

  it('puts the page back as it found it', async () => {
    const win = page();
    const before = win.document.body.innerHTML;

    await run(win);

    expect(win.document.body.innerHTML).toBe(before);
  });

  it('never clicks a link or a button that submits a form', async () => {
    const win = page('<button id="trap" type="button" aria-expanded="false" onclick="window.__clicked = true">Trap</button>');
    const clicks: string[] = [];
    win.document.addEventListener('click', (e) => clicks.push((e.target as Element).textContent ?? ''), true);

    await run(win);

    expect(clicks).not.toContain('Go');
    expect(clicks).not.toContain('Send');
    expect(clicks).not.toContain('Send too');
  });

  it('keeps no branch for a click that changed nothing', async () => {
    const found = await run(page('<button type="button" aria-expanded="false">Inert</button>'));

    expect(found.map((b) => b.label)).not.toContain('Inert');
  });

  it('stops at the first level when asked for none below', async () => {
    const found = await run(page(), { depth: 1 });

    expect(found.every((b) => b.parent === null)).toBe(true);
  });

  it('keeps to the cap', async () => {
    const many = Array.from({ length: MAX_BRANCHES + 3 }, (_, i) => `<details><summary>D${i}</summary>x</details>`).join('');

    expect((await run(page(many))).length).toBe(MAX_BRANCHES);
  });
});
