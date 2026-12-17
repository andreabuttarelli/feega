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

  it('records how to reach each branch: the source, which one of a list, and click or hover', async () => {
    const row = `<li><button aria-expanded="false" data-feega-src="list.svelte:1:1" onclick="this.setAttribute('aria-expanded', String(this.getAttribute('aria-expanded') !== 'true'))">Row</button></li>`;
    const found = await run(page(`<ul>${row}${row}</ul>`));
    const rows = found.filter((b) => b.src === 'list.svelte:1:1');

    expect(rows.map((b) => b.step)).toEqual([
      { src: 'list.svelte:1:1', nth: 0, act: 'click', role: 'button', name: 'Row', opens: 'menu' },
      { src: 'list.svelte:1:1', nth: 1, act: 'click', role: 'button', name: 'Row', opens: 'menu' }
    ]);
  });
});

const CALENDAR = `
  <header>
    <button id="add" aria-haspopup="true" aria-expanded="false" data-feega-src="cal.svelte:2:3">Add</button>
    <div id="menu" role="menu" hidden>
      <button role="menuitem" id="event" data-feega-src="cal.svelte:4:5">New event</button>
      <button role="menuitem" id="allday" data-feega-src="cal.svelte:5:5">All-day event</button>
      <button role="menuitem" id="delete" data-feega-src="cal.svelte:6:5">Delete all</button>
    </div>
  </header>
  <dialog id="dlg"><form><input name="title"><button type="submit">Save</button></form></dialog>
  <script>
    const add = document.getElementById('add');
    const menu = document.getElementById('menu');
    const dlg = document.getElementById('dlg');
    const closeMenu = () => { menu.hidden = true; add.setAttribute('aria-expanded', 'false'); };
    add.onclick = () => { const open = menu.hidden; menu.hidden = !open; add.setAttribute('aria-expanded', String(open)); };
    document.getElementById('event').onclick = () => { closeMenu(); dlg.setAttribute('open', ''); };
    window.__deleted = false;
    document.getElementById('delete').onclick = () => { window.__deleted = true; };
  </script>`;

const calendarPage = () =>
  new JSDOM(`<body>${CALENDAR}</body>`, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' }).window as unknown as Window;

describe('branchesOf: menu items', () => {
  it('opens the menu, then the modal a menu item opens, as a branch of the menu', async () => {
    const found = await run(calendarPage());

    expect(found.map((b) => [b.id, b.parent, b.label, b.kind])).toEqual([
      ['b1', null, 'Add', 'menu'],
      ['b2', 'b1', 'New event', 'menu']
    ]);
  });

  it('gives the modal the click path through the menu', async () => {
    const found = await run(calendarPage());

    expect(found[1].step).toEqual({ src: 'cal.svelte:4:5', nth: 0, act: 'click', role: 'menuitem', name: 'New event', opens: 'menu' });
  });

  it('never presses an item that destroys something', async () => {
    const win = calendarPage();

    await run(win);

    expect((win as unknown as { __deleted: boolean }).__deleted).toBe(false);
  });

  it('puts the calendar back as it found it', async () => {
    const win = calendarPage();
    const before = win.document.body.innerHTML;

    await run(win);

    expect(win.document.body.innerHTML).toBe(before);
  });
});

const NAV = `
  <style>
    .menu{display:none}
    li:hover > .menu{display:block}
    .plain{display:inline}
  </style>
  <nav>
    <ul>
      <li><a href="/products" id="products" data-feega-src="nav.svelte:3:5">Products</a><ul class="menu"><li><a href="/a">Alpha</a></li><li><a href="/b">Beta</a></li></ul></li>
      <li><a href="/pricing" id="pricing" data-feega-src="nav.svelte:4:5">Pricing</a></li>
      <li id="res"><a href="/res" data-feega-src="nav.svelte:6:5">Resources</a></li>
      <li><a href="/docs" id="docs" data-feega-src="nav.svelte:5:5">Docs</a><div class="mega" id="mega" hidden><a href="/guide">Guide</a></div></li>
    </ul>
  </nav>
  <script>
    const docs = document.getElementById('docs');
    docs.addEventListener('mouseenter', () => { document.getElementById('mega').hidden = false; });
    docs.addEventListener('mouseleave', () => { document.getElementById('mega').hidden = true; });
    const res = document.getElementById('res');
    res.addEventListener('mouseenter', () => { const d = document.createElement('div'); d.id = 'made'; d.innerHTML = '<a href="/x">Guides</a>'; res.append(d); });
    res.addEventListener('mouseleave', () => document.getElementById('made')?.remove());
  </script>`;

const navPage = () => new JSDOM(`<body>${NAV}</body>`, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' }).window as unknown as Window;

describe('branchesOf: a trigger with no source tag', () => {
  it('still records how to find it, by role and name', async () => {
    const found = await run(page());

    expect(found.find((b) => b.label === 'FAQ')?.step).toEqual({ src: null, nth: -1, act: 'click', role: 'button', name: 'FAQ', opens: 'details' });
  });
});

describe('branchesOf: an item that removes itself', () => {
  it('records where the item was before the click took it out of the page', async () => {
    const win = new JSDOM(
      `<body><button id="add" aria-haspopup="true" aria-expanded="false" onclick="document.getElementById('menu').hidden = false; this.setAttribute('aria-expanded', 'true')">Add</button>
        <div id="menu" role="menu" hidden><button role="menuitem" data-feega-src="x.svelte:4:5" onclick="document.getElementById('menu').remove(); document.getElementById('dlg').setAttribute('open', '')">New event</button></div>
        <dialog id="dlg"><p>form</p></dialog></body>`,
      { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' }
    ).window as unknown as Window;

    const found = await run(win);

    expect(found.find((b) => b.label === 'New event')?.step).toEqual({ src: 'x.svelte:4:5', nth: 0, act: 'click', role: 'menuitem', name: 'New event', opens: 'menu' });
  });
});

describe('branchesOf: hover menus', () => {
  it('opens a menu that a :hover rule shows, one a script unhides and one a script builds, on mouseenter', async () => {
    const found = await run(navPage());

    expect(found.map((b) => [b.label, b.step?.act])).toEqual([
      ['Products', 'hover'],
      ['Resources', 'hover'],
      ['Docs', 'hover']
    ]);
  });

  it('skips an item with nothing to reveal', async () => {
    const found = await run(navPage());

    expect(found.map((b) => b.label)).not.toContain('Pricing');
  });

  it('leaves no hover behind', async () => {
    const win = navPage();
    const before = win.document.body.innerHTML;

    await run(win);

    expect(win.document.body.innerHTML).toBe(before);
    expect(win.document.getElementById('mega')!.hidden).toBe(true);
  });

  it('visits triggers in the order of the page, hover or click', async () => {
    const win = navPage();
    const late = win.document.createElement('button');
    late.textContent = 'Late';
    late.setAttribute('aria-expanded', 'false');
    late.setAttribute('onclick', "this.setAttribute('aria-expanded', String(this.getAttribute('aria-expanded') !== 'true'))");
    win.document.querySelector('nav')!.append(late);

    const labels = (await run(win)).map((b) => b.label);

    expect(labels[0]).toBe('Products');
    expect(labels.at(-1)).toBe('Late');
  });
});
