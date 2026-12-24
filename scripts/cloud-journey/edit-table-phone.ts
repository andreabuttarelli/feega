import type { Page } from 'playwright';
import { frameOf } from './browser';
import { Answer, absent, answer, leaveByBlur, liveReady, noRefusal, present, settle, times, type Edit } from './edit-kit';

const HEADING = 'h1';
const BUTTON = 'button';
const PICTURE = 'img';
const FIRST_LINK = 'a >> nth=0';
const SECOND_LINK = 'a >> nth=1';

enum Tile {
  Colour = 'colour',
  Text = 'text',
  Space = 'space',
  Corners = 'corners',
  Image = 'image',
  Link = 'link'
}

const SHEET_TIMEOUT_MS = 15_000;
const PICK_TIMEOUT_MS = 30_000;
const NOTE_PICTURE = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

export const sheet = (page: Page) => page.getByTestId('phone-element');

async function useEditMode(page: Page): Promise<void> {
  const mode = page.getByTestId('phone-mode');
  const label = (await mode.getAttribute('aria-label')) ?? '';
  /^using/i.test(label) && (await mode.click());
}

async function closeSheet(page: Page): Promise<void> {
  const close = page.getByTestId('phone-element-close');
  (await close.count()) > 0 && (await close.click().catch(() => undefined));
  await settle();
}

async function select(page: Page, selector: string): Promise<void> {
  await useEditMode(page);
  await closeSheet(page);
  await liveReady(page);
  const box = await (await frameOf(page)).locator(selector).first().boundingBox({ timeout: PICK_TIMEOUT_MS });
  if (!box) {
    throw new Error(`the ${selector} of the live page has no box`);
  }
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await sheet(page).waitFor({ timeout: SHEET_TIMEOUT_MS });
  await settle();
}

const openTile = async (page: Page, tile: Tile): Promise<void> => {
  await page.getByTestId(`phone-tile-${tile}`).click();
  await settle();
};

async function typeIn(page: Page, label: string, value: string): Promise<void> {
  const field = page.getByTestId('phone-control').getByLabel(label, { exact: true }).first();
  await field.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type(value);
  await page.keyboard.press('Enter');
  await settle();
}

const choose = async (page: Page, choice: string): Promise<void> => {
  await page.getByTestId(`phone-choice-${choice}`).click();
  await settle();
};

const recolour = async (page: Page, selector: string, hex: string, how: Answer): Promise<void> => {
  await select(page, selector);
  await openTile(page, Tile.Colour);
  await typeIn(page, 'Hex', hex);
  await answer(page, how);
};

const withRows = async (page: Page, selector: string, tile: Tile, label: string, value: string): Promise<void> => {
  await select(page, selector);
  await openTile(page, tile);
  await typeIn(page, label, value);
  await answer(page, Answer.Apply);
};

const chooseIn = async (page: Page, selector: string, tile: Tile, choice: string): Promise<void> => {
  await select(page, selector);
  await openTile(page, tile);
  await choose(page, choice);
  await answer(page, Answer.Apply);
};

async function replacePicture(page: Page): Promise<void> {
  await select(page, PICTURE);
  await openTile(page, Tile.Image);
  const chooser = page.waitForEvent('filechooser', { timeout: SHEET_TIMEOUT_MS });
  await page.getByTestId('phone-photo-choose').click();
  await (await chooser).setFiles({ name: 'journey-phone.png', mimeType: 'image/png', buffer: NOTE_PICTURE });
  await settle();
}

async function undoOnce(page: Page): Promise<void> {
  process.env.EDIT_TRACE && console.log(`TRACE undo button: ${await page.getByTestId('phone-undo').evaluate((el) => `disabled=${(el as HTMLButtonElement).disabled}`).catch(() => 'missing')}`);
  await page.getByTestId('phone-undo').click();
  await settle();
}

async function redoOnce(page: Page): Promise<void> {
  await page.getByTestId('phone-redo').click();
  await settle();
}

const SHARED_RULE = 'color: #00ff00';
const OWN_RULE = 'color: #0000ff';

const EDITOR_READY_MS = 90_000;

export async function afresh(page: Page): Promise<void> {
  const startedMs = Date.now();
  await page.reload();
  await page.locator('iframe').first().waitFor({ timeout: EDITOR_READY_MS });
  const frameMs = Date.now() - startedMs;
  const liveMs = await liveReady(page);
  console.log(`phone start: iframe after ${frameMs} ms, live page after ${frameMs + liveMs} ms`);
  await settle();
}

const fresh = (edit: Edit): Edit => ({ ...edit, run: async (page, pointer) => (await afresh(page), edit.run(page, pointer)) });

export const EACH_ON_ITS_OWN: Edit[] = [
  { name: 'colour', run: (page) => recolour(page, HEADING, '#ff3300', Answer.Apply), expect: [present('color: #ff3300')] },
  { name: 'font size', run: (page) => withRows(page, HEADING, Tile.Text, 'font-size', '44'), expect: [present('font-size: 44px')] },
  { name: 'weight', run: (page) => chooseIn(page, HEADING, Tile.Text, '300'), expect: [present('font-weight: 300')] },
  { name: 'align', run: (page) => chooseIn(page, HEADING, Tile.Text, 'text-right'), expect: [present('text-align: right')] },
  { name: 'spacing', run: (page) => withRows(page, HEADING, Tile.Space, 'padding-all', '20'), expect: [present('padding: 20px')] },
  { name: 'corners', run: (page) => withRows(page, BUTTON, Tile.Corners, 'radius', '14'), expect: [present('border-radius: 14px')] },
  { name: 'image', run: replacePicture, expect: [present('journey-phone\\.png')] },
  {
    name: 'link',
    run: async (page) => {
      await select(page, FIRST_LINK);
      await openTile(page, Tile.Link);
      await page.getByTestId('phone-link-address').fill('https://example.com/journey-phone');
      await page.getByTestId('phone-link-address').press('Enter');
      await settle();
    },
    expect: [present('example\\.com/journey-phone')]
  },
  {
    name: 'undo',
    run: async (page) => {
      await withRows(page, PICTURE, Tile.Corners, 'radius', '6');
      await undoOnce(page);
    },
    expect: [absent('border-radius: 6px')]
  },
  {
    name: 'redo',
    run: async (page) => {
      await withRows(page, PICTURE, Tile.Corners, 'radius', '9');
      await undoOnce(page);
      await redoOnce(page);
    },
    expect: [present('border-radius: 9px')]
  },
  { name: 'shared colour: change all', run: (page) => recolour(page, FIRST_LINK, '#00ff00', Answer.Apply), expect: [present(SHARED_RULE), absent('61dafb')] },
  { name: 'shared colour: only here', run: (page) => recolour(page, SECOND_LINK, '#0000ff', Answer.ElementOnly), expect: [present(OWN_RULE), times(SHARED_RULE, 1)] },
  {
    name: 'same value',
    run: async (page) => (await withRows(page, HEADING, Tile.Text, 'font-size', '44'), await noRefusal(page)),
    expect: [times('font-size: 44px', 1)]
  },
  {
    name: 'same value, left by blur',
    run: async (page) => {
      await select(page, HEADING);
      await openTile(page, Tile.Text);
      await leaveByBlur(page, page.getByTestId('phone-control').getByLabel('font-size', { exact: true }).first(), '44');
      await noRefusal(page);
    },
    expect: [times('font-size: 44px', 1)]
  }
];

export const PHONE_EDITS: Edit[] = EACH_ON_ITS_OWN.map(fresh);
