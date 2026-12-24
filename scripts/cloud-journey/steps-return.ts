import { Device, editorReady, visit, watchOpening, type Visit } from './browser';
import { resetProject, stopViaProduct } from './project';
import { sandboxOf, type Stage, type Step } from './stage';
import { fail } from './steps';

enum Tab {
  Fresh = 'fresh browser context',
  Same = 'same tab'
}

type Case = { device: Device; tab: Tab };

const CASES: Case[] = [
  { device: Device.Desktop, tab: Tab.Fresh },
  { device: Device.Desktop, tab: Tab.Same },
  { device: Device.Phone, tab: Tab.Fresh },
  { device: Device.Phone, tab: Tab.Same }
];

const PAGE_WORDS_CHARS = 160;
const PHONE_EDITOR_MS = 120_000;
const SECOND_MS = 1000;

const wordsOf = async (person: Visit): Promise<string> => (await person.page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, PAGE_WORDS_CHARS);

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

async function firstOpen(stage: Stage, device: Device): Promise<Visit> {
  const person = await visit(device, stage.api.cookies);
  await watchOpening(person.page, stage.projectId);
  device === Device.Phone ? await person.page.locator('iframe').first().waitFor({ timeout: PHONE_EDITOR_MS }) : await editorReady(person.page);

  return person;
}

async function comeBack(stage: Stage, { device, tab }: Case): Promise<string> {
  const before = await firstOpen(stage, device);
  await stopViaProduct(stage);
  const rowBefore = sandboxOf(stage.projectId)?.state ?? 'missing';
  const person = tab === Tab.Same ? before : await visit(device, stage.api.cookies);
  tab === Tab.Same || (await before.close());
  try {
    const startedMs = Date.now();
    await watchOpening(person.page, stage.projectId).catch(async (error) => {
      fail(`${device} ${tab}: row ${rowBefore} before the load, ${sandboxOf(stage.projectId)?.state ?? 'missing'} after; ${messageOf(error)}; page: ${await wordsOf(person)}`);
    });

    return `${device} ${tab}: ${rowBefore}, editor in ${((Date.now() - startedMs) / SECOND_MS).toFixed(0)} s`;
  } finally {
    await person.close();
  }
}

export const comeBackStopped: Step = async (stage) => {
  await resetProject(stage);
  const notes: string[] = [];
  const failures: string[] = [];
  for (const one of CASES) {
    try {
      notes.push(await comeBack(stage, one));
    } catch (error) {
      failures.push(messageOf(error));
    }
    await stopViaProduct(stage).catch(() => undefined);
  }
  failures.length === 0 || fail(failures.join(' || '));

  return { note: notes.join('; '), shot: null };
};
