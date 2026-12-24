import { execFileSync } from 'node:child_process';
import { Device, addBoard, editHeading, recolourHeading, editorReady, inEditor, livePage, seenAfter, shot, visit, watchOpening, wordsOfSeen, type Opening } from './browser';
import { VM_USD_PER_HOUR } from './agent37-world';
import { boxNamed, exec, runSeconds } from './machines';
import { sql } from './person';
import { pageReport } from './page-trace';
import { reapOnProductionSchedule, sandboxOf, sessionsOf, type Done, type Stage, type Step } from './stage';

const MICROS = 1_000_000;
const COST_TOLERANCE = 0.1;
const MIN_BAR_STEPS = 3;
const STOP_TIMEOUT_MS = 20 * 60_000;
const SAVE_TIMEOUT_MS = 16 * 60_000;
export const EDITED_TEXT = 'Journey edit';
const ORIGINAL_TEXT = 'Vite + React';
const APP_FILE = '/vercel/app/src/App.jsx';
const SECOND_MS = 1000;
const SECONDS_PER_HOUR = 3600;

export const fail = (message: string): never => {
  throw new Error(message);
};

function barProblem({ bars }: Opening): string | null {
  const values = new Set(bars.map((bar) => bar.value));
  const labels = new Set(bars.map((bar) => bar.label).filter(Boolean));
  if (values.size < MIN_BAR_STEPS) {
    return `the bar moved through only ${values.size} values (${[...values].join(',')})`;
  }

  return labels.size < 2 ? `the opening said only ${[...labels].join(' / ')}` : null;
}

const HEADING_WAIT_MS = 120_000;
const HEADING_RETRY_MS = 3000;
const HEADING_PROBE_MS = 15_000;

export async function textOfLivePage(stage: Stage, page: Parameters<typeof livePage>[0]): Promise<string> {
  let last = 'the preview frame never appeared';
  const deadline = Date.now() + HEADING_WAIT_MS;
  while (Date.now() < deadline) {
    const frame = livePage(page);
    try {
      const text = frame ? await frame.locator('h1').first().innerText({ timeout: HEADING_PROBE_MS }) : '';
      if (text) {
        console.log(`live page heading after ${((Date.now() - deadline + HEADING_WAIT_MS) / SECOND_MS).toFixed(0)} s`);

        return text;
      }
    } catch (error) {
      last = error instanceof Error ? error.message.split('\n')[0] : String(error);
    }
    await page.waitForTimeout(HEADING_RETRY_MS);
  }

  const row = sandboxOf(stage.projectId);
  const box = row ? await boxNamed(row.providerName).catch(() => null) : null;
  const sessions = sessionsOf(stage.projectId).map((one) => `${one.stopped ? 'closed' : 'open'}`).join(',');

  const timing = sql(`select coalesce(share_session_id,''), coalesce(deadline_at::text,''), now()::text from cloud_sandboxes where project_id='${stage.projectId}'`);
  const picture = await shot(page, 'live-page-empty').catch(() => 'no screenshot');

  return fail(`no heading on the live page of ${stage.repo}: ${last}; row ${row?.state ?? 'none'} (sid, deadline, now: ${timing || 'none'}), machine ${box?.status ?? 'none'}, sessions ${sessions || 'none'}, screenshot ${picture}; ${await pageReport(page)}`);
}

export const firstOpen: Step = async (stage) => {
  const person = await visit(Device.Desktop, stage.api.cookies);
  try {
    const opening = await watchOpening(person.page, stage.projectId);
    const problem = barProblem(opening);
    problem && fail(problem);
    const seen = await seenAfter(person.page, opening.startedMs);
    await editorReady(person.page);
    const heading = await textOfLivePage(stage, person.page);
    heading === ORIGINAL_TEXT || fail(`the live page shows "${heading}", not "${ORIGINAL_TEXT}"`);
    const row = sandboxOf(stage.projectId) ?? fail('no sandbox row in the database');
    ['running', 'warning'].includes(row.state) || fail(`the row says ${row.state}`);
    const box = (await boxNamed(row.providerName)) ?? fail(`no machine ${row.providerName} on Agent37`);

    return { note: `${wordsOfSeen(seen)}, bar ${opening.bars.length} samples, machine ${box.status}`, shot: await shot(person.page, 'j01-first-open') };
  } finally {
    await person.close();
  }
};

export async function sourceHas(stage: Stage, text: string): Promise<boolean> {
  const row = sandboxOf(stage.projectId) ?? fail('no sandbox row');
  const box = (await boxNamed(row.providerName)) ?? fail('no machine');

  return (await exec(box.id, `grep -c ${JSON.stringify(text)} ${APP_FILE}`)).stdout.trim() !== '0';
}

const savedRowOf = (projectId: string): string => sql(`select coalesce(last_error,''), state from cloud_saved_work where project_id='${projectId}'`).slice(0, 300);

let colourLanded = false;

const COLOUR_HEX = 'ff3300';
export const COLOUR_RGB = 'rgb(255, 51, 0)';
const COLOUR_SOURCE = 'ff3300|255, ?51, ?0';
const BOARD_NAME = 'Journey board';
export const BOARD_NOTE = 'Journey note';
const BOARD_DIR = '/vercel/app/.feega/boards';

async function sourceMatches(stage: Stage, pattern: string): Promise<boolean> {
  const row = sandboxOf(stage.projectId) ?? fail('no sandbox row');
  const box = (await boxNamed(row.providerName)) ?? fail('no machine');

  return (await exec(box.id, `grep -rliE '${pattern}' /vercel/app --exclude-dir=node_modules --exclude-dir=.git | head -1`)).stdout.trim() !== '';
}

const SOURCE_WAIT_MS = 20_000;
const SOURCE_POLL_MS = 1000;

async function soonInSource(stage: Stage, pattern: string): Promise<boolean> {
  const deadline = Date.now() + SOURCE_WAIT_MS;
  while (Date.now() < deadline) {
    if (await sourceMatches(stage, pattern)) {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, SOURCE_POLL_MS));
  }

  return false;
}

export async function boardFiles(stage: Stage): Promise<string> {
  const row = sandboxOf(stage.projectId) ?? fail('no sandbox row');
  const box = (await boxNamed(row.providerName)) ?? fail('no machine');

  return (await exec(box.id, `cd ${BOARD_DIR} && ls -R . && cat */*.txt`)).stdout;
}

export const copyStored = (projectId: string): boolean => sql(`select count(*) from storage.objects where name = (select archive_path from cloud_saved_work where project_id='${projectId}')`) === '1';

export const archiveOf = (projectId: string): string => sql(`select coalesce(archive_path,'') from cloud_saved_work where project_id='${projectId}'`).trim();

const autosaveRefs = (stage: Stage): string => {
  const repo = stage.github.repos.get(stage.repo) ?? fail('no fake repo');
  const refs = execFileSync('git', ['--git-dir', repo.gitDir, 'for-each-ref', 'refs/feega'], { encoding: 'utf8' }).trim();

  return repo.visibility === 'public' ? archiveOf(stage.projectId) : refs;
};

const SETTLE_PROBE = [
  'date',
  'ls -la --time-style=full-iso /vercel/.feega-settled* /vercel/.feega-settle.* /vercel/.feega-credential 2>&1',
  "ps aux | grep -E 'settle|feega' | grep -v grep | head | sed -E 's/[A-Za-z0-9._~+\\/=-]{28,}/<redacted>/g'",
  "cd /vercel/app && find . -path ./node_modules -prune -o -type f -newer /vercel/.feega-settled -printf '%TT %p\\n' 2>&1 | grep -v '^[0-9:.]* ./.git/' | head -20",
  "pid=$(pgrep -f feega-settle.sh | head -1); token=$(sed -n 's/.*\"token\":\"\\([^\"]*\\)\".*/\\1/p' /vercel/.feega-credential); echo \"settle pid $pid, token chars ${#token}\"; tr '\\0' '\\n' < /proc/$pid/environ | grep -c '^FEEGA_SHARE_URL=' | sed 's/^/share url set: /'"
].join('; ');

async function settleProbe(stage: Stage): Promise<string> {
  const row = sandboxOf(stage.projectId);
  const box = row ? await boxNamed(row.providerName).catch(() => null) : null;
  const probed = box ? await exec(box.id, SETTLE_PROBE).catch(() => null) : null;

  return probed ? `${probed.stdout}${probed.stderr}`.trim() : 'no machine to probe';
}

const NO_TICK_WAIT_MS = 60_000;
const NO_TICK_POLL_MS = 1000;

async function secondsUntilSaved(stage: Stage, sinceMs: number): Promise<number | null> {
  const deadline = Date.now() + NO_TICK_WAIT_MS;
  while (Date.now() < deadline) {
    if (autosaveRefs(stage) !== '') {
      return (Date.now() - sinceMs) / SECOND_MS;
    }
    await new Promise((resolve) => setTimeout(resolve, NO_TICK_POLL_MS));
  }

  return null;
}

export enum ColourEdit {
  Checked = 'checked',
  Left = 'left out'
}

export const editAndSave: Step = (stage) => editAndSaveWith(stage, ColourEdit.Checked);

export async function editAndSaveWith(stage: Stage, colourEdit: ColourEdit): Promise<{ note: string; shot: string | null; complete?: boolean }> {
  const person = await visit(Device.Desktop, stage.api.cookies);
  try {
    await watchOpening(person.page, stage.projectId);
    await editorReady(person.page);
    await editHeading(person.page, EDITED_TEXT);
    await person.page.waitForTimeout(3 * SECOND_MS);
    const onScreen = await textOfLivePage(stage, person.page);
    onScreen === EDITED_TEXT || fail(`the page shows "${onScreen}" after the edit`);
    (await sourceHas(stage, EDITED_TEXT)) || fail('the edit is on screen but not in the source on the machine');

    const problems: string[] = [];
    if (colourEdit === ColourEdit.Checked) {
      const colour = await recolourHeading(person.page, COLOUR_HEX);
      colourLanded = !colour.held && colour.computed === COLOUR_RGB && (await soonInSource(stage, COLOUR_SOURCE));
      colour.held && problems.push(`the colour change shows "Waiting for the host to approve this change" and never reaches the source (page colour ${colour.computed})`);
      !colour.held && !colourLanded && problems.push(`the colour change did not land: page ${colour.computed}`);
    }

    await addBoard(person.page, BOARD_NAME, BOARD_NOTE);
    const lastEditMs = Date.now();
    const files = (await boardFiles(stage)) || fail('no board files on the machine');
    files.includes(BOARD_NOTE) || fail(`the board note is not in .feega/boards on the machine: ${files.slice(0, 200)}`);
    files.includes('.png') || fail(`the board picture is not in .feega/boards on the machine: ${files.slice(0, 200)}`);

    const withoutTickS = await secondsUntilSaved(stage, lastEditMs);
    withoutTickS === null && console.log(`settle probe before waiting for a reaper tick:\n${await settleProbe(stage)}`);
    const ticks = withoutTickS === null ? await reapOnProductionSchedule(() => autosaveRefs(stage) !== '', SAVE_TIMEOUT_MS) : 0;
    autosaveRefs(stage) !== '' && problems.length === 0 || fail([...problems, autosaveRefs(stage) === '' ? `no saved copy (private copy for a public repo, a ref on GitHub for a private one) after ${ticks} reaper ticks. saved row: ${savedRowOf(stage.projectId)}` : ''].filter(Boolean).join('; '));

    copyStored(stage.projectId) || fail(`archive_path ${archiveOf(stage.projectId)} is not an object in storage`);

    return { note: `text, ${colourEdit === ColourEdit.Checked ? 'colour and ' : ''}board on screen and on the machine, saved on GitHub ${withoutTickS === null ? `after ${ticks} reaper ticks` : `${withoutTickS.toFixed(0)} s after the last edit, no reaper tick`}`, shot: await shot(person.page, 'j02-edit') };
  } finally {
    await person.close();
  }
}

const expectedUsd = async (stage: Stage): Promise<number> => {
  const row = sandboxOf(stage.projectId) ?? fail('no sandbox row');
  const box = (await boxNamed(row.providerName)) ?? fail('no machine');

  return ((await runSeconds(box.id)) / SECONDS_PER_HOUR) * VM_USD_PER_HOUR;
};

async function openThenLeave(stage: Stage): Promise<void> {
  const serving = ['running', 'warning'].includes(sandboxOf(stage.projectId)?.state ?? '');
  if (serving) {
    return;
  }

  const person = await visit(Device.Desktop, stage.api.cookies);
  try {
    await watchOpening(person.page, stage.projectId);
    await editorReady(person.page);
  } finally {
    await person.close();
  }
}

export const leave: Step = async (stage) => {
  await openThenLeave(stage);
  const leftAtMs = Date.now();
  const ticks = await reapOnProductionSchedule(() => sandboxOf(stage.projectId)?.state === 'stopped', STOP_TIMEOUT_MS);
  const row = sandboxOf(stage.projectId) ?? fail('no sandbox row');
  row.state === 'stopped' || fail(`after ${((Date.now() - leftAtMs) / 60_000).toFixed(1)} min and ${ticks} reaper ticks the row still says ${row.state}`);

  const box = (await boxNamed(row.providerName)) ?? fail('the machine is gone instead of stopped');
  box.status === 'stopped' || fail(`the row says stopped but the machine is ${box.status}`);

  const sessions = sessionsOf(stage.projectId);
  const last = sessions[sessions.length - 1] ?? fail('no booked session');
  last.stopped || fail('the session is still open');

  const booked = sessions.reduce((sum, one) => sum + one.costMicros, 0) / MICROS;
  const expected = await expectedUsd(stage);
  Math.abs(booked - expected) <= expected * COST_TOLERANCE || fail(`booked ${booked.toFixed(5)} USD, machine ran ${expected.toFixed(5)} USD`);

  return { note: `stopped ${((Date.now() - leftAtMs) / 60_000).toFixed(1)} min after leaving (${ticks} ticks), session closed, booked ${booked.toFixed(5)} of ${expected.toFixed(5)} USD`, shot: null } satisfies Done;
};

export const reopen: Step = async (stage) => {
  const person = await visit(Device.Desktop, stage.api.cookies);
  try {
    const opening = await watchOpening(person.page, stage.projectId);
    const seen = await seenAfter(person.page, opening.startedMs);
    await editorReady(person.page);
    const heading = await textOfLivePage(stage, person.page);
    heading === EDITED_TEXT || fail(`after the reopen the page shows "${heading}", the edit is gone`);
    (await sourceHas(stage, EDITED_TEXT)) || fail('the page shows the edit but the source on the machine does not');
    inEditor(person.page) || fail('not in the editor');
    const colour = await livePage(person.page).locator('h1').first().evaluate((element) => getComputedStyle(element).color);
    !colourLanded || colour === COLOUR_RGB || fail(`after the reopen the heading is ${colour}, the colour is gone`);
    (await boardFiles(stage)).includes(BOARD_NOTE) || fail('after the reopen the board note is gone from the machine');

    return { note: `reopened: ${wordsOfSeen(seen)}, the edit is there`, shot: await shot(person.page, 'j04-reopen') };
  } finally {
    await person.close();
  }
};
