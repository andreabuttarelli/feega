import { execFileSync } from 'node:child_process';
import { createServer, connect, type Server, type Socket } from 'node:net';
import { chromium, type Browser, type Page } from 'playwright';
import { Device, editHeading, editorReady, inEditor, livePage, seenAfter, shot, visit, watchOpening, withLocalhost, type Visit } from './browser';
import { startCron } from './cron';
import { Pointer, problemsOf, runEdits, type Edit } from './edit-kit';
import { EACH_ON_ITS_OWN, afresh, sheet } from './edit-table-phone';
import { exec, journeyBoxes } from './machines';
import { Port } from './paths';
import { apiOf, cookiesOf, createPerson, signIn, sql } from './person';
import { machineOf, resetProject, stopViaProduct } from './project';
import { sandboxOf, type Stage, type Step } from './stage';
import { machineSource } from './steps-edits';
import { archiveOf, editAndSave, fail, textOfLivePage } from './steps';

const REOPEN_LIMIT_MS = 180_000;
const POLL_MS = 500;
const SECOND_MS = 1000;
const SECOND_PAGE = '/about';
const PAGE_BACK_WAIT_MS = 30_000;
const LOOPBACK = '127.0.0.1';
const CUT_OFF_WITHIN_MS = 5000;
const LINE_BACK_WITHIN_MS = 60_000;
const SLEEP_WORDS = /your project went to sleep/i;
const IDLE_WAIT_MS = 15 * 60_000;
const QUIET_AFTER_SLEEP_MS = 180_000;
const SHEET_SAMPLE_MS = 100;
const SHEET_EDIT_NAMES = ['colour', 'font size', 'spacing'];
const SAVE_SAID_WAIT_MS = 60_000;
const BRANCH_IN_SAID = /feega\/[A-Za-z0-9._-]*[A-Za-z0-9]/;
const DELAY_ROUNDS = 3;
const DELAY_GAP_MS = 30_000;
const DELAY_WAIT_MS = 180_000;
const APP_DIR = '/vercel/app';

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const messageOf = (error: unknown): string => (error instanceof Error ? error.message.split('\n')[0] : String(error));

const hostOf = (page: Page): string => new URL(page.url()).hostname;

async function openedOn(stage: Stage, device: Device): Promise<Visit> {
  const person = await visit(device, stage.api.cookies);
  const opening = await watchOpening(person.page, stage.projectId);
  device === Device.Phone ? await person.page.locator('iframe').first().waitFor({ timeout: REOPEN_LIMIT_MS }) : await editorReady(person.page);
  await seenAfter(person.page, opening.startedMs, person.page.locator('iframe').first());
  await textOfLivePage(stage, person.page);

  return person;
}

async function goToPage(page: Page, device: Device, path: string): Promise<void> {
  if (device === Device.Phone) {
    await page.getByTestId('phone-tab-more').click();
    const field = page.getByLabel('page path');
    await field.fill(path);
    await field.press('Enter');
  } else {
    const field = page.getByTestId('address');
    await field.waitFor({ timeout: REOPEN_LIMIT_MS });
    await field.fill(path);
    await field.press('Enter');
  }

  const deadline = Date.now() + REOPEN_LIMIT_MS;
  while (Date.now() < deadline) {
    const frame = livePage(page);
    if (frame && new URL(frame.url()).pathname === path) {
      return;
    }
    await sleep(POLL_MS);
  }
  fail(`${device}: the live page never went to ${path}, it is at ${livePage(page)?.url() ?? 'no frame'}`);
}

async function hiddenFlag(page: Page, hidden: boolean): Promise<void> {
  await page.evaluate((now) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => now });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
}

async function lockedPastStopOn(stage: Stage, device: Device): Promise<string> {
  await resetProject(stage);
  const phone = await openedOn(stage, device);
  try {
    await goToPage(phone.page, device, SECOND_PAGE);
    const oldHost = hostOf(phone.page);
    const navigations: string[] = [];
    const traceStartMs = Date.now();
    phone.page.on('framenavigated', (frame) => {
      const kind = frame === phone.page.mainFrame() ? 'main' : 'frame';
      navigations.push(`${((Date.now() - traceStartMs) / SECOND_MS).toFixed(1)}s ${kind} ${frame.url()}`);
    });
    const away = await phone.context.newPage();
    await away.goto('about:blank');
    await away.bringToFront();
    const hiddenBy = await phone.page.evaluate(() => document.hidden);
    await hiddenFlag(phone.page, true);
    await phone.context.setOffline(true);
    await stopViaProduct(stage);
    await phone.context.setOffline(false);
    await hiddenFlag(phone.page, false);
    await phone.page.bringToFront();

    const startedMs = Date.now();
    while (Date.now() - startedMs < REOPEN_LIMIT_MS && !(inEditor(phone.page) && hostOf(phone.page) !== oldHost && livePage(phone.page))) {
      await sleep(POLL_MS);
    }
    const seconds = ((Date.now() - startedMs) / SECOND_MS).toFixed(0);
    inEditor(phone.page) && hostOf(phone.page) !== oldHost || fail(`${device}: after ${seconds} s the tab is at ${phone.page.url()}, the old session ${oldHost} was not replaced; page: ${(await phone.page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 200)}`);
    new URL(phone.page.url()).hash === '' || fail(`${device}: the address still has a hash: ${phone.page.url()}`);
    await textOfLivePage(stage, phone.page);
    const settleUntilMs = Date.now() + PAGE_BACK_WAIT_MS;
    while (Date.now() < settleUntilMs && !(livePage(phone.page) && new URL(livePage(phone.page)!.url()).pathname === SECOND_PAGE)) {
      await sleep(POLL_MS);
    }
    const frame = livePage(phone.page);
    const typed = device === Device.Desktop ? await phone.page.getByTestId('address').inputValue().catch(() => 'no address field') : 'phone';
    console.log(`journey 31 ${device} navigations from before the stop:\n${navigations.join('\n')}`);
    frame && new URL(frame.url()).pathname === SECOND_PAGE || fail(`${device}: ${PAGE_BACK_WAIT_MS / SECOND_MS} s after the reopen the editor shows ${frame?.url() ?? 'no frame'}, not ${SECOND_PAGE}; address field "${typed}"; tab ${phone.page.url()}; navigations: ${navigations.join(' | ')}`);

    return `${device}: same tab, new session in ${seconds} s, no hash, still on ${SECOND_PAGE} (document.hidden was ${hiddenBy} in the background tab)`;
  } finally {
    await phone.close();
  }
}

export const lockedPastStop: Step = async (stage) => {
  const notes: string[] = [];
  const failures: string[] = [];
  for (const device of [Device.Phone, Device.Desktop]) {
    await lockedPastStopOn(stage, device).then((note) => notes.push(note), (error) => failures.push(messageOf(error)));
  }
  failures.length === 0 || fail(failures.join(' || '));

  return { note: `${notes.join('; ')}. LIMIT: setOffline may not drop an open socket, so a silent line loss on WebKit is not covered here, only journey 35 cuts the line and only in Chromium`, shot: null };
};

type SheetWatch = { stop: () => Promise<{ frames: number; misses: number }> };

function watchSheet(page: Page): SheetWatch {
  let running = true;
  let armed = false;
  let frames = 0;
  let misses = 0;
  const loop = (async () => {
    while (running) {
      const visible = await sheet(page).isVisible().catch(() => false);
      armed = armed || visible;
      armed && (frames += 1, visible || (misses += 1));
      await sleep(SHEET_SAMPLE_MS);
    }
  })();

  return {
    stop: async () => {
      running = false;
      await loop;

      return { frames, misses };
    }
  };
}

const withSheetWatch = (edit: Edit): Edit => ({
  ...edit,
  run: async (page, pointer) => {
    await afresh(page);
    const watch = watchSheet(page);
    await edit.run(page, pointer).catch(async (error) => (await watch.stop(), Promise.reject(error)));
    const seen = await watch.stop();
    seen.misses === 0 || fail(`the sheet was missing in ${seen.misses} of ${seen.frames} frames while editing ${edit.name}`);
  }
});

export const phoneSheetStays: Step = async (stage) => {
  await resetProject(stage);
  const edits = EACH_ON_ITS_OWN.filter((edit) => SHEET_EDIT_NAMES.includes(edit.name)).map(withSheetWatch);
  const person = await visit(Device.Phone, stage.api.cookies);
  let outcomes;
  try {
    const opening = await watchOpening(person.page, stage.projectId);
    await person.page.locator('iframe').first().waitFor({ timeout: REOPEN_LIMIT_MS });
    await seenAfter(person.page, opening.startedMs, person.page.locator('iframe').first());
    await textOfLivePage(stage, person.page);
    await shot(person.page, 'j32-phone-ready');
    outcomes = await runEdits(person.page, Pointer.Touch, machineSource(stage), edits);
    await shot(person.page, 'j32-phone-sheet');
  } finally {
    await person.close();
  }
  const problems = problemsOf(outcomes);
  problems.length === 0 || fail(problems.join('; '));

  return { note: `phone, WebKit 390: tap, ${SHEET_EDIT_NAMES.join(', ')} edited with the sheet on screen in every sampled frame, and in the source`, shot: null };
};

const branchesOnGithub = (stage: Stage): string => {
  const repo = stage.github.repos.get(stage.repo) ?? fail('no fake repo');

  return execFileSync('git', ['--git-dir', repo.gitDir, 'for-each-ref', '--format=%(refname:short)', 'refs/heads/feega'], { encoding: 'utf8' }).trim();
};

async function openSavePlace(page: Page, device: Device): Promise<void> {
  if (device === Device.Phone) {
    await page.getByTestId('phone-tab-more').click();

    return;
  }
  await page.getByTestId('element-changes-tab').click({ timeout: SAVE_SAID_WAIT_MS });
}

async function saveAndPullOn(stage: Stage, device: Device): Promise<string> {
  await resetProject(stage);
  const person = await openedOn(stage, device);
  try {
    const box = (await machineOf(stage)) ?? fail('no machine');
    await exec(box.id, `echo '// saved on ${device}' >> ${APP_DIR}/src/App.jsx`);
    await person.page.waitForTimeout(3 * SECOND_MS);
    await openSavePlace(person.page, device).catch((error) => fail(`${device}: could not open the place of Save: ${messageOf(error)}`));
    await person.page.getByTestId('cloud-save-button').click({ timeout: SAVE_SAID_WAIT_MS }).catch((error) => fail(`${device}: no Save button to press: ${messageOf(error)}`));
    const said = person.page.getByTestId('cloud-save-said');
    await said.waitFor({ timeout: SAVE_SAID_WAIT_MS });
    const text = await said.innerText();
    const branch = text.match(BRANCH_IN_SAID)?.[0] ?? fail(`${device}: the save said "${text}", no feega/ branch named`);
    branchesOnGithub(stage).split('\n').includes(branch) || fail(`${device}: the save named ${branch}, GitHub has: ${branchesOnGithub(stage) || 'no feega branches'}`);

    await person.page.getByTestId('cloud-pull-button').click({ timeout: SAVE_SAID_WAIT_MS }).catch((error) => fail(`${device}: no Pull button to press: ${messageOf(error)}`));
    const link = said.locator('a');
    await link.first().waitFor({ timeout: SAVE_SAID_WAIT_MS }).catch(() => fail(`${device}: the pull button gave no link, it said "${text}"`));
    const href = (await link.first().getAttribute('href')) ?? '';
    href.startsWith('http') || fail(`${device}: the pull link is "${href}"`);

    return `${device}: saved to ${branch}, pull gave ${href}`;
  } finally {
    await person.close();
  }
}

async function viewerSeesNoButtons(stage: Stage, device: Device): Promise<string> {
  const viewer = await createPerson();
  const grant = await signIn(viewer);
  const viewerApi = apiOf(grant, stage.settings.supabaseOrigin);
  await viewerApi.bearer('/api/v1/me/profile', { method: 'PUT', body: JSON.stringify({ name: 'Journey Viewer' }) });
  await viewerApi.bearer('/api/v1/me/onboarding', { method: 'POST' });
  sql(`insert into orgs_members (org_id, user_id, role) values ('${stage.orgId}', '${viewer.userId}', 'viewer') on conflict (org_id, user_id) do update set role = 'viewer'`);
  const person = await visit(device, cookiesOf(grant, stage.settings.supabaseOrigin));
  try {
    const opening = await watchOpening(person.page, stage.projectId);
    device === Device.Phone ? await person.page.locator('iframe').first().waitFor({ timeout: REOPEN_LIMIT_MS }) : await editorReady(person.page);
    await seenAfter(person.page, opening.startedMs, person.page.locator('iframe').first());
    await openSavePlace(person.page, device).catch(() => undefined);
    await person.page.waitForTimeout(2 * SECOND_MS);
    const buttons = (await person.page.getByTestId('cloud-save-button').count()) + (await person.page.getByTestId('cloud-pull-button').count());
    buttons === 0 || fail(`${device}: a viewer sees ${buttons} Save or Pull buttons`);

    return `${device}: a viewer sees neither Save nor Pull`;
  } finally {
    await person.close();
  }
}

export const saveInCloud: Step = async (stage) => {
  const notes: string[] = [];
  const failures: string[] = [];
  const cases = [(device: Device) => saveAndPullOn(stage, device), (device: Device) => viewerSeesNoButtons(stage, device)];
  for (const device of [Device.Desktop, Device.Phone]) {
    for (const attempt of cases) {
      await attempt(device).then((note) => notes.push(note), (error) => failures.push(messageOf(error)));
    }
  }
  failures.length === 0 || fail(failures.join(' || '));

  return { note: notes.join('; '), shot: null };
};

export const saveDelay: Step = async (stage) => {
  await resetProject(stage);
  await editAndSave(stage);
  const box = (await machineOf(stage)) ?? fail('no machine');
  const seconds: string[] = [];
  for (let round = 0; round < DELAY_ROUNDS; round++) {
    const before = archiveOf(stage.projectId);
    const startedMs = Date.now();
    await exec(box.id, `echo '// journey line ${round}' >> ${APP_DIR}/src/App.jsx`);
    while (archiveOf(stage.projectId) === before && Date.now() - startedMs < DELAY_WAIT_MS) {
      await sleep(SECOND_MS);
    }
    archiveOf(stage.projectId) !== before || fail(`round ${round}: no new private copy ${DELAY_WAIT_MS / SECOND_MS} s after a line was appended to src/App.jsx`);
    seconds.push(((Date.now() - startedMs) / SECOND_MS).toFixed(1));
    await sleep(DELAY_GAP_MS);
  }

  return { note: `seconds from a line appended to src/App.jsx to a new private copy: ${seconds.join(', ')}`, shot: null };
};

type Wire = { server: Server; cut: () => void; mend: () => void; close: () => void };

async function wireToRelay(): Promise<{ wire: Wire; port: number }> {
  const open = new Set<Socket>();
  let up = true;
  const server = createServer((from) => {
    if (!up) {
      from.destroy();

      return;
    }
    const to = connect(Port.Relay, LOOPBACK);
    [from, to].forEach((socket) => (open.add(socket), socket.on('error', () => socket.destroy()), socket.on('close', () => (open.delete(socket), from.destroy(), to.destroy()))));
    from.pipe(to).pipe(from);
  });
  await new Promise<void>((resolve) => server.listen(0, LOOPBACK, () => resolve()));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;

  return { wire: { server, cut: () => ((up = false), open.forEach((socket) => socket.destroy())), mend: () => (up = true), close: () => (open.forEach((socket) => socket.destroy()), server.close()) }, port };
}

const COUNT_TIMEOUT_MS = 60_000;

async function sourceCount(stage: Stage, text: string): Promise<number> {
  return machineSource(stage).count(text);
}

async function untilVisible(page: Page, testid: string, withinMs: number): Promise<number> {
  const startedMs = Date.now();
  while (Date.now() - startedMs < withinMs) {
    if (await page.getByTestId(testid).isVisible().catch(() => false)) {
      return Date.now() - startedMs;
    }
    await sleep(100);
  }

  return -1;
}

export const cutOffWhileEditing: Step = async (stage) => {
  await resetProject(stage);
  const { wire, port } = await wireToRelay();
  const browser: Browser = await chromium.launch({ args: [`--host-resolver-rules=MAP *.localhost ${LOOPBACK}:${port}`] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addCookies(withLocalhost(stage.api.cookies));
  const page = await context.newPage();
  try {
    await watchOpening(page, stage.projectId);
    await editorReady(page);
    await textOfLivePage(stage, page);

    wire.cut();
    const cutMs = await untilVisible(page, 'cut-off', CUT_OFF_WITHIN_MS);
    cutMs >= 0 || fail(`the line was cut and no data-testid=cut-off showed within ${CUT_OFF_WITHIN_MS / SECOND_MS} s`);
    const modal = await page.getByTestId('cut-off').evaluate((dialog) => (dialog as HTMLDialogElement).open && (dialog as HTMLDialogElement).matches(':modal'));
    modal || fail('the cut-off card is not a modal dialog');

    wire.mend();
    const gone = Date.now();
    while ((await page.getByTestId('cut-off').isVisible().catch(() => false)) && Date.now() - gone < LINE_BACK_WITHIN_MS) {
      await sleep(POLL_MS);
    }
    (await page.getByTestId('cut-off').isVisible().catch(() => false)) && fail(`the line came back and the cut-off card stayed after ${LINE_BACK_WITHIN_MS / SECOND_MS} s`);
    const BACK_TEXT = 'Edit after the line came back';
    await editHeading(page, BACK_TEXT);
    await page.waitForTimeout(3 * SECOND_MS);
    const landed = await sourceCount(stage, BACK_TEXT);
    landed === 1 || fail(`the edit after the line came back is in the source ${landed} times, not once`);

    const SENT_TEXT = 'Edit sent right before the stop';
    const typing = editHeading(page, SENT_TEXT).catch(() => undefined);
    await stopViaProduct(stage);
    await typing;
    const startedMs = Date.now();
    while (Date.now() - startedMs < COUNT_TIMEOUT_MS * 3 && !(await page.getByTestId('lost-edits').isVisible().catch(() => false))) {
      await sleep(POLL_MS);
    }
    const card = page.getByTestId('lost-edits');
    (await card.isVisible().catch(() => false)) || fail(`the edit sent right before the stop was not named: no data-testid=lost-edits after ${(Date.now() - startedMs) / SECOND_MS} s; page: ${(await page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 200)}`);
    const named = await card.innerText();
    named.includes(SENT_TEXT) || fail(`the lost-edits card does not name the edit: "${named.replace(/\s+/g, ' ').slice(0, 200)}"`);
    const row = sandboxOf(stage.projectId);
    const sent = row?.state === 'running' ? await sourceCount(stage, SENT_TEXT) : 0;
    sent <= 1 || fail(`the edit sent before the stop is in the source ${sent} times`);

    return { note: `cut-off card in ${cutMs} ms and modal, line back and the card gone, one edit landed once, the edit before the stop named in lost-edits (${sent} times in the source)`, shot: null };
  } finally {
    await context.close();
    await browser.close();
    wire.close();
  }
};

export const untouchedTabSleeps: Step = async (stage) => {
  await resetProject(stage);
  const person = await openedOn(stage, Device.Desktop);
  const cron = startCron();
  try {
    const startedMs = Date.now();
    while (Date.now() - startedMs < IDLE_WAIT_MS && sandboxOf(stage.projectId)?.state !== 'stopped') {
      await sleep(POLL_MS * 10);
    }
    sandboxOf(stage.projectId)?.state === 'stopped' || fail(`the machine did not stop after ${IDLE_WAIT_MS / 60_000} min idle`);
    const seen = person.page.getByText(SLEEP_WORDS);
    await seen.first().waitFor({ timeout: REOPEN_LIMIT_MS }).catch(async () => fail(`the untouched tab never said "Your project went to sleep"; page: ${(await person.page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 200)}`));

    const quietFromMs = Date.now();
    while (Date.now() - quietFromMs < QUIET_AFTER_SLEEP_MS) {
      const state = sandboxOf(stage.projectId)?.state;
      state === 'stopped' || fail(`the untouched tab woke its machine: row ${state} ${((Date.now() - quietFromMs) / SECOND_MS).toFixed(0)} s after the sleep notice`);
      const running = (await journeyBoxes()).filter((box) => box.status === 'running');
      running.length === 0 || fail(`a machine is running ${((Date.now() - quietFromMs) / SECOND_MS).toFixed(0)} s after the sleep notice: ${running.map((box) => box.name).join(', ')}`);
      await sleep(5 * SECOND_MS);
    }

    return { note: `idle stop after ${((quietFromMs - startedMs) / 60_000).toFixed(1)} min, the tab said "Your project went to sleep", no machine for ${QUIET_AFTER_SLEEP_MS / SECOND_MS} s`, shot: null };
  } finally {
    await cron.stop();
    await person.close();
  }
};
