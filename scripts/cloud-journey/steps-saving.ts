import { runTemplateLetter } from './run-template';
import { execFileSync } from 'node:child_process';
import { Device, editHeading, editorReady, livePage, visit, watchOpening, type Visit } from './browser';
import { exec, journeyBoxes, removeAllJourneyBoxes } from './machines';
import { templateOf } from './app';
import { callProduct, machineOf, resetProject, stopViaProduct } from './project';
import { reapOnce, sandboxOf, type Stage, type Step } from './stage';
import { archiveOf, ColourEdit, copyStored, editAndSaveWith, BOARD_NOTE, boardFiles, COLOUR_RGB, EDITED_TEXT, editAndSave, fail, sourceHas, textOfLivePage } from './steps';

const OPEN_PATH = '/api/cloud/sandbox/open';
const FETCH_WINDOW_MS = 90_000;
const CATCH_POLL_MS = 100;
const FIRST_EDIT_TEXT = 'First edit';
const LAST_EDIT_TEXT = 'Last edit';
const WATCH_SPAN_MS = 20_000;
const WATCH_POLL_MS = 1000;
const SOURCE_SETTLE_MS = 3000;
const SAVED_LINE = '[data-testid=saved-line]';
const FEEGA_REFS = ['refs/heads/feega', 'refs/feega'];

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

enum Moment {
  Fetching = 'installing',
  Starting = 'starting'
}

async function stopWhileOpening(stage: Stage, moment: Moment): Promise<void> {
  void callProduct(stage, OPEN_PATH, { project: stage.projectId }).catch(() => undefined);
  const deadline = Date.now() + FETCH_WINDOW_MS;
  while (sandboxOf(stage.projectId)?.state !== moment) {
    const state = sandboxOf(stage.projectId)?.state;
    state === 'running' && fail(`the row went past "${moment}" before the stop was sent, nothing tested`);
    Date.now() < deadline || fail(`the row never said ${moment} in ${FETCH_WINDOW_MS / 1000} s (row ${state ?? 'missing'}), nothing tested`);
    await sleep(CATCH_POLL_MS);
  }

  const said = await stopViaProduct(stage);
  sandboxOf(stage.projectId)?.state === 'stopped' || fail(`the stop sent while the row said ${moment} ended with the row ${sandboxOf(stage.projectId)?.state}: ${said}`);
}

const stopWhileFetching = (stage: Stage): Promise<void> => stopWhileOpening(stage, Moment.Fetching);

async function openedAgain(stage: Stage): Promise<{ person: Visit; heading: string }> {
  const person = await visit(Device.Desktop, stage.api.cookies);
  await watchOpening(person.page, stage.projectId);
  await editorReady(person.page);

  return { person, heading: await textOfLivePage(stage, person.page) };
}

const feegaRefsOf = (stage: Stage): string => {
  const repo = stage.github.repos.get(stage.repo) ?? fail('no fake repo');

  return execFileSync('git', ['--git-dir', repo.gitDir, 'for-each-ref', ...FEEGA_REFS], { encoding: 'utf8' }).trim();
};

export const stopWhileFetchingKeepsCopy: Step = async (stage) => {
  await resetProject(stage);
  await editAndSave(stage);
  await stopViaProduct(stage);
  const copyBefore = archiveOf(stage.projectId) || fail('no private copy after the stop');
  await removeAllJourneyBoxes();
  await stopWhileFetching(stage);
  const running = (await journeyBoxes()).filter((box) => box.status === 'running');
  running.length === 0 || fail(`after the stop while fetching ${running.length} journey machines are running: ${running.map((box) => box.name).join(', ')}`);
  const copyAfter = archiveOf(stage.projectId);
  copyStored(stage.projectId) || fail(`archive_path ${copyAfter} is not an object in storage`);
  copyAfter === copyBefore || fail(`the saved copy was ${copyBefore} before the stop while fetching and "${copyAfter}" after`);

  const { person, heading } = await openedAgain(stage);
  try {
    heading === EDITED_TEXT || fail(`after the stop while fetching the page shows "${heading}", the text is gone`);
    const colour = await livePage(person.page).locator('h1').first().evaluate((element) => getComputedStyle(element).color);
    colour === COLOUR_RGB || fail(`after the stop while fetching the heading is ${colour}, the colour is gone`);
    (await boardFiles(stage)).includes(BOARD_NOTE) || fail('after the stop while fetching the board note is gone');

    return { note: `stopped while fetching, same copy ${copyAfter.split('/').pop()}, text, colour and board back`, shot: null };
  } finally {
    await person.close();
  }
};

export const publicStopLeavesNoRefs: Step = async (stage) => {
  stage.github.repos.get(stage.repo)?.visibility === 'public' || fail('journey 25 needs the public repo');
  await resetProject(stage);
  await editAndSave(stage);
  const person = await visit(Device.Desktop, stage.api.cookies);
  try {
    await watchOpening(person.page, stage.projectId);
    await editorReady(person.page);
    await textOfLivePage(stage, person.page);
    await editHeading(person.page, LAST_EDIT_TEXT);
    await person.page.waitForTimeout(SOURCE_SETTLE_MS);
    (await sourceHas(stage, LAST_EDIT_TEXT)) || fail('the last edit is not in the source on the machine before the stop');
  } finally {
    await person.close();
  }

  await stopViaProduct(stage);
  const refs = feegaRefsOf(stage);
  refs === '' || fail(`after a normal stop the fake GitHub holds ${refs.split('\n').length} Feega refs: ${refs.slice(0, 200)}`);
  archiveOf(stage.projectId) || fail('no private copy after the stop');
  copyStored(stage.projectId) || fail(`archive_path ${archiveOf(stage.projectId)} is not an object in storage after the stop`);

  await removeAllJourneyBoxes();
  const again = await openedAgain(stage);
  try {
    again.heading === LAST_EDIT_TEXT || fail(`the private copy did not hold the last edit: after a restore the page shows "${again.heading}"`);

    return { note: 'no refs/heads/feega/* and no refs/feega/* on GitHub, the private copy restored the last edit', shot: null };
  } finally {
    await again.person.close();
  }
};

export const firstEditIsSaved: Step = async (stage) => {
  await resetProject(stage);
  const person = await visit(Device.Desktop, stage.api.cookies);
  try {
    await watchOpening(person.page, stage.projectId);
    await editorReady(person.page);
    await textOfLivePage(stage, person.page);
    await editHeading(person.page, FIRST_EDIT_TEXT);

    const endMs = Date.now() + WATCH_SPAN_MS;
    while (Date.now() < endMs) {
      const said = (await person.page.locator(SAVED_LINE).count()) > 0;
      said && archiveOf(stage.projectId) === '' && fail(`the page said "${await person.page.locator(SAVED_LINE).first().innerText()}" while no private copy existed yet`);
      await sleep(WATCH_POLL_MS);
    }
  } finally {
    await person.close();
  }

  await removeAllJourneyBoxes();
  await reapOnce();
  const again = await openedAgain(stage);
  try {
    again.heading === FIRST_EDIT_TEXT || fail(`after the machine was deleted the page shows "${again.heading}", the first edit is gone`);

    return { note: 'first edit made at once, never "Saved" before a private copy existed, back after the machine was deleted', shot: null };
  } finally {
    await again.person.close();
  }
};

export const stoppedFetchingNoSave: Step = async (stage) => {
  await resetProject(stage);
  await stopWhileFetching(stage);
  archiveOf(stage.projectId) === '' || fail('a private copy exists although nothing was ever saved, the test needs none');

  const { person, heading } = await openedAgain(stage);
  try {
    heading || fail('the site shows no heading after a stop while fetching with nothing saved');

    return { note: `stopped while fetching, nothing saved, opened again: the site shows "${heading}"`, shot: null };
  } finally {
    await person.close();
  }
};

const OLD_TEMPLATE = 'g';
const BEFORE_FIX_FILES = '/vercel/.feega-files /vercel/.feega-machine-made';
const SECOND_EDIT_TEXT = 'Second edit';
const THIRD_EDIT_TEXT = 'Third edit';

async function removeMarkers(stage: Stage): Promise<void> {
  const box = (await machineOf(stage)) ?? fail('no machine to remove the marker files from');
  await exec(box.id, `rm -rf ${BEFORE_FIX_FILES}`);
}

async function editedOnMachine(stage: Stage, text: string): Promise<void> {
  const { person, heading } = await openedAgain(stage);
  try {
    heading.length > 0 || fail('no heading before the edit');
    await editHeading(person.page, text);
    await person.page.waitForTimeout(SOURCE_SETTLE_MS);
    (await sourceHas(stage, text)) || fail(`"${text}" is not in the source on the machine`);
  } finally {
    await person.close();
  }
}

async function headingNow(stage: Stage): Promise<string> {
  const { person, heading } = await openedAgain(stage);
  await person.close();

  return heading;
}

export const diskBeforeTheFix: Step = async (stage) => {
  const current = runTemplateLetter();
  await stopViaProduct(stage).catch(() => undefined);
  await resetProject(stage);
  await stage.restart({ template: OLD_TEMPLATE });
  try {
    await editAndSaveWith(stage, ColourEdit.Left);
    const firstCopy = archiveOf(stage.projectId) || fail('no private copy after the first save');
    await removeMarkers(stage);
    await editedOnMachine(stage, SECOND_EDIT_TEXT);
    await stopViaProduct(stage);
    const secondCopy = archiveOf(stage.projectId);
    secondCopy !== firstCopy || fail(`the saved copy did not change at the stop: still ${firstCopy}`);
    const afterStop = await headingNow(stage);
    afterStop === SECOND_EDIT_TEXT || fail(`after the stop the page shows "${afterStop}", the second edit is gone`);

    await removeMarkers(stage);
    await editedOnMachine(stage, THIRD_EDIT_TEXT);
    await stopViaProduct(stage);
    await stopWhileOpening(stage, Moment.Starting);
    const last = await headingNow(stage);
    last === THIRD_EDIT_TEXT || fail(`after a stop while starting the page shows "${last}", the third edit is gone`);

    return { note: `template ${OLD_TEMPLATE}: copy changed at the stop (${firstCopy.split('/').pop()} to ${secondCopy.split('/').pop()}), second and third edit there, also after a stop while starting`, shot: null };
  } finally {
    await stage.restart({ template: current });
  }
};

const APP_DIR = '/vercel/app';
const MIN_FILES = 10;
const KEPT_FILES = 2;
const STATUS_PATH = '/api/cloud/sandbox/status';
const SAVE_PATH = '/api/cloud/sandbox/save';
const FILES_MISSING = 'files-missing';
const STATUS_WAIT_MS = 16 * 60_000;
const STATUS_POLL_MS = 5000;
const AFTER_FILE = 'journey-after.txt';

type SavedStatus = { saved?: { error?: string | null } | null };

async function savedErrorOf(stage: Stage): Promise<string | null> {
  const reply = await stage.api.withCookies(`${STATUS_PATH}?project=${stage.projectId}`, { method: 'GET' });
  const body = (await reply.json().catch(() => ({}))) as SavedStatus;

  return body.saved?.error ?? null;
}

async function untilSavedError(stage: Stage, wanted: (error: string | null) => boolean): Promise<string | null> {
  const deadline = Date.now() + STATUS_WAIT_MS;
  let error = await savedErrorOf(stage);
  while (!wanted(error) && Date.now() < deadline) {
    await sleep(STATUS_POLL_MS);
    await reapOnce();
    error = await savedErrorOf(stage);
  }

  return error;
}

export const removedOnPurpose: Step = async (stage) => {
  await resetProject(stage);
  await (await openedAgain(stage)).person.close();
  const box = (await machineOf(stage)) ?? fail('no machine');
  const count = Number((await exec(box.id, `cd ${APP_DIR} && git ls-files | wc -l`)).stdout.trim());
  count >= MIN_FILES || fail(`journey 29 needs a repo with ${MIN_FILES} files or more, this one has ${count}`);

  await exec(box.id, `cd ${APP_DIR} && git ls-files | tail -n +${KEPT_FILES + 1} | xargs rm -f`);
  const refused = await untilSavedError(stage, (error) => error?.startsWith(FILES_MISSING) ?? false);
  refused?.startsWith(FILES_MISSING) || fail(`after deleting all but ${KEPT_FILES} of ${count} files /status never said ${FILES_MISSING}, last error ${refused}`);

  const reply = await callProduct(stage, SAVE_PATH, { project: stage.projectId, meant: true });
  const answer = (await reply.text()).slice(0, 200);
  reply.ok || fail(`POST /save with meant:true answered ${reply.status} ${answer}`);

  await exec(box.id, `echo journey > ${APP_DIR}/${AFTER_FILE}`);
  const after = await untilSavedError(stage, (error) => error === null);
  after === null || fail(`one more edit after the meant save was not saved, /status says ${after}`);

  return { note: `${count} files, ${count - KEPT_FILES} deleted: ${FILES_MISSING} shown, /save meant:true answered ${answer.slice(0, 40)}, the next edit saved with error null`, shot: null };
};

const PRIVATE_FILES = ['.feega/chats/a.json', '.feega/attachments/b.png', '.env.local'];
const PICTURE_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const writePrivateFiles = (box: string): Promise<unknown> => exec(box, `cd ${APP_DIR} && mkdir -p .feega/chats .feega/attachments && echo '{"journey":"chat"}' > .feega/chats/a.json && echo ${PICTURE_BASE64} | base64 -d > .feega/attachments/b.png && echo 'JOURNEY_PRIVATE=kept' > .env.local`);

async function privateSums(boxId: string): Promise<string> {
  const done = await exec(boxId, `cd ${APP_DIR} && sha256sum ${PRIVATE_FILES.join(' ')} 2>&1`);

  return done.stdout.trim();
}

export const rebuildKeepsPrivate: Step = async (stage) => {
  const current = runTemplateLetter();
  await stopViaProduct(stage).catch(() => undefined);
  await resetProject(stage);
  await stage.restart({ template: OLD_TEMPLATE });
  try {
    await (await openedAgain(stage)).person.close();
    const old = (await machineOf(stage)) ?? fail('no machine on the old template');
    await writePrivateFiles(old.id);
    const before = await privateSums(old.id);
    before.split('\n').length === PRIVATE_FILES.length && !before.includes('No such file') || fail(`the three private files were not written on the old machine: ${before}`);
    await stopViaProduct(stage);
    (await journeyBoxes()).some((box) => box.id === old.id) || fail('the old machine is gone before the new one was opened');

    await stage.restart({ template: current });
    await (await openedAgain(stage)).person.close();
    const fresh = (await machineOf(stage)) ?? fail('no machine after the switch');
    fresh.id !== old.id && fresh.template === templateOf(current) || fail(`after the switch the machine is ${fresh.id} on ${fresh.template}`);
    const after = await privateSums(fresh.id);
    after === before || fail(`the private files differ on the new machine. before: ${before.replace(/\n/g, ' | ')} after: ${after.replace(/\n/g, ' | ')}`);
    (await journeyBoxes()).some((box) => box.id === old.id) && fail('the old machine is still there after the new one opened');

    return { note: `chats, attachments and .env.local carried to ${fresh.id} with the same bytes, the old machine removed after`, shot: null };
  } finally {
    await stage.restart({ template: current });
  }
};
