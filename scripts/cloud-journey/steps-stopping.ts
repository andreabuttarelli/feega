import { openCloud, realClock, Result } from '../../mobile/src/cloud/open';
import { webFetch } from '../../mobile/src/transport/relay';
import { Device, editorReady, inEditor, projectPageUrl, visit, watchOpening, type Visit } from './browser';
import { Port, urlOf } from './paths';
import { callProduct, resetProject } from './project';
import { sandboxOf, type Stage, type Step } from './stage';
import { fail } from './steps';

const STOP_PATH = '/api/cloud/sandbox/stop';
const STOPPING_WINDOW_MS = 30_000;
const CATCH_POLL_MS = 100;
const WORDS_POLL_MS = 300;
const EDITOR_WAIT_MS = 240_000;
const SECOND_MS = 1000;
const WORDS_CHARS = 160;
const CLOUD_API = '/api/cloud/sandbox/';
const CALLS_SHOWN = 14;
const SAVING_WORDS = /saving your last changes/i;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const wordsOf = async (person: Visit): Promise<string> => (await person.page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, WORDS_CHARS);

const changesOf = (calls: string[]): string => calls.filter((call, index) => !call.includes(' status ') || call.slice(call.indexOf(' ', 8)) !== (calls[index - 1] ?? '').slice((calls[index - 1] ?? '').indexOf(' ', 8))).slice(0, CALLS_SHOWN).join(' | ');

async function firstOpen(stage: Stage): Promise<void> {
  const person = await visit(Device.Desktop, stage.api.cookies);
  try {
    await watchOpening(person.page, stage.projectId);
    await editorReady(person.page);
  } finally {
    await person.close();
  }
}

async function stopAndCatchStopping(stage: Stage): Promise<boolean> {
  void callProduct(stage, STOP_PATH, { project: stage.projectId }).catch(() => undefined);
  const deadline = Date.now() + STOPPING_WINDOW_MS;
  while (Date.now() < deadline) {
    const state = sandboxOf(stage.projectId)?.state;
    if (state === 'stopping') {
      return true;
    }
    if (state === 'stopped') {
      return false;
    }
    await sleep(CATCH_POLL_MS);
  }

  return false;
}

async function webWhileStopping(stage: Stage): Promise<string> {
  const person = await visit(Device.Desktop, stage.api.cookies);
  try {
    const rowBefore = sandboxOf(stage.projectId)?.state;
    const startedMs = Date.now();
    const calls: string[] = [];
    person.page.on('response', async (response) => {
      const path = new URL(response.url()).pathname;
      path.startsWith(CLOUD_API) && calls.push(`${((Date.now() - startedMs) / SECOND_MS) | 0}s ${response.request().method()} ${path.replace(CLOUD_API, '')} ${response.status()} ${(await response.text().catch(() => '')).slice(0, 90)}`);
    });
    await person.page.goto(projectPageUrl(stage.projectId));
    let saw = false;
    while (!inEditor(person.page) && Date.now() - startedMs < EDITOR_WAIT_MS) {
      saw = saw || SAVING_WORDS.test(await wordsOf(person));
      await sleep(WORDS_POLL_MS);
    }
    const seconds = ((Date.now() - startedMs) / SECOND_MS).toFixed(0);
    inEditor(person.page) || fail(`web, row ${rowBefore} on arrival: no editor after ${EDITOR_WAIT_MS / SECOND_MS} s, row ${sandboxOf(stage.projectId)?.state}, page: ${await wordsOf(person)}; calls: ${changesOf(calls)}`);
    saw || fail(`web, row ${rowBefore} on arrival: reached the editor in ${seconds} s but never showed "Saving your last changes, then opening"`);

    return `web: row ${rowBefore} on arrival, "saving your last changes" shown, editor by itself in ${seconds} s`;
  } finally {
    await person.close();
  }
}

async function phoneWhileStopping(stage: Stage): Promise<string> {
  const api = { base: urlOf(Port.App), token: stage.api.token, send: webFetch };
  const said: string[] = [];
  const rowBefore = sandboxOf(stage.projectId)?.state;
  const startedMs = Date.now();
  const outcome = await openCloud({ api, projectId: stage.projectId, say: (line) => said[said.length - 1] !== line && said.push(line), stage: () => undefined, clock: realClock });
  outcome.result === Result.Ready || fail(`phone code, row ${rowBefore} on arrival: ${outcome.result} ${'line' in outcome ? outcome.line : ''}; said: ${said.join(' > ')}`);
  const saving = said.find((line) => SAVING_WORDS.test(line)) ?? fail(`phone code, row ${rowBefore} on arrival: opened but never said "Saving your last changes"; said: ${said.join(' > ')}`);

  return `phone code: row ${rowBefore} on arrival, said "${saving}", ready in ${((Date.now() - startedMs) / SECOND_MS).toFixed(0)} s`;
}

async function whileStopping(stage: Stage, device: Device): Promise<string> {
  await resetProject(stage);
  await firstOpen(stage);
  (await stopAndCatchStopping(stage)) || fail(`${device}: the row went from running to stopped without a stopping moment to arrive in, nothing tested`);

  return device === Device.Desktop ? webWhileStopping(stage) : phoneWhileStopping(stage);
}

export const comeBackStopping: Step = async (stage) => {
  const notes: string[] = [];
  const failures: string[] = [];
  for (const device of [Device.Desktop, Device.Phone]) {
    try {
      notes.push(await whileStopping(stage, device));
    } catch (error) {
      failures.push(messageOf(error));
    }
  }
  failures.length === 0 || fail(failures.join(' || '));

  return { note: notes.join('; '), shot: null };
};
