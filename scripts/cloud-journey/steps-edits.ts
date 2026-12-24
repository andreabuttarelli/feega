import type { Page } from 'playwright';
import { Device, editorReady, livePage, seenAfter, shot, visit, watchOpening } from './browser';
import { boxNamed, exec } from './machines';
import { stopViaProduct } from './project';
import { sandboxOf, type Stage, type Step } from './stage';
import { fail } from './steps';

const SETTLE_MS = 2500;
const SOURCE_DIRS = 'src index.html';
const HEADING = 'h1';
const PARAGRAPH = 'p';
const LINK = 'a';
const PICTURE = 'img';

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

type Target = typeof HEADING | typeof PARAGRAPH | typeof LINK | typeof PICTURE;

export type Edit = {
  name: string;
  target: Target | null;
  apply: (page: Page) => Promise<void>;
  found: string;
  absent?: boolean;
};

const bar = (page: Page) => page.getByTestId('right-bar');

const typeInto = async (page: Page, label: string, value: string): Promise<void> => {
  const field = bar(page).getByLabel(label, { exact: true }).first();
  await field.scrollIntoViewIfNeeded();
  await field.click();
  await page.keyboard.press('Meta+a');
  await page.keyboard.type(value);
  await page.keyboard.press('Enter');
};

const pressButton = async (page: Page, label: string): Promise<void> => {
  const button = bar(page).getByLabel(label, { exact: true }).first();
  await button.scrollIntoViewIfNeeded();
  await button.click();
};

const answerHeld = async (page: Page): Promise<void> => {
  const apply = page.getByRole('button', { name: /^apply$/i });
  (await apply.count()) > 0 && (await apply.first().click().catch(() => undefined));
};

export const DESKTOP_EDITS: Edit[] = [
  { name: 'colour', target: HEADING, apply: (page) => typeInto(page, 'Fill hex', '#ff3300'), found: 'ff3300|255, ?51, ?0' },
  { name: 'font size', target: HEADING, apply: (page) => typeInto(page, 'font-size', '44'), found: '44px|fontSize: ?44' },
  { name: 'align', target: HEADING, apply: (page) => pressButton(page, 'Right'), found: 'text-align: ?right|textAlign: ?.right' },
  { name: 'spacing', target: HEADING, apply: (page) => typeInto(page, 'padding-all', '20'), found: 'padding: ?20' },
  { name: 'corners', target: HEADING, apply: (page) => typeInto(page, 'radius', '14'), found: 'border-radius: ?14|borderRadius: ?14' },
  { name: 'delete', target: PARAGRAPH, apply: async (page) => void (await page.keyboard.press('Delete')), found: 'test HMR updates', absent: true }
];

async function sourceHas(stage: Stage, pattern: string): Promise<boolean> {
  const row = sandboxOf(stage.projectId) ?? fail('no sandbox row');
  const box = (await boxNamed(row.providerName)) ?? fail('no machine');
  const found = await exec(box.id, `cd /vercel/app && grep -rlE '${pattern}' ${SOURCE_DIRS} | head -1`);

  return found.stdout.trim() !== '';
}

async function pick(page: Page, target: Target): Promise<void> {
  const element = livePage(page).locator(target).first();
  const box = await element.boundingBox({ timeout: 30_000 });
  if (!box) {
    throw new Error(`the ${target} of the live page has no box`);
  }
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await sleep(1500);
}

type Outcome = { name: string; landed: boolean; why: string };

async function tryEdit(stage: Stage, page: Page, edit: Edit): Promise<Outcome> {
  try {
    edit.target && (await pick(page, edit.target));
    await edit.apply(page);
    await sleep(SETTLE_MS);
    await answerHeld(page);
    await sleep(SETTLE_MS);
    const waiting = /waiting for the host/i.test(await page.locator('body').innerText());
    const there = (await sourceHas(stage, edit.found)) !== Boolean(edit.absent);

    return { name: edit.name, landed: there && !waiting, why: waiting ? 'held for the host' : there ? '' : 'on screen, not in the source' };
  } catch (error) {
    return { name: edit.name, landed: false, why: error instanceof Error ? error.message.split('\n')[0].slice(0, 90) : String(error) };
  }
}

export const editMatrix: Step = async (stage) => {
  const person = await visit(Device.Desktop, stage.api.cookies);
  const outcomes: Outcome[] = [];
  try {
    const opening = await watchOpening(person.page, stage.projectId);
    await seenAfter(person.page, opening.startedMs);
    await editorReady(person.page);
    for (const edit of DESKTOP_EDITS) {
      outcomes.push(await tryEdit(stage, person.page, edit));
    }
    await shot(person.page, 'j02-matrix');
  } finally {
    await person.close();
  }

  await stopViaProduct(stage);
  const again = await visit(Device.Desktop, stage.api.cookies);
  const kept: string[] = [];
  try {
    const opening = await watchOpening(again.page, stage.projectId);
    await seenAfter(again.page, opening.startedMs);
    for (const edit of DESKTOP_EDITS) {
      const was = outcomes.find((outcome) => outcome.name === edit.name);
      was?.landed && !((await sourceHas(stage, edit.found)) !== Boolean(edit.absent)) && kept.push(edit.name);
    }
  } finally {
    await again.close();
  }

  const bad = outcomes.filter((outcome) => !outcome.landed).map((outcome) => `${outcome.name} (${outcome.why})`);
  const lost = kept.length > 0 ? `; lost after stop and reopen: ${kept.join(', ')}` : '';
  bad.length === 0 && kept.length === 0 || fail(`not in the source: ${bad.join(', ') || 'none'}${lost}`);

  return { note: `${outcomes.length} desktop edits in the source and still there after a stop and reopen`, shot: null };
};
