import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { skipOnboarding } from './intro.mjs';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const CLI = here('../dist/cli.cjs');
const REPO = resolve(here('../..'));
const MODULES = process.env.PLACES_MODULES;
const SHOTS = process.env.PLACES_SHOTS;
const BASE_PORT = Number(process.env.PLACES_PORT ?? 4741);
const READY_MS = 120_000;
const SETTLE_MS = Number(process.env.PLACES_SETTLE_MS ?? 700);
const WIDTHS = [1440, 1024];
const HEIGHT = 900;
const SCHEMES = ['dark', 'light'];
const PLACES = ['design', 'flows', 'boards', 'design-system', 'data'];
const LIVE_STATES = ['content', 'empty'];
const RELOAD_ONLY = process.env.PLACES_RELOAD_ONLY === '1';
const LATE_MS = 3000;
const SAVE_MS = Number(process.env.PLACES_SAVE_MS ?? 2500);

const failures = [];
const check = (ok, label) => {
  console.log(ok ? 'ok  ' : 'FAIL', label);
  ok || failures.push(label);
};

function projectOf(state) {
  const work = mkdtempSync(join('/private/tmp', `places-${state}-`));
  const app = join(work, 'landing');
  cpSync(join(REPO, 'landing'), app, { recursive: true, filter: (from) => !from.includes('node_modules') && !from.includes('.svelte-kit') && !from.includes(`${'landing'}/.feega/`) });
  symlinkSync(join(REPO, 'packages'), join(work, 'packages'));
  mkdirSync(join(app, 'node_modules'));
  readdirSync(MODULES)
    .filter((name) => name !== '.feega-inspect' && name !== '.vite')
    .forEach((name) => symlinkSync(join(MODULES, name), join(app, 'node_modules', name)));
  if (state === 'content') {
    cpSync(join(REPO, 'landing/.feega'), join(app, '.feega'), { recursive: true });
    const box = join(app, '.feega/boards/box');
    mkdirSync(box, { recursive: true });
    writeFileSync(join(box, 'a.txt'), 'Note a');
    writeFileSync(join(box, 'board.json'), JSON.stringify({ title: 'Box', items: [{ id: 'a', kind: 'text', x: 0, y: 0, w: 300, h: 160, author: null, source: 'a.txt' }] }));
  }

  return { work, app };
}

function started(app, port, home) {
  const cli = spawn(process.execPath, [CLI, app, '--port', String(port), '--no-open'], { stdio: ['pipe', 'pipe', 'inherit'], env: { ...process.env, FEEGA_STOP_ON_STDIN_END: '1', FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_HOME: home } });

  return new Promise((resolveUrl, reject) => {
    const timer = setTimeout(() => reject(new Error('the editor did not start')), READY_MS);
    cli.stdout.on('data', (data) => {
      process.env.PLACES_PROBE && /optimi|reload|Re-bundling|✨/i.test(String(data)) && console.log('CLI:', String(data).trim().slice(0, 200));
      const url = /editor ready on (\S+)/.exec(String(data))?.[1];
      url && (clearTimeout(timer), resolveUrl({ cli, url }));
    });
    cli.once('exit', () => reject(new Error('the CLI exited before it was ready')));
  });
}

const tap = async (page, selector) => {
  const box = await page.locator(selector).first().boundingBox();
  assert.ok(box, `${selector} has a box`);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
};

const seen = (page, selector) =>
  page.evaluate((s) => {
    const r = document.querySelector(s)?.getBoundingClientRect();

    return Boolean(r && r.width > 0 && r.height > 0);
  }, selector);

const railOn = (page) => page.evaluate(() => document.querySelector('[data-testid=mode-rail] [aria-checked=true]')?.getAttribute('data-mode') ?? null);

async function expectAt(page, label, place, state, early = false) {
  await page.waitForTimeout(SETTLE_MS);
  const facts = {
    rail: await railOn(page),
    board: await seen(page, '[data-testid=board-canvas]'),
    boardsEmpty: await seen(page, '[data-testid=boards-empty]'),
    flowsList: await seen(page, '[data-testid=flow-add]'),
    boardsList: await seen(page, '[data-testid=board-new]'),
    map: await seen(page, '[data-testid=pages-canvas]'),
    paged: await page.evaluate(() => document.querySelector('main')?.classList.contains('paged') ?? false)
  };
  check(facts.rail === place, `${label}: rail on ${place} (${facts.rail})`);
  check(facts.board === (place === 'boards' && state === 'content') || (early && !facts.board), `${label}: board canvas ${facts.board}`);
  check(facts.boardsEmpty === (place === 'boards' && state === 'empty'), `${label}: boards empty state ${facts.boardsEmpty}`);
  check(facts.flowsList === (place === 'flows'), `${label}: flows list ${facts.flowsList}`);
  check(facts.boardsList === (place === 'boards'), `${label}: boards list ${facts.boardsList}`);
  place === 'flows' && check((early || facts.map) && !facts.paged, `${label}: the flow map`);
  (place === 'flows' || place === 'boards') && !early && check(await page.evaluate(() => document.querySelector('[data-testid=right-bar]')?.classList.contains('closed') ?? false) === true, `${label}: right bar closed with nothing selected`);
  place === 'design' && check(facts.paged && !facts.board, `${label}: the editor page`);
}

const goTo = async (page, place) => {
  await tap(page, `[data-testid=${place}-mode]`);
  await page.waitForTimeout(SETTLE_MS);
};

async function proof(state, index) {
  const { work, app } = projectOf(state);
  const port = BASE_PORT + index * 2;
  const { cli, url } = await started(app, port, join(work, 'home'));
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: WIDTHS[0], height: HEIGHT } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
    await page.goto(url);
    await page.getByTestId('flows-mode').waitFor({ timeout: READY_MS });
    await skipOnboarding(page);
    await page.waitForTimeout(3000);
    await skipOnboarding(page);
    if (process.env.PLACES_PROBE) {
      await page.waitForTimeout(8000);
      console.log(errors.length ? `first load: ${errors.length} error(s)` : 'first load: no page error');
      errors.length = 0;
      await page.reload();
      await page.waitForTimeout(8000);
      console.log(errors.length ? `warm reload: ${errors.length} error(s)` : 'warm reload: no page error');
      return;
    }

    for (const from of RELOAD_ONLY ? [] : PLACES) {
      for (const to of PLACES) {
        if (from === to) {
          continue;
        }
        await goTo(page, from);
        await goTo(page, to);
        await expectAt(page, `${state}: ${from} to ${to}`, to, state);
      }
    }

    for (const place of RELOAD_ONLY ? [] : PLACES) {
      await goTo(page, place);
      await tap(page, '[data-testid=flows-mode]');
      await tap(page, `[data-testid=${place}-mode]`);
      await tap(page, '[data-testid=boards-mode]');
      await tap(page, `[data-testid=${place}-mode]`);
      await expectAt(page, `${state}: quick clicks ending on ${place}`, place, state);
    }

    for (const place of PLACES) {
      await goTo(page, place);
      await page.waitForTimeout(SAVE_MS);
      await page.reload();
      await page.getByTestId('flows-mode').waitFor({ timeout: READY_MS });
      await skipOnboarding(page);
      await expectAt(page, `${state}: reload on ${place} (0.7 s)`, place, state, true);
      await page.waitForTimeout(LATE_MS);
      await expectAt(page, `${state}: reload on ${place} (loaded)`, place, state);
    }

    check(errors.length === 0, `${state}: no page error (${(errors[0] ?? 'none').split('\n').slice(0, 14).join(' | ')})`);

    if (SHOTS && !RELOAD_ONLY) {
      mkdirSync(SHOTS, { recursive: true });
      for (const scheme of SCHEMES) {
        for (const width of WIDTHS) {
          await page.emulateMedia({ colorScheme: scheme });
          await page.setViewportSize({ width, height: HEIGHT });
          for (const place of ['flows', 'boards']) {
            await goTo(page, place);
            await page.waitForTimeout(1500);
            await page.screenshot({ path: join(SHOTS, `${place}-${state}-${scheme}-${width}.png`) });
          }
        }
      }
    }
  } finally {
    await browser.close();
    cli.stdin.end();
    await new Promise((done) => setTimeout(done, 3000));
    cli.kill();
    existsSync(work) && rmSync(work, { recursive: true, force: true });
  }
}

for (const [index, state] of LIVE_STATES.entries()) {
  await proof(state, index);
}

console.log(failures.length === 0 ? 'all places lead where they say' : `${failures.length} failed`);
process.exit(failures.length === 0 ? 0 : 1);
