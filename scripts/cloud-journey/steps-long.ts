import type { Page } from 'playwright';
import { Device, editHeading, editorReady, projectPageUrl, shot, visit, watchOpening } from './browser';
import { startCron } from './cron';
import { Port, urlOf } from './paths';
import { removeAllJourneyBoxes } from './machines';
import { sql } from './person';
import { callProduct, machineOf, resetProject, stopViaProduct } from './project';
import { sandboxOf, sessionsOf, type Stage, type Step } from './stage';
import { fail, textOfLivePage } from './steps';

const MINUTE_MS = 60_000;
const PHONE_EDITOR_MS = 120_000;
const SECOND_MS = 1000;
const TOUCH_EVERY_MS = 75_000;
const TOUCH_SPAN_MS = 12 * MINUTE_MS;
const TWO_DEVICES_SPAN_MS = 4 * MINUTE_MS;
const IDLE_LIMIT_MS = 25 * MINUTE_MS;
const CAP_LIMIT_MS = 25 * MINUTE_MS;
const POLL_MS = 15_000;
const CLOUD_API = '/api/cloud/sandbox/';
const STOPS_IN = /sleep in (\d+) seconds/i;
const AT_ZERO_S = 1;
const WARNING_WAIT_MS = 20 * MINUTE_MS;
const WARNING_POLL_MS = 1000;
const REOPEN_LIMIT_MS = 240_000;
const BANNER_WORDS = /paused|asleep|going to sleep|still there|stay awake|host offline|read only|stopping/i;
const CAP_HEADROOM_USD = 0.003;
const MICROS = 1_000_000;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const wordsOf = async (page: Page): Promise<string> => (await page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ');

const bannerIn = async (page: Page): Promise<string | null> => (await wordsOf(page)).match(BANNER_WORDS)?.[0] ?? null;

async function openedEditor(stage: Stage, device: Device) {
  const person = await visit(device, stage.api.cookies);
  const opening = await watchOpening(person.page, stage.projectId);
  device === Device.Phone ? await person.page.locator('iframe').first().waitFor({ timeout: PHONE_EDITOR_MS }) : await editorReady(person.page);

  return { ...person, seconds: opening.seconds };
}

type Notice = { warnInMs: number | null; capStopsAtMs: number | null };

async function noticeOf(page: Page, projectId: string): Promise<Notice> {
  const reply = await page.request.get(`${urlOf(Port.App)}/api/cloud/sandbox/status?project=${projectId}`).catch(() => null);
  const body = reply ? ((await reply.json().catch(() => ({}))) as Partial<Notice>) : {};

  return { warnInMs: body.warnInMs ?? null, capStopsAtMs: body.capStopsAtMs ?? null };
}

const secondsToDeadline = (stage: Stage): number => Number(sql(`select coalesce(extract(epoch from (deadline_at - now())), 0) from cloud_sandboxes where project_id='${stage.projectId}'`) || 0);

export const smallTouches: Step = async (stage) => {
  await resetProject(stage);
  const person = await openedEditor(stage, Device.Desktop);
  const cron = startCron();
  const states = new Set<string>();
  const banners = new Set<string>();
  let touches = 0;
  let lowestLeftS = Number.POSITIVE_INFINITY;
  try {
    await textOfLivePage(stage, person.page);
    const endMs = Date.now() + TOUCH_SPAN_MS;
    while (Date.now() < endMs) {
      await editHeading(person.page, `Touch ${touches}`).catch((error) => fail(`touch ${touches} could not be made in the editor: ${error instanceof Error ? error.message.split('\n')[0] : error}`));
      touches += 1;
      lowestLeftS = Math.min(lowestLeftS, secondsToDeadline(stage));
      states.add(sandboxOf(stage.projectId)?.state ?? 'missing');
      const banner = await bannerIn(person.page);
      banner && banners.add(banner);
      await sleep(TOUCH_EVERY_MS);
    }
    const bad = [...states].filter((state) => state !== 'running');
    bad.length === 0 || fail(`the machine was ${bad.join(', ')} while the person kept touching it (${touches} touches, ${cron.ticks()} reaper ticks)`);
    banners.size === 0 || fail(`a banner showed while the person was working: ${[...banners].join(', ')}`);

    return { note: `${touches} touches in 12 min, ${cron.ticks()} reaper ticks, machine always running, no banner, lowest time left before the stop ${Math.round(lowestLeftS)} s`, shot: await shot(person.page, 'j08-touches') };
  } finally {
    await cron.stop();
    await person.close();
  }
};

export const twoDevices: Step = async (stage) => {
  await resetProject(stage);
  const desktop = await openedEditor(stage, Device.Desktop);
  const phone = await openedEditor(stage, Device.Phone);
  const cron = startCron();
  try {
    await desktop.close();
    const endMs = Date.now() + TWO_DEVICES_SPAN_MS;
    while (Date.now() < endMs) {
      const state = sandboxOf(stage.projectId)?.state;
      state === 'running' || fail(`one device closed and the machine went ${state} while the phone was still open`);
      await sleep(POLL_MS);
    }
    const heading = await textOfLivePage(stage, phone.page);

    return { note: `desktop closed, phone went on 4 min with the machine running (${cron.ticks()} ticks), page shows "${heading}"`, shot: await shot(phone.page, 'j07-phone') };
  } finally {
    await cron.stop();
    await phone.close();
    await desktop.close().catch(() => undefined);
  }
};

export const idleThenSleep: Step = async (stage) => {
  const person = await openedEditor(stage, Device.Desktop);
  const cron = startCron();
  const states: string[] = [];
  const banners = new Set<string>();
  const startedMs = Date.now();
  let warnedInMs: number | null = null;
  try {
    while (Date.now() - startedMs < IDLE_LIMIT_MS && sandboxOf(stage.projectId)?.state !== 'stopped') {
      const state = sandboxOf(stage.projectId)?.state ?? 'missing';
      states[states.length - 1] !== state && states.push(state);
      warnedInMs = (await noticeOf(person.page, stage.projectId)).warnInMs ?? warnedInMs;
      const banner = await bannerIn(person.page);
      banner && banners.add(banner);
      await sleep(POLL_MS);
    }
    const minutes = ((Date.now() - startedMs) / MINUTE_MS).toFixed(1);
    sandboxOf(stage.projectId)?.state === 'stopped' || fail(`still ${sandboxOf(stage.projectId)?.state} after ${minutes} min idle: ${states.join(' > ')}`);
    warnedInMs !== null || fail(`it stopped after ${minutes} min and /status never gave warnInMs: ${states.join(' > ')}`);
    banners.size > 0 || fail(`it stopped but the page never showed a banner (states ${states.join(' > ')})`);
    await person.close();

    const again = await openedEditor(stage, Device.Desktop);
    const heading = await textOfLivePage(stage, again.page);
    await again.close();

    return { note: `idle ${minutes} min: ${states.join(' > ')}, warnInMs seen ${warnedInMs}, banner "${[...banners].join('/')}", reopened in ${again.seconds.toFixed(0)} s, heading "${heading}"`, shot: null };
  } finally {
    await cron.stop();
    await person.close().catch(() => undefined);
  }
};

export const restartMidOpen: Step = async (stage) => {
  await stopViaProduct(stage).catch(() => undefined);
  await removeAllJourneyBoxes();
  sql(`delete from cloud_sandboxes where project_id='${stage.projectId}'`);
  const person = await visit(Device.Desktop, stage.api.cookies);
  try {
    await person.page.goto(projectPageUrl(stage.projectId));
    const startedMs = Date.now();
    while (!['installing', 'starting'].includes(sandboxOf(stage.projectId)?.state ?? '') && Date.now() - startedMs < 120_000) {
      await sleep(SECOND_MS);
    }
    await stage.restart({});
    await person.page.waitForURL(/\.localhost:/, { timeout: 240_000 }).catch(async () => {
      const words = (await person.page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 200);
      const row = sandboxOf(stage.projectId);
      fail(`after the server restart the page did not reach the editor in 240 s without the person doing anything. row ${row?.state} ${row ? failedStageOf(stage.projectId) : ''}; page: ${words}`);
    });
    await editorReady(person.page);
    const boxes = await machineOf(stage);
    boxes || fail('no machine after the restart');

    return { note: `server restarted mid-open, editor reached by itself ${((Date.now() - startedMs) / SECOND_MS).toFixed(0)} s after the start`, shot: await shot(person.page, 'j11-restart') };
  } finally {
    await person.close();
  }
};

const failedStageOf = (projectId: string): string => sql(`select coalesce(failed_stage,'') from cloud_sandboxes where project_id='${projectId}'`);

const spentUsd = (projectId: string): number => sessionsOf(projectId).reduce((sum, one) => sum + one.costMicros, 0) / MICROS;

export const capReached: Step = async (stage) => {
  await stopViaProduct(stage).catch(() => undefined);
  const cap = spentUsd(stage.projectId) + CAP_HEADROOM_USD;
  await stage.restart({ extra: { SANDBOX_DAILY_CAP_USD: cap.toFixed(4) } });
  const person = await openedEditor(stage, Device.Desktop);
  const cron = startCron();
  const states: string[] = [];
  const startedMs = Date.now();
  let capNoticeAtMs: number | null = null;
  try {
    while (Date.now() - startedMs < CAP_LIMIT_MS && sandboxOf(stage.projectId)?.state !== 'stopped') {
      const state = sandboxOf(stage.projectId)?.state ?? 'missing';
      states[states.length - 1] !== state && states.push(state);
      capNoticeAtMs = (await noticeOf(person.page, stage.projectId)).capStopsAtMs ?? capNoticeAtMs;
      await sleep(POLL_MS);
    }
    const stoppedBy = sandboxOf(stage.projectId)?.state;
    stoppedBy === 'stopped' || fail(`the cap of ${cap.toFixed(4)} USD was never enforced: ${states.join(' > ')} after 25 min`);
    capNoticeAtMs !== null || fail(`the cap stopped the machine and /status never gave capStopsAtMs before: ${states.join(' > ')}`);

    const reply = await callProduct(stage, '/api/cloud/sandbox/open', { project: stage.projectId });
    const body = (await reply.json().catch(() => ({}))) as { outcome?: string; why?: string };
    body.why === 'cap_daily' || fail(`reopening past the cap answered ${JSON.stringify(body).slice(0, 160)}, not cap_daily`);

    const page = await visit(Device.Desktop, stage.api.cookies);
    await page.page.goto(projectPageUrl(stage.projectId));
    await page.page.getByText(/daily sandbox limit/i).first().waitFor({ timeout: 60_000 }).catch(() => fail('the page does not say the daily limit was reached'));
    await page.close();

    return { note: `warned (capStopsAtMs ${capNoticeAtMs}, ${states.join(' > ')}), stopped at the cap, reopen refused with the reason`, shot: null };
  } finally {
    await cron.stop();
    await person.close().catch(() => undefined);
    await stage.restart({ extra: {} });
  }
};

const secondsLeft = async (page: Page): Promise<number | null> => {
  const left = (await wordsOf(page)).match(STOPS_IN)?.[1];

  return left === undefined ? null : Number(left);
};

export const reopenAtZero: Step = async (stage) => {
  await resetProject(stage);
  const first = await openedEditor(stage, Device.Desktop);
  const cron = startCron();
  try {
    const startedMs = Date.now();
    let left: number | null = null;
    while (Date.now() - startedMs < WARNING_WAIT_MS && (left === null || left > AT_ZERO_S)) {
      await sleep(WARNING_POLL_MS);
      left = await secondsLeft(first.page);
    }
    left !== null && left <= AT_ZERO_S || fail(`no stop warning reached 0 s within ${WARNING_WAIT_MS / MINUTE_MS} min (row ${sandboxOf(stage.projectId)?.state})`);

    const again = await visit(Device.Desktop, stage.api.cookies);
    const reopenedAtMs = Date.now();
    try {
      const calls: string[] = [];
      again.page.on('response', async (response) => {
        const path = new URL(response.url()).pathname;
        path.startsWith(CLOUD_API) && calls.push(`${(Date.now() - reopenedAtMs) / SECOND_MS | 0}s ${response.request().method()} ${path.replace(CLOUD_API, '')} ${response.status()} ${(await response.text().catch(() => '')).slice(0, 100)}`);
      });
      await again.page.goto(projectPageUrl(stage.projectId));
      await again.page.waitForURL(/\.localhost:/, { timeout: REOPEN_LIMIT_MS }).catch(async () => {
        fail(`reopen at 0 s: no editor after ${REOPEN_LIMIT_MS / SECOND_MS} s, row ${sandboxOf(stage.projectId)?.state}, page: ${(await wordsOf(again.page)).slice(0, 200)}; calls: ${calls.filter((call) => !call.includes(' status ')).slice(0, 6).join(' | ')} ; last status: ${calls.filter((call) => call.includes(' status ')).slice(-1)[0] ?? 'none'}`);
      });
      await editorReady(again.page);
      const heading = await textOfLivePage(stage, again.page);

      return { note: `reopened with the warning at ${left} s: editor in ${((Date.now() - reopenedAtMs) / SECOND_MS).toFixed(0)} s, heading "${heading}", row ${sandboxOf(stage.projectId)?.state}`, shot: await shot(again.page, 'j18-zero') };
    } finally {
      await again.close();
    }
  } finally {
    await cron.stop();
    await first.close().catch(() => undefined);
  }
};
