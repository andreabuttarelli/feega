import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, type Page } from 'playwright';
import { isEditorUrl } from './editor-url.ts';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const electronPath: string = createRequire(import.meta.url)('electron');
const SHOTS = process.env.SHOTS_DIR ?? join(homedir(), 'Documents/feega-videos/provider-upgrade');
const OLD_MODEL = 'Opus 5.5';
const NEW_MODEL_ID = 'claude-opus-5-6';
const STEP_MS = 180_000;
mkdirSync(SHOTS, { recursive: true });

const short = realpathSync(mkdtempSync('/tmp/ms-'));
const project = join(short, 'p');
const userData = join(short, 'u');
const runsDir = join(short, 'r');
[project, userData, runsDir].forEach((dir) => mkdirSync(dir));
writeFileSync(join(project, 'index.html'), '<!doctype html><title>t</title><h1>Hello</h1>\n');
writeFileSync(join(project, 'package.json'), JSON.stringify({ name: 'ms-test', private: true }));
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [project], skipped: true }));

const failures: string[] = [];
const check = (ok: boolean, label: string) => {
  console.log(ok ? 'ok  ' : 'FAIL', label);
  ok || failures.push(label);
};

const app = await _electron.launch({
  executablePath: electronPath,
  args: [DESKTOP, `--user-data-dir=${userData}`, project],
  env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_RUNS_DIR: runsDir, ANTHROPIC_CUSTOM_MODEL_OPTION: 'claude-opus-5-5', ANTHROPIC_CUSTOM_MODEL_OPTION_NAME: 'Opus 5.5', ANTHROPIC_CUSTOM_MODEL_OPTION_DESCRIPTION: 'Opus 5.5' }
});
const pid = app.process().pid;
app.process().stdout?.on('data', (d) => console.log('OUT', String(d).slice(0, 400)));
app.process().stderr?.on('data', (d) => console.log('ERR', String(d).slice(0, 400)));
console.log('pid', pid, 'tmp', short);

const editor = async (): Promise<Page> => {
  for (let i = 0; i < 120; i++) {
    const found = app.context().pages().find((one) => isEditorUrl(one.url()));
    if (found) {
      return found;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('no editor page');
};

try {
  await app.firstWindow();
  const page = await editor();
  page.on('pageerror', (error) => console.log('pageerror', error.message));
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.evaluate(() => {
    (window as any).__m = [];
    window.addEventListener('message', (e) => (window as any).__m.push(JSON.stringify(e.data).slice(0, 400)));
  });
  await page.waitForTimeout(5000);
  await page.getByText('skip', { exact: true }).click({ timeout: 2000 }).catch(() => undefined);
  await page.locator('[data-testid=agent-import-ask-later]').click({ timeout: 2000 }).catch(() => undefined);
  await page.locator('[data-testid=rail-agent]').first().click({ timeout: 90_000 });
  await page.locator('[data-testid=ai-panel]').waitFor({ timeout: 60_000 });

  await page.waitForTimeout(6000);
  console.log((await page.locator('[data-testid=ai-panel]').innerText()).slice(0, 300));
  await page.screenshot({ path: join(SHOTS, 'debug4.png') });
  const input = page.locator('[data-testid=ai-input]');
  const send = async (text: string) => {
    await input.fill(text);
    await page.locator('[data-testid=ai-send]').click();
  };
  const settled = async () => {
    await page.locator('[data-testid=ai-cancel]').waitFor({ timeout: 60_000 }).catch(() => undefined);
    await page.locator('[data-testid=ai-cancel]').waitFor({ state: 'detached', timeout: STEP_MS });
  };

  await send('Do not use any tools. Reply with only: ready');
  await page.locator('[data-testid=ai-cancel]').waitFor({ timeout: 60_000 }).catch(() => undefined);
  await page.locator('[data-testid=ai-model-chip]').waitFor({ timeout: 240_000 }).catch(async (e) => {
    await page.screenshot({ path: join(SHOTS, 'debug5.png') });
    console.log((await page.locator('[data-testid=ai-panel]').innerText()).slice(0, 600));
    throw e;
  });
  await settled();
  await page.locator('[data-testid=ai-model-chip]').waitFor({ timeout: 40_000 }).catch(async (e) => {
    await page.screenshot({ path: join(SHOTS, 'debug2.png') });
    console.log(await page.locator('[data-testid=ai-panel]').innerText());
    throw e;
  });

  const chip = page.locator('[data-testid=ai-model-chip]');
  console.log('chip before', (await chip.innerText()).replace(/\s+/g, ' '));
  await chip.click();
  await page.waitForTimeout(800);
  console.log('OPTIONS', JSON.stringify(await page.locator('[data-testid=ai-config-option]').allInnerTexts()));
  const option = page.locator('[data-testid=ai-config-option]', { hasText: new RegExp(`^${OLD_MODEL}`) });
  if (!(await option.count())) {
    await page.locator('[data-testid=ai-more-models]').evaluate((el) => (el as HTMLElement).click());
  }
  await option.first().evaluate((el) => (el as HTMLElement).click());
  await page.locator('[data-testid=ai-model-chip]', { hasText: OLD_MODEL }).waitFor({ timeout: 30_000 });
  await page.keyboard.press('Escape');
  console.log('chip now', (await chip.innerText()).replace(/\s+/g, ' '));

  const line = page.locator('[data-testid=ai-upgrade]');
  await line.waitFor({ timeout: 30_000 });
  check((await line.innerText()).includes('is available'), `offer shown: ${(await line.innerText()).replace(/\s+/g, ' ')}`);
  await page.screenshot({ path: join(SHOTS, '1-offer.png') });

  await send('Remember the word PINEAPPLE. Do not use any tools. Reply with only: ok');
  await settled();
  console.log('turn 1 done');

  await send('Do not use any tools. Write a 1200 word story about a pineapple farm.');
  await page.locator('[data-testid=ai-cancel]').waitFor({ timeout: 60_000 });
  await page.waitForTimeout(4000);
  await line.locator('[data-testid=ai-upgrade-action]').click();
  await page.locator('[data-testid=ai-upgrade]', { hasText: 'Switching when this reply ends' }).waitFor({ timeout: 10_000 });
  check(true, 'waiting line shown while the reply runs');
  await page.screenshot({ path: join(SHOTS, '2-waiting.png') });

  await send('Do not use any tools. When you are done, add the single word: noted');
  await settled();
  console.log('turn 2 done');
  await page.locator('text=Now on Opus 5.6').first().waitFor({ timeout: STEP_MS });
  check(true, 'Now on Opus 5.6 in the thread');
  await page.screenshot({ path: join(SHOTS, '3-now-on.png') });

  await send('Do not use any tools. In one short line: which word did I ask you to remember, and which model are you?');
  await settled();
  const reply = (await page.locator('[data-testid=ai-panel] .agent').last().innerText()).replace(/\s+/g, ' ');
  console.log('reply', reply);
  check(/pineapple/i.test(reply), 'the chat remembers PINEAPPLE');
  await page.screenshot({ path: join(SHOTS, '4-after.png') });

  const sessions = join(homedir(), '.claude/projects');
  const folder = readdirSync(sessions).find((name) => name.includes(project.replaceAll('/', '-').replaceAll('.', '-')));
  const files = folder ? readdirSync(join(sessions, folder)).filter((name) => name.endsWith('.jsonl')) : [];
  const models = files.flatMap((name) =>
    readFileSync(join(sessions, folder!, name), 'utf8')
      .split('\n')
      .filter(Boolean)
      .flatMap((row) => {
        const parsed = JSON.parse(row) as { type?: string; message?: { model?: string; stop_reason?: string | null } };

        return parsed.type === 'assistant' && parsed.message?.model && parsed.message.model !== '<synthetic>' ? [parsed.message.model] : [];
      })
  );
  console.log('session models', JSON.stringify(models));
  check(models.length > 0 && models.at(-1) === NEW_MODEL_ID, `last turn ran on ${NEW_MODEL_ID}`);
  check(models.includes('claude-opus-5-5'), 'earlier turns ran on claude-opus-5-5');
} catch (error) {
  console.log('ERROR', error);
  await app.windows()[0]?.screenshot({ path: join(SHOTS, 'debug10.png') }).catch(() => undefined);
  const pg = app.context().pages().find((one) => isEditorUrl(one.url()));
  console.log('PANEL', ((await pg?.locator('[data-testid=ai-panel]').innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ').slice(0, 800));
  await pg?.screenshot({ path: join(SHOTS, 'debug10.png') }).catch(() => undefined);
  failures.push(String(error));
} finally {
  await app.close().catch(() => undefined);
}

console.log(failures.length ? `FAILED: ${failures.join(' | ')}` : 'ALL OK');
process.exit(failures.length ? 1 : 0);
