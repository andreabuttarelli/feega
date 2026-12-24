import { runTemplateLetter } from './run-template';
import { ArchiveMode, pushCommit } from './github-world';
import { Device, editHeading, editorReady, shot, visit, watchOpening, projectPageUrl } from './browser';
import { templateOf } from './app';
import { boxNamed, exec, journeyBoxes } from './machines';
import { backOnPaidPlan, putOnFreePlan, registerProject } from './person';
import { callProduct, machineOf, resetProject, stopViaProduct } from './project';
import { sandboxOf, type Stage, type Step } from './stage';
import { fail, sourceHas, textOfLivePage } from './steps';
import { TEST_BRANCH } from './repo';

const EDITED_TEXT = 'Journey edit';
const NEW_FILE = 'journey-note.txt';
const NEW_FILE_TEXT = 'written by the new commit';
const OLD_TEMPLATE = 'g';
const SOURCE_WAIT_MS = 3000;
const OLD_MACHINE_EDIT = 'Made on the old machine';
const FAILED_BOOT_LIMIT_MS = 180_000;
const SECOND_MS = 1000;
const ENV_EXAMPLE = '.env.example';
const MISSING_KEY = 'JOURNEY_SECRET_KEY';
const ODD_REPO = 'Safdarjamal/Vite-Template-React';
const PRIVATE_REPO = 'safdarjamal/vite-private-sample';

const repoOf = (stage: Stage) => stage.github.repos.get(stage.repo) ?? fail('no fake repo');

async function openToEditor(stage: Stage, projectId: string = stage.projectId, tag = 'open', edit: string | null = null) {
  const person = await visit(Device.Desktop, stage.api.cookies);
  try {
    const opening = await watchOpening(person.page, projectId);
    await editorReady(person.page);
    edit && (await textOfLivePage(stage, person.page));
    edit && (await editHeading(person.page, edit));
    edit && (await person.page.waitForTimeout(SOURCE_WAIT_MS));
    edit && ((await sourceHas(stage, edit)) || fail(`"${edit}" is not in the source on the machine`));
    const heading = await textOfLivePage(stage, person.page);

    return { heading, seconds: opening.seconds, shot: await shot(person.page, tag) };
  } finally {
    await person.close();
  }
}

export const newCommits: Step = async (stage) => {
  await stopViaProduct(stage);
  sandboxOf(stage.projectId)?.state === 'stopped' || fail('could not stop the machine before the new commit');
  const repo = repoOf(stage);
  await pushCommit(repo, TEST_BRANCH, { [NEW_FILE]: `${NEW_FILE_TEXT}\n` }, 'Journey commit');

  const person = await visit(Device.Desktop, stage.api.cookies);
  try {
    const opening = await watchOpening(person.page, stage.projectId);
    await editorReady(person.page);
    const heading = await textOfLivePage(stage, person.page);
    const row = sandboxOf(stage.projectId) ?? fail('no sandbox row');
    const box = (await boxNamed(row.providerName)) ?? fail('no machine');
    const arrived = (await exec(box.id, `cat /vercel/app/${NEW_FILE}`)).stdout.trim();
    arrived === NEW_FILE_TEXT || fail(`after the new commit the machine has "${arrived}" in ${NEW_FILE}, not the new text`);
    heading === EDITED_TEXT || fail(`the new commit arrived but the saved edit is gone: heading "${heading}"`);

    return { note: `reopened in ${opening.seconds.toFixed(0)} s with the new commit's file and the saved edit`, shot: await shot(person.page, 'j05-new-commit') };
  } finally {
    await person.close();
  }
};

export const olderTemplate: Step = async (stage) => {
  const current = runTemplateLetter();
  await stopViaProduct(stage);
  await resetProject(stage);
  await stage.restart({ template: OLD_TEMPLATE });
  try {
    const first = await openToEditor(stage, stage.projectId, 'j06-old', OLD_MACHINE_EDIT);
    const oldBox = (await machineOf(stage)) ?? fail('no machine on the old template');
    oldBox.template === templateOf(OLD_TEMPLATE) || fail(`expected a machine on ${templateOf(OLD_TEMPLATE)}, got ${oldBox.template}`);
    await stopViaProduct(stage);

    await stage.restart({ template: current });
    const second = await openToEditor(stage, stage.projectId, 'j06-new');
    const boxes = await journeyBoxes();
    const now = (await machineOf(stage)) ?? fail('no machine after the reopen');
    now.template === templateOf(current) || fail(`after the reopen the machine is on ${now.template}, not ${templateOf(current)}`);
    second.heading === OLD_MACHINE_EDIT || fail(`the work done on the old machine did not come to the new one: the heading is "${second.heading}"`);
    boxes.length === 1 || fail(`${boxes.length} machines after the reopen: ${boxes.map((box) => `${box.name} ${box.status}`).join(', ')}`);

    return { note: `old ${first.seconds.toFixed(0)} s, reopened on ${templateOf(current)} in ${second.seconds.toFixed(0)} s, one machine left, heading "${second.heading}" carried over`, shot: second.shot };
  } finally {
    await stage.restart({ template: current });
  }
};

export const failedBoot: Step = async (stage) => {
  await resetProject(stage);
  stage.github.archive = ArchiveMode.Fail;
  const person = await visit(Device.Desktop, stage.api.cookies);
  try {
    const startedMs = Date.now();
    await person.page.goto(projectPageUrl(stage.projectId));
    await person.page.getByRole('button', { name: /try again/i }).waitFor({ timeout: FAILED_BOOT_LIMIT_MS }).catch(async () => fail(`no "try again" after ${FAILED_BOOT_LIMIT_MS / SECOND_MS} s, the page says: ${(await person.page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 260)}; the row is ${sandboxOf(stage.projectId)?.state}`));
    const seconds = (Date.now() - startedMs) / SECOND_MS;
    const words = (await person.page.locator('body').innerText()).replace(/\s+/g, ' ');
    /could not|did not|failed/i.test(words) || fail(`the failure has no words: ${words.slice(0, 200)}`);
    const failureShot = await shot(person.page, 'j10-failed');

    stage.github.archive = ArchiveMode.Serve;
    await person.page.getByRole('button', { name: /try again/i }).click();
    await person.page.waitForURL(/\.localhost:/, { timeout: 240_000 });
    await editorReady(person.page);

    return { note: `words and "try again" after ${seconds.toFixed(0)} s: "${words.slice(0, 90)}", then it opened`, shot: failureShot };
  } finally {
    stage.github.archive = ArchiveMode.Serve;
    await person.close();
  }
};

export const missingKeys: Step = async (stage) => {
  await resetProject(stage);
  const repo = repoOf(stage);
  await pushCommit(repo, TEST_BRANCH, { [ENV_EXAMPLE]: `${MISSING_KEY}=\n` }, 'Journey needs a key');
  const person = await visit(Device.Desktop, stage.api.cookies);
  try {
    await person.page.goto(projectPageUrl(stage.projectId));
    const chip = person.page.getByTestId('keys-chip').or(person.page.getByText(new RegExp(MISSING_KEY)));
    await chip.first().waitFor({ timeout: 300_000 });

    return { note: `the page asks for ${MISSING_KEY}: "${(await chip.first().innerText()).slice(0, 60)}"`, shot: await shot(person.page, 'j13-keys') };
  } finally {
    await person.close();
  }
};

export const oddRepos: Step = async (stage) => {
  await resetProject(stage);
  const repo = repoOf(stage);
  stage.github.repos.set(ODD_REPO.toLowerCase(), { ...repo, name: ODD_REPO });
  stage.github.repos.set(PRIVATE_REPO, { ...repo, name: PRIVATE_REPO, visibility: 'private' });
  const results: string[] = [];
  for (const name of [ODD_REPO, PRIVATE_REPO]) {
    const projectId = await registerProject(stage.api, name, TEST_BRANCH);
    const opened = await openToEditor(stage, projectId, `j14-${name.split('/')[1]}`);
    opened.heading.length > 0 || fail(`${name} opened with no heading`);
    results.push(`${name} in ${opened.seconds.toFixed(0)} s`);
    await resetProject(stage);
  }

  return { note: `${results.join(', ')}. private repo is the local fake, not GitHub`, shot: null };
};

export const freeTeam: Step = async (stage) => {
  await resetProject(stage);
  putOnFreePlan(stage.orgId);
  try {
    const reply = await callProduct(stage, '/api/cloud/sandbox/open', { project: stage.projectId });
    const body = (await reply.json().catch(() => ({}))) as { outcome?: string; why?: string };
    const boxes = await journeyBoxes();
    const refused = body.outcome === 'refused' && body.why === 'needs_plan';
    refused || fail(`a free team was not refused: ${reply.status} ${JSON.stringify(body).slice(0, 160)}, ${boxes.length} machine(s) started`);
    boxes.length === 0 || fail(`refused but ${boxes.length} machine(s) exist`);

    return { note: 'refused with needs_plan, no machine', shot: null };
  } finally {
    backOnPaidPlan(stage.orgId);
    await resetProject(stage);
  }
};
