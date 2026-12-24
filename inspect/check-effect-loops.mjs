import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const [project, port = '5391'] = process.argv.slice(2);
const SERVER_TRIES = 120;
const SERVER_WAIT_MS = 500;
const LOAD_WAIT_MS = 12000;
const STEP_WAIT_MS = 1500;
const CLICK_WAIT_MS = 5000;
const TAB_KINDS = ['flows', 'boards', 'design system', 'data', 'changes', 'designs'];

if (!project) {
  console.error('usage: node inspect/check-effect-loops.mjs <project dir> [port]');
  process.exit(2);
}

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const address = `http://localhost:${port}/`;

const server = spawn('node', ['npx/dist/cli.cjs', project, '--layout=chat', '--no-open', '--port', port], {
  env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_NO_UPDATE: '1' },
  stdio: 'ignore'
});

async function serverUp() {
  for (let tried = 0; tried < SERVER_TRIES; tried += 1) {
    if (await fetch(address).then((reply) => reply.ok, () => false)) {
      return;
    }
    await wait(SERVER_WAIT_MS);
  }
  throw new Error('the editor did not start');
}

const errors = [];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('pageerror', (error) => errors.push(error.message.split('\n')[0]));

const press = (id) => page.locator(`[data-testid="${id}"]`).first().click({ timeout: CLICK_WAIT_MS });

const STEPS = {
  load: async () => {
    await page.goto(address);
    await wait(LOAD_WAIT_MS);
    await press('sign-in-skip').catch(() => undefined);
  },
  select: async () => {
    await press('pill-edit');
    await wait(STEP_WAIT_MS);
    await page.locator('[data-testid=canvas-frame]').first().click({ position: { x: 60, y: 60 } });
  },
  hand: () => press('pill-hand'),
  menu: async () => {
    await press('pill-more');
    await page.keyboard.press('Escape');
  },
  ...Object.fromEntries(TAB_KINDS.map((kind) => [
    `open ${kind}`,
    async () => {
      await press('tab-plus');
      await page.locator(`[data-testid=tab-kind][data-kind="${kind}"]`).click({ timeout: CLICK_WAIT_MS });
      await page.locator('[data-testid=tab-entry]').first().click({ timeout: STEP_WAIT_MS }).catch(() => undefined);
      await page.keyboard.press('Escape');
    }
  ])),
  'back to the page': () => page.locator('[data-testid=tab]').first().click()
};

let failed = 0;

try {
  await serverUp();
  for (const [name, step] of Object.entries(STEPS)) {
    const before = errors.length;
    const stuck = await step().then(() => null, (error) => error.message.split('\n')[0]);
    await wait(STEP_WAIT_MS);
    const thrown = errors.slice(before);
    failed += thrown.length + (stuck ? 1 : 0);
    console.log(`${name}: ${thrown.length} page errors${thrown[0] ? ` (${thrown[0]})` : ''}${stuck ? `, could not do it: ${stuck}` : ''}`);
  }
} finally {
  await browser.close();
  server.kill();
}

process.exit(failed === 0 ? 0 : 1);
