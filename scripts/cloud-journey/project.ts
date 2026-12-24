import { boxNamed, removeAllJourneyBoxes } from './machines';
import { sql } from './person';
import { reapOnce, sandboxOf, type Stage } from './stage';

const STOP_PATH = '/api/cloud/sandbox/stop';
const STOP_TIMEOUT_MS = 180_000;
const POLL_MS = 3000;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export const callProduct = (stage: Stage, path: string, body: object) => stage.api.withCookies(path, { method: 'POST', body: JSON.stringify(body) });

export async function stopViaProduct(stage: Stage): Promise<string> {
  const reply = await callProduct(stage, STOP_PATH, { project: stage.projectId });
  const said = (await reply.text()).slice(0, 200);
  const deadline = Date.now() + STOP_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (sandboxOf(stage.projectId)?.state === 'stopped') {
      return said;
    }
    await sleep(POLL_MS);
    await reapOnce();
  }

  return `${said} (row ${sandboxOf(stage.projectId)?.state ?? 'missing'} after ${STOP_TIMEOUT_MS / 1000} s)`;
}

export async function resetProject(stage: Stage): Promise<void> {
  await removeAllJourneyBoxes();
  sql(`update share_sessions set status='closed' where team_project_id='${stage.projectId}' and status='live'`);
  sql(`delete from cloud_sandboxes where project_id='${stage.projectId}'`);
  sql(`delete from cloud_saved_work where project_id='${stage.projectId}'`);
}

export async function machineOf(stage: Stage) {
  const row = sandboxOf(stage.projectId);

  return row ? boxNamed(row.providerName) : null;
}
