import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { connect } from 'node:net';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { skipOnboarding, openDesign, pageFrame, undo } from './intro.mjs';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const APP = process.env.FEEGA_E2E_APP ? resolve(process.env.FEEGA_E2E_APP) : here('../../landing');
const FEEGA_DIR = '.feega';
const dropEditorState = () => {
  const gitIn = (...args) => execFileSync('git', ['-C', APP, ...args], { encoding: 'utf8' });
  const touched = gitIn('ls-files', '--modified', '--deleted', '--', FEEGA_DIR).split('\n').filter(Boolean);
  if (touched.length) {
    gitIn('checkout', '--', ...touched);
  }
  gitIn('clean', '-fdxq', '--', FEEGA_DIR);
};
const CLI = here('../dist/cli.cjs');
const PORT = 4719;
const READY_MS = 120_000;
const SHOTS = process.env.FEEGA_E2E_SHOTS;
const SETTINGS = join(mkdtempSync(join(tmpdir(), 'feega-e2e-')), 'settings.json');
writeFileSync(SETTINGS, JSON.stringify({ 'feegaInspect.autoReplayFlows': false }));
const ONBOARDING_MS = 3000;
const COLOUR = '#0078d4';
const DESIGN_LOCK_MS = 3000;
const DESIGN_CLICK_MS = 5000;
const DESIGN_FRAMES_MS = 20_000;
const UNDO_WAIT_MS = 15_000;
const UNDO_POLL_MS = 250;

let appPort = 0;
const STOP_MS = 20_000;
const POLL_MS = 250;

const accepts = (port) =>
  new Promise((done) => {
    const socket = connect({ host: '127.0.0.1', port });
    socket.once('connect', () => (socket.destroy(), done(true)));
    socket.once('error', () => done(false));
  });

async function stopped(cli) {
  const exited = new Promise((done) => cli.once('exit', done));
  cli.stdin.end();
  await Promise.race([exited, new Promise((done) => setTimeout(done, STOP_MS))]);
  assert.ok(cli.exitCode !== null, 'the CLI exits when told to stop');
  const end = Date.now() + STOP_MS;
  while (appPort && (await accepts(appPort)) && Date.now() < end) {
    await new Promise((done) => setTimeout(done, POLL_MS));
  }
  assert.ok(!appPort || !(await accepts(appPort)), `no dev server left on ${appPort}`);
}

function started() {
  const cli = spawn(process.execPath, [CLI, APP, '--port', String(PORT), '--no-open'], { stdio: ['pipe', 'pipe', 'inherit'], env: { ...process.env, FEEGA_STOP_ON_STDIN_END: '1', FEEGA_TELEMETRY: '0', FEEGA_SETTINGS_FILE: SETTINGS } });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('the editor did not start')), READY_MS);
    cli.stdout.on('data', (data) => {
      process.stdout.write(data);
      const text = String(data);
      appPort ||= Number(/app on https?:\/\/[^:/\s]+:(\d+)/.exec(text)?.[1] ?? 0);
      const url = /editor ready on (\S+)/.exec(text)?.[1];
      if (url) {
        clearTimeout(timer);
        resolve({ cli, url });
      }
    });
    cli.once('exit', () => reject(new Error('the CLI exited before it was ready')));
  });
}

const changedFiles = () => execFileSync('git', ['-C', APP, 'diff', '--name-only', '--relative'], { encoding: 'utf8' }).split('\n').filter(Boolean);
const diffOf = (file) => execFileSync('git', ['-C', APP, 'diff', '--relative', '--', file], { encoding: 'utf8' }).split('\n');

const shot = (page, name) => SHOTS && page.screenshot({ path: join(SHOTS, `${name}.png`) });

const PICK_ATTEMPTS = 4;
const PICK_WAIT_MS = 8000;

async function pickHeading(page, frame, field) {
  for (let attempt = 1; attempt <= PICK_ATTEMPTS; attempt++) {
    await frame.locator('h1').first().click();
    const shown = await field.waitFor({ timeout: PICK_WAIT_MS }).then(() => true, () => false);
    if (shown) {
      return;
    }
    const rows = await page.locator('[data-row]').evaluateAll((els) => els.map((el) => el.getAttribute('data-row')));
    console.log(`PICK_LOST attempt ${attempt}; rows: ${rows.join(',')}`);
  }
  await shot(page, '2-field-missing');
  throw new Error(`the pick of the heading never showed its fill after ${PICK_ATTEMPTS} clicks`);
}

async function reportFailure(page) {
  if (!page) {
    return;
  }
  const frames = await page.locator('[data-testid=pages-canvas] iframe').evaluateAll((els) => els.map((el) => `${el.getAttribute('data-ready')} ${el.getAttribute('src')}`)).catch(() => []);
  console.log(`FAILED_FRAMES ${JSON.stringify(frames)}`);
  await shot(page, 'failure');
}

const { cli, url } = await started();
const browser = await chromium.launch();
let restore = null;
let openPage = null;
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  openPage = page;
  page.on('console', (message) => console.log(`BROWSER ${message.type()} ${message.text()}`));
  await page.goto(url);
  const frame = pageFrame(page);
  await page.getByTestId('design-mode').click({ timeout: DESIGN_CLICK_MS }).catch(async () => {
    await skipOnboarding(page);
    await page.getByTestId('design-mode').click();
  });
  await page.waitForTimeout(DESIGN_LOCK_MS);
  assert.equal(await page.getByTestId('design-mode').getAttribute('aria-checked'), 'true', 'Design stays picked when it is clicked right after the load');
  await page.locator('[data-testid=pages-canvas] iframe').first().waitFor({ state: 'attached', timeout: DESIGN_FRAMES_MS });
  await openDesign(page);
  await pageFrame(page).locator('h1').first().waitFor({ timeout: READY_MS });
  await page.getByTestId('preview-loading').waitFor({ state: 'detached', timeout: READY_MS });
  await page.getByTestId('welcome').waitFor({ timeout: ONBOARDING_MS }).then(() => skipOnboarding(page), () => undefined);
  await shot(page, '1-open');

  await page.locator('[data-testid=pages-canvas] iframe[data-ready="true"]').first().waitFor({ timeout: READY_MS });
  const field = page.locator('[data-row="text-fill-0"] input[aria-label="Fill hex"]');
  await pickHeading(page, frame, field);
  await shot(page, '2-selected');
  assert.deepEqual(changedFiles(), [], 'the app starts clean');

  await field.fill(COLOUR);
  await field.press('Enter');
  await page.waitForTimeout(1500);
  await shot(page, '3-edited');
  const changed = changedFiles();
  assert.ok(changed.length > 0, 'a file changes');
  restore = () => execFileSync('git', ['-C', APP, 'checkout', '--', ...changed]);
  const added = changed.flatMap(diffOf).filter((line) => line.startsWith('+') && !line.startsWith('+++'));
  const written = added.find((line) => /0078d4/i.test(line));
  assert.ok(written, `the colour is written to ${changed.join(', ')}:\n${added.join('\n')}`);

  await undo(page);
  for (let waited = 0; waited < UNDO_WAIT_MS && changedFiles().length; waited += UNDO_POLL_MS) {
    await page.waitForTimeout(UNDO_POLL_MS);
  }
  assert.deepEqual(changedFiles(), [], 'undo restores the file');
  restore = null;
  console.log(`FEEGA_NPX_E2E_OK ${changed.join(',')} ${written.trim()}`);
} catch (error) {
  await reportFailure(openPage);
  throw error;
} finally {
  restore?.();
  dropEditorState();
  await browser.close();
}
await stopped(cli);
console.log(`FEEGA_NPX_STOPPED_CLEAN ${appPort}`);
