import type { Page } from 'playwright';
import { Answer, absent, answer, leaveByBlur, noRefusal, pick, present, press, settle, times, typeInto, type Edit, type Pointer } from './edit-kit';

const HEADING = 'h1';
const BUTTON = 'button';
const PICTURE = 'img';
const NOTE_PARAGRAPH = 'p:has(code)';
const FIRST_LINK = 'a >> nth=0';
const SECOND_LINK = 'a >> nth=1';
const SHARED_RULE = 'color: #00ff00';
const OWN_RULE = 'color: #0000ff';
const PICTURE_BYTES = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const FILE_CHOOSER_TIMEOUT_MS = 10_000;

const onHeading = async (page: Page, pointer: Pointer, label: string, value: string): Promise<void> => {
  await pick(page, pointer, HEADING);
  await typeInto(page, label, value);
  await answer(page, Answer.Apply);
};

const scopeButton = (page: Page, name: RegExp) => page.getByTestId('right-bar').getByRole('button', { name }).first();

async function recolourLink(page: Page, pointer: Pointer, link: string, scope: RegExp, hex: string, how: Answer): Promise<void> {
  await pick(page, pointer, link);
  await scopeButton(page, scope).click();
  await typeInto(page, 'Fill hex', hex);
  await answer(page, how);
}

async function chooseWeight(page: Page, pointer: Pointer): Promise<void> {
  await pick(page, pointer, HEADING);
  await page.getByTestId('right-bar').getByLabel('Weight', { exact: true }).first().click();
  await page.getByRole('option', { name: /Light/ }).first().click();
  await settle();
  await answer(page, Answer.Apply);
}

async function replacePicture(page: Page, pointer: Pointer): Promise<void> {
  await pick(page, pointer, PICTURE);
  const chooser = page.waitForEvent('filechooser', { timeout: FILE_CHOOSER_TIMEOUT_MS });
  await page.getByTestId('right-bar').getByRole('button', { name: /replace/i }).first().click();
  await (await chooser).setFiles({ name: 'journey-desktop.png', mimeType: 'image/png', buffer: PICTURE_BYTES });
  await settle();
}

async function viaKeyboard(page: Page, pointer: Pointer, selector: string, keys: string): Promise<void> {
  await pick(page, pointer, selector);
  await page.keyboard.press(keys);
  await settle();
}

async function setOpacity(page: Page, pointer: Pointer, value: string): Promise<void> {
  await onHeading(page, pointer, 'opacity', value);
}

export const DESKTOP_EDITS: Edit[] = [
  { name: 'colour', run: (page, pointer) => onHeading(page, pointer, 'Fill hex', '#ff3300'), expect: [present('color: #ff3300')] },
  { name: 'font size', run: (page, pointer) => onHeading(page, pointer, 'font-size', '44'), expect: [present('font-size: 44px')] },
  { name: 'weight', run: chooseWeight, expect: [present('font-weight: 300')] },
  {
    name: 'align',
    run: async (page, pointer) => (await pick(page, pointer, HEADING), await press(page, 'Right'), await answer(page, Answer.Apply)),
    expect: [present('text-align: right')]
  },
  { name: 'spacing', run: (page, pointer) => onHeading(page, pointer, 'padding-all', '20'), expect: [present('padding: 20px')] },
  { name: 'corners', run: (page, pointer) => onHeading(page, pointer, 'radius', '14'), expect: [present('border-radius: 14px')] },
  { name: 'image', run: replacePicture, expect: [present('journey-desktop\\.png')] },
  {
    name: 'link',
    run: async (page, pointer) => (await pick(page, pointer, FIRST_LINK), await typeInto(page, 'Link address', 'https://example.com/journey-desktop')),
    expect: [present('example\\.com/journey-desktop')]
  },
  { name: 'delete', run: (page, pointer) => viaKeyboard(page, pointer, NOTE_PARAGRAPH, 'Delete'), expect: [absent('test HMR updates')] },
  { name: 'duplicate', run: (page, pointer) => viaKeyboard(page, pointer, BUTTON, 'ControlOrMeta+d'), expect: [times('count is \\{count\\}', 2)] },
  {
    name: 'undo',
    run: async (page, pointer) => (await setOpacity(page, pointer, '50'), await page.keyboard.press('ControlOrMeta+z'), await settle()),
    expect: [absent('opacity: 0\\.5')]
  },
  {
    name: 'redo',
    run: async (page, pointer) => {
      await setOpacity(page, pointer, '60');
      await page.keyboard.press('ControlOrMeta+z');
      await settle();
      await page.keyboard.press('ControlOrMeta+Shift+z');
      await settle();
    },
    expect: [present('opacity: 0\\.6')]
  },
  {
    name: 'shared colour: change all',
    run: (page, pointer) => recolourLink(page, pointer, FIRST_LINK, /^All \.App-link/, '#00ff00', Answer.Apply),
    expect: [present(SHARED_RULE), absent('61dafb')]
  },
  {
    name: 'shared colour: only here',
    run: (page, pointer) => recolourLink(page, pointer, SECOND_LINK, /^This element$/, '#0000ff', Answer.Apply),
    expect: [present(OWN_RULE), times(SHARED_RULE, 1)]
  },
  {
    name: 'same value',
    run: async (page, pointer) => (await onHeading(page, pointer, 'font-size', '44'), await noRefusal(page)),
    expect: [times('font-size: 44px', 1)]
  },
  {
    name: 'same value, left by blur',
    run: async (page, pointer) => {
      await pick(page, pointer, HEADING);
      await leaveByBlur(page, page.getByTestId('right-bar').getByLabel('font-size', { exact: true }).first(), '44');
      await noRefusal(page);
    },
    expect: [times('font-size: 44px', 1)]
  }
];
