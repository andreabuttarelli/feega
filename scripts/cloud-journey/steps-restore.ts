import { Device, editorReady, projectPageUrl, visit, watchOpening } from './browser';
import { journeyBoxes, removeAllJourneyBoxes } from './machines';
import { sql } from './person';
import { machineOf, resetProject, stopViaProduct } from './project';
import { sandboxOf, type Step } from './stage';
import { fail, reopen, textOfLivePage } from './steps';

const JOIN_WAIT_MS = 60_000;

const copyOf = (projectId: string): string => sql(`select coalesce(archive_path,'') from cloud_saved_work where project_id='${projectId}'`);

export const lostMachine: Step = async (stage) => {
  await stopViaProduct(stage);
  const before = (await machineOf(stage)) ?? fail('no machine to lose, run journey 2 first');
  const copy = copyOf(stage.projectId) || fail('no private copy to restore from');
  await removeAllJourneyBoxes();

  const done = await reopen(stage);
  const after = (await machineOf(stage)) ?? fail('no machine after the reopen');
  after.id !== before.id || fail('the same machine came back, nothing was restored');

  return { ...done, note: `machine ${before.id} removed, new ${after.id} restored from ${copy.split('/').pop()}: ${done.note}` };
};

export const joinElsewhere: Step = async (stage) => {
  await resetProject(stage);
  const host = await visit(Device.Desktop, stage.api.cookies);
  const guest = await visit(Device.Desktop, stage.api.cookies);
  try {
    await watchOpening(host.page, stage.projectId);
    await editorReady(host.page);
    const hosted = sql(`select share_session_id from cloud_sandboxes where project_id='${stage.projectId}'`);
    sql(`delete from cloud_sandboxes where project_id='${stage.projectId}'`);

    await guest.page.goto(projectPageUrl(stage.projectId));
    await guest.page.waitForURL((url) => url.hostname.startsWith(hosted), { timeout: JOIN_WAIT_MS }).catch(() => fail(`the page did not enter the live session ${hosted}, it is at ${guest.page.url()}`));
    await editorReady(guest.page);
    const heading = await textOfLivePage(stage, guest.page);
    const boxes = await journeyBoxes();
    boxes.length === 1 || fail(`${boxes.length} machines after joining`);
    sandboxOf(stage.projectId) === null || fail('a second machine was asked for beside the live session');

    return { note: `entered ${hosted}, heading "${heading}", still one machine`, shot: null };
  } finally {
    await host.close();
    await guest.close();
    await resetProject(stage);
  }
};
