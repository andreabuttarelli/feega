import { openCloud, realClock, Result } from '../../mobile/src/cloud/open';
import { allowedOrigins, openCloudSession } from '../../mobile/src/editor/session';
import { webFetch } from '../../mobile/src/transport/relay';
import { Device, inEditor, seenAfter, shot, visit, wordsOfSeen } from './browser';
import { Port, urlOf } from './paths';
import { stopViaProduct } from './project';
import { sandboxOf, type Step } from './stage';
import { fail, textOfLivePage } from './steps';

const EDITOR_WAIT_MS = 120_000;
const POLL_MS = 500;
const SECOND_MS = 1000;
const LOADING_LIMIT_S = 5;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export const phoneOpen: Step = async (stage) => {
  await stopViaProduct(stage).catch(() => undefined);
  const api = { base: urlOf(Port.App), token: stage.api.token, send: webFetch };
  const said: string[] = [];
  const stages: string[] = [];
  const startedMs = Date.now();

  const outcome = await openCloud({
    api,
    projectId: stage.projectId,
    say: (line) => said[said.length - 1] !== line && said.push(line),
    stage: (state) => state && stages[stages.length - 1] !== state && stages.push(state),
    clock: realClock
  });
  const openedS = (Date.now() - startedMs) / SECOND_MS;
  outcome.result === Result.Ready || fail(`the phone code did not get a session: ${outcome.result} ${'line' in outcome ? outcome.line : ''}`);
  const sid = (outcome as { sid: string }).sid;

  const session = await openCloudSession(api, sid);
  session.ok || fail(`the phone code could not get the editor link: ${JSON.stringify(session)}`);
  const link = session as { ok: true; url: string; editorOrigin: string };
  allowedOrigins(api.base, link.editorOrigin).includes(new URL(link.url).origin) || fail(`the link ${new URL(link.url).origin} is not an origin the phone trusts`);

  const phone = await visit(Device.Phone, []);
  try {
    const enteredMs = Date.now();
    await phone.page.goto(link.url);
    while (!inEditor(phone.page) && Date.now() - enteredMs < EDITOR_WAIT_MS) {
      await sleep(POLL_MS);
    }
    inEditor(phone.page) || fail(`the phone web view never reached the editor, it shows: ${(await phone.page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 200)}`);
    new URL(phone.page.url()).origin === link.editorOrigin || fail(`the web view is on ${new URL(phone.page.url()).origin}, the app announced ${link.editorOrigin}`);

    const seen = await seenAfter(phone.page, enteredMs, phone.page.locator('iframe').first());
    const heading = await textOfLivePage(stage, phone.page);
    const row = sandboxOf(stage.projectId);
    const slow = seen.loadingS > LOADING_LIMIT_S ? ` FINDING: "Loading the page" stayed ${seen.loadingS.toFixed(1)} s, over ${LOADING_LIMIT_S} s.` : '';

    return {
      note: `phone code opened in ${openedS.toFixed(0)} s (${stages.join(' > ')}), editor URL signed in. ${wordsOfSeen(seen)}, heading "${heading}", row ${row?.state}.${slow}`,
      shot: await shot(phone.page, 'j16-phone')
    };
  } finally {
    await phone.close();
  }
};
