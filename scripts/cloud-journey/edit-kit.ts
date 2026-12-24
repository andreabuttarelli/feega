import type { Locator, Page } from 'playwright';
import { frameOf, livePage } from './browser';
import { pageReport } from './page-trace';

export enum Pointer {
  Mouse = 'mouse',
  Touch = 'touch'
}

export enum Answer {
  Apply = 'apply',
  ElementOnly = 'element-only'
}

const ANSWER_BUTTON: Record<Answer, string> = {
  [Answer.Apply]: '[data-action=preview-apply], [data-testid=phone-asking-all]',
  [Answer.ElementOnly]: '[data-action=preview-element], [data-testid=phone-asking-here]'
};

export type Source = { count: (pattern: string) => Promise<number>; changes?: () => string };

export type Expect = { pattern: string; min: number; max: number };

const MANY = Number.MAX_SAFE_INTEGER;

export const present = (pattern: string): Expect => ({ pattern, min: 1, max: MANY });

export const absent = (pattern: string): Expect => ({ pattern, min: 0, max: 0 });

export const times = (pattern: string, n: number): Expect => ({ pattern, min: n, max: n });

export type Edit = { name: string; run: (page: Page, pointer: Pointer) => Promise<void>; expect: Expect[] };

export type Outcome = { name: string; landed: boolean; why: string };

const SETTLE_MS = 2500;
const PICK_SETTLE_MS = 1500;
const PICK_TIMEOUT_MS = 30_000;
const BLANK_PROBE_MS = 3000;
const HELD_TEXT = /waiting for the host/i;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const bar = (page: Page) => page.getByTestId('right-bar');

async function pointAt(page: Page, pointer: Pointer, x: number, y: number): Promise<void> {
  pointer === Pointer.Touch ? await page.touchscreen.tap(x, y) : await page.mouse.click(x, y);
}

const LIVE_READY_MS = 60_000;
const LIVE_POLL_MS = 500;

export async function liveReady(page: Page): Promise<number> {
  const startedMs = Date.now();
  while (Date.now() - startedMs < LIVE_READY_MS) {
    const frame = livePage(page);
    const text = frame ? await frame.locator('body').innerText({ timeout: BLANK_PROBE_MS }).catch(() => '') : '';
    if (text.trim() !== '') {
      return Date.now() - startedMs;
    }
    await sleep(LIVE_POLL_MS);
  }
  throw new Error(`the live page never showed after ${LIVE_READY_MS / 1000} s: ${await pageReport(page)}`);
}

export async function pick(page: Page, pointer: Pointer, selector: string): Promise<void> {
  await liveReady(page);
  const box = await (await frameOf(page)).locator(selector).first().boundingBox({ timeout: PICK_TIMEOUT_MS });
  if (!box) {
    throw new Error(`the ${selector} of the live page has no box`);
  }
  await pointAt(page, pointer, box.x + box.width / 2, box.y + box.height / 2);
  await sleep(PICK_SETTLE_MS);
  const open = await bar(page).first().isVisible().catch(() => false);
  open || (await page.getByTestId('bar-toggle').click());
  await sleep(PICK_SETTLE_MS);
}

export async function typeInto(page: Page, label: string, value: string): Promise<void> {
  const field = bar(page).getByLabel(label, { exact: true }).first();
  await field.scrollIntoViewIfNeeded();
  await field.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type(value);
  await page.keyboard.press('Enter');
  await sleep(SETTLE_MS);
}

export async function press(page: Page, label: string): Promise<void> {
  const button = bar(page).getByLabel(label, { exact: true }).first();
  await button.scrollIntoViewIfNeeded();
  await button.click();
  await sleep(SETTLE_MS);
}

export async function answer(page: Page, how: Answer): Promise<void> {
  const button = page.locator(ANSWER_BUTTON[how]).first();
  if ((await button.count()) === 0) {
    process.env.EDIT_TRACE && console.log(`TRACE no question for ${how}`);

    return;
  }
  process.env.EDIT_TRACE && console.log(`TRACE question for ${how}: ${(await button.locator('xpath=ancestor::*[@data-testid="phone-asking" or @data-testid="impact-preview"][1]').innerText().catch(() => '')).replace(/\s+/g, ' ')}`);
  await button.click();
  await sleep(SETTLE_MS);
}

export const pageIsBlank = async (page: Page): Promise<boolean> => {
  const frame = livePage(page);
  const text = frame ? await frame.locator('body').innerText({ timeout: BLANK_PROBE_MS }).catch(() => '') : '';

  return text.trim() === '';
};

export const stillWaiting = async (page: Page): Promise<boolean> => HELD_TEXT.test(await page.locator('body').innerText());

export const settle = (): Promise<void> => sleep(SETTLE_MS);

const countsOf = async (source: Source, expect: Expect[]): Promise<string> => (await Promise.all(expect.map(async (item) => `${item.pattern} x${await source.count(item.pattern)}`))).join(', ');

const holds = async (source: Source, expect: Expect[]): Promise<boolean> => {
  const results = await Promise.all(expect.map(async (item) => {
    const found = await source.count(item.pattern);

    return found >= item.min && found <= item.max;
  }));

  return results.every(Boolean);
};

export async function tryEdit(page: Page, pointer: Pointer, source: Source, edit: Edit): Promise<Outcome> {
  try {
    await edit.run(page, pointer);
    process.env.EDIT_TRACE && console.log(`TRACE after ${edit.name}: ${(await page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 700)}`);
    process.env.EDIT_TRACE && source.changes && console.log(`TRACE source after ${edit.name}:\n${source.changes()}`);
    const blank = await pageIsBlank(page);
    const waiting = await stillWaiting(page);
    const there = await holds(source, edit.expect);

    return { name: edit.name, landed: there && !waiting && !blank, why: blank ? 'the live page went blank' : waiting ? 'still waiting for the host' : there ? '' : `on screen, not in the source (${await countsOf(source, edit.expect)})` };
  } catch (error) {
    return { name: edit.name, landed: false, why: error instanceof Error ? error.message.split('\n')[0].slice(0, 90) : String(error) };
  }
}

export async function runEdits(page: Page, pointer: Pointer, source: Source, edits: Edit[]): Promise<Outcome[]> {
  const outcomes: Outcome[] = [];
  const only = (process.env.ONLY_EDITS ?? '').split(',').filter(Boolean);
  for (const edit of edits.filter((one) => only.length === 0 || only.includes(one.name))) {
    outcomes.push(await tryEdit(page, pointer, source, edit));
  }

  return outcomes;
}

export async function lostAfterReopen(source: Source, edits: Edit[], outcomes: Outcome[]): Promise<string[]> {
  const kept = edits.filter((edit) => outcomes.find((outcome) => outcome.name === edit.name)?.landed);
  const checks = await Promise.all(kept.map(async (edit) => ({ name: edit.name, there: await holds(source, edit.expect) })));

  return checks.filter((check) => !check.there).map((check) => check.name);
}

export const problemsOf = (outcomes: Outcome[]): string[] => outcomes.filter((outcome) => !outcome.landed).map((outcome) => `${outcome.name} (${outcome.why})`);

const REFUSAL = /could not be saved/i;

export async function noRefusal(page: Page): Promise<void> {
  const text = await page.locator('body').innerText();
  if (REFUSAL.test(text)) {
    throw new Error('the editor said the change could not be saved');
  }
}

export async function leaveByBlur(page: Page, field: Locator, value: string): Promise<void> {
  await field.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type(value);
  await page.keyboard.press('Tab');
  await sleep(SETTLE_MS);
}
