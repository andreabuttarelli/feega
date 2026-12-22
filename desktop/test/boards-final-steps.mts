import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { ElectronApplication, Page } from 'playwright';

export type Ctx = {
  app: ElectronApplication;
  p: Page;
  project: string;
  check: (ok: boolean, label: string) => void;
  note: (text: string) => void;
  turn: (prompt: string) => string;
  shot: (label: string) => Promise<void>;
  relaunch: () => Promise<void>;
};
export type Step = { name: string; run: (c: Ctx) => Promise<void> };

const BOARD_TITLE = 'Pricing work';

export const boardsDir = (c: Ctx) => join(c.project, '.feega/boards');
export const boardDir = (c: Ctx) => {
  const root = boardsDir(c);
  const found = existsSync(root) ? readdirSync(root).filter((one) => existsSync(join(root, one, 'board.json'))) : [];

  return join(root, found.find((one) => readFileSync(join(root, one, 'board.json'), 'utf8').includes(BOARD_TITLE)) ?? found[0] ?? '');
};
export type Row = { id: string; kind: string; x: number; y: number; w: number; h: number; name?: string; source: string; hidden?: boolean; locked?: boolean };
export const rowsOf = (c: Ctx): Row[] => (JSON.parse(readFileSync(join(boardDir(c), 'board.json'), 'utf8')) as { items: Row[] }).items;
export const items = (c: Ctx) => c.p.locator('[data-testid=board-item]');

type Seen = { total: number; inside: number; visible: number; names: string[] };

export const seen = (c: Ctx): Promise<Seen> =>
  c.p.evaluate(() => {
    const canvas = document.querySelector('[data-testid=board-canvas]')!.getBoundingClientRect();
    const rects = [...document.querySelectorAll('[data-testid=board-item]')].map((one) => one.getBoundingClientRect());
    const inside = (r: DOMRect) => r.left >= canvas.left - 1 && r.top >= canvas.top - 1 && r.right <= canvas.right + 1 && r.bottom <= canvas.bottom + 1;
    const visible = (r: DOMRect) => r.right > canvas.left && r.left < canvas.right && r.bottom > canvas.top && r.top < canvas.bottom;

    return { total: rects.length, inside: rects.filter(inside).length, visible: rects.filter(visible).length, names: [] };
  });

const pasteImage = (p: Page) =>
  p.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 320;
    const ctx = canvas.getContext('2d')!;
    const gradient = ctx.createLinearGradient(0, 0, 480, 320);
    gradient.addColorStop(0, '#ff6a00');
    gradient.addColorStop(1, '#1f4bff');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 480, 320);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 48px sans-serif';
    ctx.fillText('reference', 120, 180);
    const blob: Blob = await new Promise((done) => canvas.toBlob((b) => done(b!), 'image/png'));
    const data = new DataTransfer();
    data.items.add(new File([blob], 'reference.png', { type: 'image/png' }));
    (document.activeElement ?? document.body).dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });

const createBoard: Step = {
  name: 'create a board, name it',
  run: async (c) => {
    const { p } = c;
    await p.locator('[data-testid=flows-mode]').click();
    await p.locator('[data-testid=boards-list]').waitFor();
    await c.shot('flows-empty');
    await p.locator('[data-testid=board-new-empty], [data-testid=board-new]').first().click();
    await p.locator('[data-testid=board-rename]').waitFor();
    const title = p.locator('[data-testid=board-rename]');
    await title.fill(BOARD_TITLE);
    await title.press('Enter');
    await p.waitForTimeout(800);
    c.check(readFileSync(join(boardDir(c), 'board.json'), 'utf8').includes(BOARD_TITLE), 'the board has its name on disk');
  }
};

const writeNotes: Step = {
  name: 'two notes and a doc',
  run: async (c) => {
    const { p } = c;
    for (const text of ['Yearly plan needs a clearer discount', 'Ask legal about the VAT line']) {
      await p.locator('[data-testid=board-add-text]').click();
      const edit = p.locator('[data-testid=board-text-edit]');
      await edit.waitFor({ timeout: 5000 });
      await edit.type(text);
      await edit.press('Escape');
      await p.waitForTimeout(600);
    }
    await p.locator('[data-testid=board-add-doc]').click();
    const doc = p.locator('[data-testid=board-doc-edit]');
    await doc.waitFor({ timeout: 5000 });
    await doc.type('# Pricing brief\n\n- three plans\n- yearly saves 20%');
    await doc.press('Escape');
    await p.waitForTimeout(1200);
    await p.locator('[data-testid=board-fit]').click();
    await p.waitForTimeout(600);
    const kinds = rowsOf(c).map((r) => r.kind).sort().join(',');
    c.check(kinds === 'doc,text,text', `board holds two texts and a doc (${kinds})`);
  }
};

const pasteAnImage: Step = {
  name: 'paste an image',
  run: async (c) => {
    await c.p.locator('[data-testid=board-canvas]').click({ position: { x: 40, y: 400 } });
    await pasteImage(c.p);
    await c.p.waitForTimeout(1500);
    await c.p.locator('[data-testid=board-fit]').click();
    c.check(rowsOf(c).some((r) => r.kind === 'image'), 'the image is a row of the board');
  }
};

const addView = async (c: Ctx, route: string, device: string) => {
  (await c.p.locator('[data-testid=board-view-picker]').count()) || (await c.p.locator('[data-testid=board-add-view]').click());
  await c.p.locator('[data-testid=board-view-page]').selectOption(route);
  await c.p.locator('[data-testid=board-view-device]').selectOption(device);
  await c.p.locator('[data-testid=board-view-add]').click();
  await c.p.waitForTimeout(1500);
};

const addViews: Step = {
  name: 'home on a phone, pricing on a desktop',
  run: async (c) => {
    await addView(c, '/', 'phone');
    await addView(c, '/pricing', 'desktop');
    await c.p.locator('[data-testid=board-fit]').click();
    await c.p.waitForTimeout(1500);
    const all = await seen(c);
    await c.shot('after-fit');
    c.check(all.total > 0 && all.inside === all.total, `Zoom to fit shows every item (${all.inside} of ${all.total} inside the canvas)`);
    await c.p.locator('[data-testid=board-items] [role=treeitem]', { hasText: 'Pricing' }).first().click();
    await c.p.locator('[data-testid=canvas-frame] iframe:visible').first().waitFor({ timeout: 40000 });
    await c.p.waitForTimeout(6000);
    const views = rowsOf(c).filter((r) => r.kind === 'view');
    c.check(views.length === 2, `two views on the board (${views.length})`);
  }
};

const addComponent: Step = {
  name: 'a real component with two variants',
  run: async (c) => {
    const { p } = c;
    if (!rowsOf(c).some((r) => r.kind === 'component')) {
      (await p.locator('[data-testid=board-component-picker]').count()) || (await p.locator('[data-testid=board-add-component]').click());
      await p.locator('[data-testid=board-component-search]').fill('Callout');
      await p.locator('[data-testid=board-component-option][data-name=Callout]').click();
    }
    const bar = p.locator('[data-testid=component-item-bar]');
    await bar.waitFor({ timeout: 20000 });
    let chips = await bar.locator('[data-testid=variant-chip]').count();
    chips < 2 && (await bar.locator('[data-testid=variant-suggest]').click());
    await p.waitForTimeout(1000);
    chips = await bar.locator('[data-testid=variant-chip]').count();
    chips < 2 && c.note('Suggest variants added nothing for a component without typed props');
    chips < 2 && (await bar.locator('[data-testid=variant-add]').click());
    await p.waitForTimeout(1000);
    chips = await bar.locator('[data-testid=variant-chip]').count();
    while (chips > 2) {
      await bar.locator('[data-testid=variant-remove]').click();
      chips = await bar.locator('[data-testid=variant-chip]').count();
    }
    c.check(chips === 2, `the component has two variants (${chips})`);
    await p.waitForTimeout(8000);
  }
};

const askPoster: Step = {
  name: 'Claude makes a 1080x1350 pricing poster on this board',
  run: async (c) => {
    const said = c.turn("On the existing board named 'Pricing work' (do not create a new board), add a 1080x1350 graphic frame poster about the pricing page, using this app's own styles. Keep it small: a heading, one line, one price.");
    if (/limit|hit your/i.test(said) && !rowsOf(c).some((r) => r.kind === 'frame')) {
      c.note(`Claude unavailable (${said.trim().slice(0, 60)}): frame added from the toolbar instead`);
      (await c.p.locator('[data-testid=board-frame-presets]').count()) || (await c.p.locator('[data-testid=board-add-frame]').click());
      await c.p.locator('[data-testid=board-frame-preset]', { hasText: 'Post' }).click();
      await c.p.waitForTimeout(3000);
    }
    await c.p.waitForTimeout(3000);
    const frames = rowsOf(c).filter((r) => r.kind === 'frame');
    c.check(frames.length >= 1 && frames.some((r) => r.w === 1080 && r.h === 1350), `a 1080x1350 frame is on the board (${frames.map((r) => `${r.w}x${r.h}`)})`);
    await c.p.locator('[data-testid=board-items] [role=treeitem]', { hasText: 'Frame' }).first().click().catch(() => undefined);
    await c.p.waitForTimeout(8000);
  }
};

const posterFile = (c: Ctx) => {
  const dir = boardDir(c);
  const name = readdirSync(dir).find((one) => /^frame.*\.(svelte|tsx|vue)$/.test(one));

  return name ? join(dir, name) : '';
};

const focusPoster = async (c: Ctx) => {
  await c.p.locator('[data-testid=flows-mode]').click();
  await c.p.locator('[data-testid=board-row]', { hasText: BOARD_TITLE }).first().click();
  await c.p.locator('[data-testid=board-items] [role=treeitem]', { hasText: 'Pricing poster' }).first().click();
  await c.p.locator('[data-testid=canvas-frame] iframe:visible').first().waitFor({ timeout: 40000 });
  await c.p.waitForTimeout(4000);
};

const editByHand: Step = {
  name: 'edit a word of the poster by hand',
  run: async (c) => {
    const { p } = c;
    await focusPoster(c);
    const word = p.locator('[data-testid=board-items] [role=treeitem]').filter({ hasText: /^\s*pricing\s*$/i }).first();
    for (let pass = 0; pass < 8 && !(await word.count()); pass++) {
      const closed = p.locator('[data-testid=board-items] [role=treeitem][aria-expanded=false]').filter({ hasNotText: /Pricing · desktop|Home · phone|Callout/ });
      (await closed.count()) && (await closed.first().locator('.twist').first().click());
      await p.waitForTimeout(600);
    }
    await word.waitFor({ timeout: 20000 });
    await word.click();
    const pick = p.locator('[data-testid=board-frame-pick]');
    await pick.waitFor({ timeout: 20000 });
    await p.waitForTimeout(800);
    await c.shot('inside-poster');
    const at = (await pick.boundingBox())!;
    await p.mouse.dblclick(at.x + at.width / 2, at.y + at.height / 2);
    await p.waitForTimeout(600);
    await p.keyboard.press('Meta+a');
    await p.keyboard.type('Forever free editor');
    await p.keyboard.press('Escape');
    await p.waitForTimeout(2500);
    c.check(readFileSync(posterFile(c), 'utf8').includes('Forever free editor'), 'the typed text is in the poster source file');
  }
};

const readPoster = (c: Ctx) => readFileSync(posterFile(c), 'utf8');

const accentFrom = (text: string) => text.match(/#[0-9a-fA-F]{6}/g) ?? [];

const askAccent: Step = {
  name: 'Claude changes the accent colour',
  run: async (c) => {
    const before = accentFrom(readPoster(c)).filter((one) => one.toLowerCase() === '#1f4bff').length;
    const said = c.turn("On the board 'Pricing work', in the 1080x1350 poster frame, change the colour of the big price to electric blue #1f4bff, nothing else. Edit the frame file through the feega_boards tool.");
    await c.p.waitForTimeout(4000);
    const text = readPoster(c);
    const after = accentFrom(text).filter((one) => one.toLowerCase() === '#1f4bff').length;
    c.check(after > before, `the price is electric blue after the agent edit (${before} blue before, ${after} after) ${said.slice(0, 80)}`);
    c.check(text.includes('Forever free editor'), 'the hand edit survived the agent edit');
    await c.p.waitForTimeout(5000);
  }
};

const treeRow = (c: Ctx, text: string) => c.p.locator('[data-testid=board-items] [role=treeitem]', { hasText: text }).first();
const spots = (c: Ctx) => JSON.stringify(rowsOf(c).map((r) => [r.id, r.x, r.y, r.w, r.h, r.hidden ?? false, r.locked ?? false]));
const history: string[] = ((globalThis as unknown as { __bf?: string[] }).__bf ??= []);

const moveAndAlign: Step = {
  name: 'move items, align them',
  run: async (c) => {
    const { p } = c;
    await p.locator('[data-testid=flows-mode]').click();
    await p.locator('[data-testid=board-row]', { hasText: BOARD_TITLE }).first().click();
    await p.waitForTimeout(1500);
    history.length = 0;
    history.push(spots(c));
    await treeRow(c, 'Ask legal').click();
    await p.keyboard.press('Shift+ArrowDown');
    await p.waitForTimeout(1200);
    history.push(spots(c));
    c.check(history[1] !== history[0], 'arrow keys moved the note');

    await treeRow(c, 'Ask legal').click();
    await treeRow(c, 'Yearly plan').click({ modifiers: ['Shift'] });
    await p.locator('[data-testid=board-arrange]').click().catch(() => undefined);
    await p.locator('[data-testid=board-align-top]').click();
    await p.waitForTimeout(1200);
    const rows = rowsOf(c).filter((r) => r.kind === 'text');
    c.check(rows.length === 2 && rows[0].y === rows[1].y, `the two notes share a top edge (${rows.map((r) => r.y)})`);
    history.push(spots(c));

    await treeRow(c, 'image-').click();
    await p.keyboard.press('Shift+ArrowDown');
    await p.waitForTimeout(1200);
    history.push(spots(c));
    c.check(history[3] !== history[2], 'the image moved');
  }
};

const undoRedo: Step = {
  name: 'undo three times, redo twice',
  run: async (c) => {
    const { p } = c;
    await p.locator('[data-testid=board-canvas]').click({ position: { x: 10, y: 600 } });
    for (let i = 0; i < 3; i++) {
      await p.keyboard.press('Meta+z');
      await p.waitForTimeout(900);
    }
    spots(c) === history[0] || c.note(`undo state ${spots(c)} wanted ${history[0]} (after align ${history[2]})`);
    c.check(spots(c) === history[0], 'three undos return to the state before the moves');
    for (let i = 0; i < 2; i++) {
      await p.keyboard.press('Meta+Shift+z');
      await p.waitForTimeout(900);
    }
    c.check(spots(c) === history[2], 'two redos land on the aligned state');
  }
};

const pricingKey = (c: Ctx) => readdirSync(boardDir(c)).find((one) => /^view-.*\.json$/.test(one) && readFileSync(join(boardDir(c), one), 'utf8').includes('/pricing'))!.replace('.json', '');

const NEW_HEADING = 'plans and prices';
const TREE_HEADING = 'plans and pricing';
const HEADING_AT = { across: 0.2, down: 0.25 };

const editInView: Step = {
  name: 'edit a text inside the pricing view, from the canvas and from the tree',
  run: async (c) => {
    const { p } = c;
    await p.locator('[data-testid=board-canvas]').click({ position: { x: 5, y: 700 } });
    await treeRow(c, 'Pricing · desktop').click();
    await p.waitForTimeout(4000);
    const box = (await p.locator(`[data-testid=canvas-frame][data-key=${pricingKey(c)}]`).boundingBox())!;
    const canvas = (await p.locator('[data-testid=board-canvas]').boundingBox())!;
    const whole = box.x >= canvas.x && box.y >= canvas.y && box.x + box.width <= canvas.x + canvas.width && box.y + box.height <= canvas.y + canvas.height;
    c.check(whole, 'choosing the view in the tree brings all of it on screen');
    await p.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
    await p.waitForTimeout(1500);
    await p.mouse.click(box.x + box.width * HEADING_AT.across, box.y + box.height * HEADING_AT.down);
    await p.locator('[data-testid=board-frame-pick]').waitFor({ timeout: 15000 });
    await c.shot('picked-heading');
    const at = (await p.locator('[data-testid=board-frame-pick]').boundingBox())!;
    const inside = at.x >= box.x && at.y >= box.y && at.x + at.width <= box.x + box.width && at.y + at.height <= box.y + box.height;
    c.check(inside, 'the picked element is inside the pricing view');
    if (!inside) {
      return;
    }
    await p.mouse.dblclick(at.x + at.width / 2, at.y + at.height / 2);
    await p.waitForTimeout(600);
    await p.keyboard.press('Meta+a');
    await p.keyboard.type(NEW_HEADING);
    await p.keyboard.press('Escape');
    await p.waitForTimeout(3000);
    await c.shot('typed-heading');
    const file = join(c.project, 'src/routes/pricing/+page.svelte');
    c.check(readFileSync(file, 'utf8').includes(`<h1>${NEW_HEADING}</h1>`), 'the new heading is in src/routes/pricing/+page.svelte');

    const row = p.locator('[data-testid=board-items] [role=treeitem]').filter({ hasText: NEW_HEADING }).first();
    await row.click();
    await p.waitForTimeout(1500);
    await row.press('Enter');
    await p.waitForTimeout(800);
    await p.keyboard.press('Meta+a');
    await p.keyboard.type(TREE_HEADING);
    await p.keyboard.press('Escape');
    await p.waitForTimeout(3000);
    await c.shot('typed-from-tree');
    c.check(readFileSync(file, 'utf8').includes(`<h1>${TREE_HEADING}</h1>`), 'a text edited starting from its tree row lands in the source');
  }
};

const exportPoster: Step = {
  name: 'export the poster and look at the PNG',
  run: async (c) => {
    const { p } = c;
    await p.keyboard.press('Escape');
    await treeRow(c, 'Pricing poster').click();
    await p.waitForTimeout(2500);
    await p.locator('[data-testid=board-export]').click();
    await p.locator('[data-testid=board-export-1]').click();
    await p.waitForTimeout(9000);
    const dir = join(boardDir(c), 'exports');
    const names = existsSync(dir) ? readdirSync(dir) : [];
    c.check(names.length > 0, `a PNG landed in exports/ (${names})`);
    names[0] && copyFileSync(join(dir, names[0]), join(process.env.SHOTS_DIR!, 'exported-poster.png'));
  }
};

const copyToSecondBoard: Step = {
  name: 'copy the poster into a second board',
  run: async (c) => {
    const { p } = c;
    await treeRow(c, 'Pricing poster').click();
    await p.keyboard.press('Meta+c');
    await p.locator('[data-testid=board-new]').click();
    await p.locator('[data-testid=board-canvas]').waitFor();
    await p.waitForTimeout(1500);
    await p.keyboard.press('Escape');
    await p.locator('[data-testid=board-canvas]').click({ position: { x: 300, y: 400 } });
    await p.keyboard.press('Meta+v');
    await p.waitForTimeout(3000);
    const kinds = await p.locator('[data-testid=board-items] [role=treeitem]').allInnerTexts();
    c.check((await p.locator('[data-testid=canvas-frame]').count()) === 1 && kinds.length > 1, `the second board holds the poster (${kinds.length} rows)`);
  }
};

const hideAndLock: Step = {
  name: 'hide one item, lock another, switch boards and back',
  run: async (c) => {
    const { p } = c;
    await p.locator('[data-testid=board-row]', { hasText: BOARD_TITLE }).first().click();
    await p.waitForTimeout(1500);
    const hideRow = treeRow(c, 'Ask legal');
    await hideRow.hover();
    await hideRow.getByRole('button', { name: 'Hide' }).click();
    const lockRow = treeRow(c, 'Yearly plan');
    await lockRow.hover();
    await lockRow.getByRole('button', { name: 'Lock' }).click();
    await p.waitForTimeout(1500);
    const flags = rowsOf(c).filter((r) => r.hidden || r.locked).map((r) => `${r.id}:${r.hidden ? 'h' : ''}${r.locked ? 'l' : ''}`);
    c.check(flags.length === 2, `one item hidden, one locked on disk (${flags})`);
    await p.locator('[data-testid=board-row]').nth(2).click().catch(() => undefined);
    await p.waitForTimeout(1500);
    await p.locator('[data-testid=board-row]', { hasText: BOARD_TITLE }).first().click();
    await p.waitForTimeout(1500);
    c.check(rowsOf(c).filter((r) => r.hidden || r.locked).length === 2, 'the flags survive switching boards');
    history.length = 0;
    history.push(spots(c));
  }
};

const reopen: Step = {
  name: 'quit and reopen: everything is where it was',
  run: async (c) => {
    const before = spots(c);
    await c.relaunch();
    await c.p.waitForTimeout(4000);
    await c.shot('reopened-untouched');
    const rail = await c.p.locator('[data-testid=flows-mode]').getAttribute('aria-checked');
    c.check(rail === 'true', 'after a restart the rail highlights Flows while the panel shows Boards');
    const resumed = await seen(c);
    c.check(resumed.total > 0 && resumed.visible > 0, `after a restart, before any click, the board shows its items (${resumed.visible} of ${resumed.total} on screen)`);
    c.check(spots(c) === before, 'the board file is unchanged after a restart');
    const rows = await c.p.locator('[data-testid=board-items] [role=treeitem]').count();
    c.check(rows >= rowsOf(c).length, `the tree lists the items again (${rows} rows)`);
  }
};

const gitCheck: Step = {
  name: 'git diff and status hold only what was meant',
  run: async (c) => {
    const status = spawnSync('git', ['status', '--porcelain'], { cwd: c.project, encoding: 'utf8' }).stdout.trim().split('\n');
    const diff = spawnSync('git', ['diff', '--stat'], { cwd: c.project, encoding: 'utf8' }).stdout.trim();
    c.note(`git status: ${status.join(' | ')}`);
    c.note(`git diff: ${diff.replace(/\n/g, ' | ')}`);
    const stray = status.filter((line) => !line.includes('.feega/') && !line.includes('src/routes/pricing/+page.svelte'));
    c.check(stray.length === 0, `only boards and the pricing page changed (${stray.join(', ')})`);
  }
};

export const STEPS: Step[] = [createBoard, writeNotes, pasteAnImage, addViews, addComponent, askPoster, editByHand, askAccent, moveAndAlign, undoRedo, editInView, exportPoster, copyToSecondBoard, hideAndLock, reopen, gitCheck];
