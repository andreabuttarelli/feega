import { openCloud, realClock, Result } from '../../mobile/src/cloud/open';
import { openCloudSession } from '../../mobile/src/editor/session';
import { webFetch } from '../../mobile/src/transport/relay';
import { Device, editorReady, visit, watchOpening } from './browser';
import { Port, urlOf } from './paths';
import { sql } from './person';
import { resetProject, stopViaProduct } from './project';
import { sandboxOf, type Stage, type Step } from './stage';
import { fail, textOfLivePage } from './steps';

const ENTER_WAIT_MS = 240_000;
const SESSION_PATH = '/api/v1/mobile/session';
const CONFLICT = 409;
const ENDED_CODE = 'session_ended';
const SHARE_HOURS = 2;
const SID_CHARS = 10;
const SID_ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567';
const SECOND_MS = 1000;

type Retry = { oldSid: string; emptySid: string };

async function firstOpen(stage: Stage): Promise<void> {
  const person = await visit(Device.Desktop, stage.api.cookies);
  try {
    await watchOpening(person.page, stage.projectId);
    await editorReady(person.page);
  } finally {
    await person.close();
  }
}

const emptyShareSql = (oldSid: string, emptySid: string): string => `
create temp table share_copy as select * from share_sessions where id='${oldSid}';
update share_copy set id='${emptySid}', status='live', started_at=now(), closed_at=null, last_seen_at=null, expires_at=now() + interval '${SHARE_HOURS} hours';
insert into share_sessions select * from share_copy;`;

async function stoppedWithEmptyShare(stage: Stage): Promise<Retry> {
  await resetProject(stage);
  await firstOpen(stage);
  const oldSid = sql(`select share_session_id from cloud_sandboxes where project_id='${stage.projectId}'`) || fail('no share on the running machine');
  await stopViaProduct(stage);
  const emptySid = Array.from({ length: SID_CHARS }, () => SID_ALPHABET[Math.floor(Math.random() * SID_ALPHABET.length)]).join('');
  sql(emptyShareSql(oldSid, emptySid));

  return { oldSid, emptySid };
}

async function webTryAgain(stage: Stage, { oldSid, emptySid }: Retry): Promise<string> {
  const person = await visit(Device.Desktop, stage.api.cookies);
  const startedMs = Date.now();
  try {
    await person.page.goto(`${urlOf(Port.App)}/s/${oldSid}`);
    await person.page.waitForURL((url) => url.hostname.endsWith('.localhost') && !url.hostname.startsWith(emptySid) && !url.hostname.startsWith(oldSid), { timeout: ENTER_WAIT_MS }).catch(() => fail(`web: old link /s/${oldSid} did not reach an editor on a machine in ${ENTER_WAIT_MS / SECOND_MS} s, page is at ${person.page.url()}, row ${sandboxOf(stage.projectId)?.state}`));
    await editorReady(person.page);
    const heading = await textOfLivePage(stage, person.page);
    const hosted = sql(`select share_session_id from cloud_sandboxes where project_id='${stage.projectId}'`);
    new URL(person.page.url()).hostname.startsWith(hosted) || fail(`web: the editor at ${person.page.url()} is not the machine's share ${hosted}`);

    return `web: /s/${oldSid} reached the editor of ${hosted} in ${((Date.now() - startedMs) / SECOND_MS).toFixed(0)} s, heading "${heading}", never the empty share ${emptySid}`;
  } finally {
    await person.close();
  }
}

async function phoneTryAgain(stage: Stage, { oldSid }: Retry): Promise<string> {
  const api = { base: urlOf(Port.App), token: stage.api.token, send: webFetch };
  const reply = await fetch(`${api.base}${SESSION_PATH}`, { method: 'POST', headers: { authorization: `Bearer ${api.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ sid: oldSid }) });
  const body = (await reply.json().catch(() => ({}))) as { error?: string; code?: string };
  const code = body.error ?? body.code ?? JSON.stringify(body).slice(0, 80);
  reply.status === CONFLICT && String(code).includes(ENDED_CODE) || fail(`phone: ${SESSION_PATH} with the old sid answered ${reply.status} ${code}, not ${CONFLICT} ${ENDED_CODE}`);

  const said: string[] = [];
  const outcome = await openCloud({ api, projectId: stage.projectId, say: (line) => said[said.length - 1] !== line && said.push(line), stage: () => undefined, clock: realClock });
  outcome.result === Result.Ready || fail(`phone: openCloud gave ${outcome.result} ${'line' in outcome ? outcome.line : ''}; said: ${said.join(' > ')}`);
  const session = await openCloudSession(api, outcome.sid);
  session.ok || fail(`phone: no link for the new sid ${outcome.sid}: ${session.ok ? '' : session.failure}`);

  return `phone: old sid answered ${CONFLICT} ${ENDED_CODE}, openCloud gave ${outcome.sid}, /mobile/session returned a link`;
}

export const tryAgainAfterStop: Step = async (stage) => {
  const notes: string[] = [];
  const failures: string[] = [];
  const cases = [webTryAgain, phoneTryAgain];
  for (const attempt of cases) {
    try {
      notes.push(await attempt(stage, await stoppedWithEmptyShare(stage)));
    } catch (error) {
      failures.push(error instanceof Error ? error.message : String(error));
    }
  }
  failures.length === 0 || fail(failures.join(' || '));

  return { note: notes.join('; '), shot: null };
};
