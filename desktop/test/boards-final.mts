import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { _electron, type ElectronApplication, type Page } from 'playwright';
import { STEPS, type Ctx } from './boards-final-steps.mts';
import { isEditorUrl } from './editor-url.ts';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const STEPS_FILE = fileURLToPath(new URL('./boards-final-steps.mts', import.meta.url));
const CLI = join(DESKTOP, '..', 'npx/dist/cli.cjs');
const electronPath: string = createRequire(import.meta.url)('electron');
const project = process.env.PROJECT!;
const SHOTS = process.env.SHOTS_DIR!;
const UNTIL = Number(process.env.UNTIL ?? STEPS.length);
const FROM = Number(process.env.FROM ?? 1);
const LOOP_PORT = Number(process.env.LOOP_PORT ?? 0);
const TURN_MS = 300_000;
const STEP_LIMIT_MS = 420_000;
const MS = 1000;
mkdirSync(SHOTS, { recursive: true });
const userData = process.env.USER_DATA ?? mkdtempSync(join(tmpdir(), 'bf-user-'));
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [project], skipped: true }));
const mcpConfig = join(userData, 'mcp.json');
writeFileSync(mcpConfig, JSON.stringify({ mcpServers: { feega: { command: 'node', args: [CLI, 'mcp'], env: { FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } } } }));
const env = { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_RUNS_DIR: process.env.FEEGA_RUNS_DIR ?? '/private/tmp/fr' };

const failures: string[] = [];
const notes: string[] = [];
let errors: string[] = [];
let shots = 0;
let stepNo = 0;

const check = (ok: boolean, label: string) => {
  console.log(ok ? 'ok  ' : 'FAIL', label);
  ok || failures.push(`${stepNo}: ${label}`);
};
const note = (text: string) => {
  console.log('NOTE', text);
  notes.push(`${stepNo}: ${text}`);
};

const turn = (prompt: string) => {
  if (process.env.NO_CLAUDE === '1') {
    return 'You hit your limit (skipped: NO_CLAUDE)';
  }
  const at = Date.now();
  const run = spawnSync('claude', ['-p', prompt, '--mcp-config', mcpConfig, '--strict-mcp-config', '--allowedTools', 'mcp__feega', '--output-format', 'text', '--max-turns', '12'], { cwd: project, encoding: 'utf8', timeout: TURN_MS, env });
  console.log(`--- claude (${Math.round((Date.now() - at) / MS)} s):`, (run.stdout ?? '').trim().slice(0, 700));

  return run.stdout ?? '';
};

async function launch(): Promise<{ app: ElectronApplication; p: Page }> {
  const app = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, '--user-data-dir=' + userData, '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', project], env });
  console.log('pid', app.process().pid);
  process.env.MAIN_LOG && (app.process().stdout?.on('data', (d) => appendFileSync(process.env.MAIN_LOG!, d)), app.process().stderr?.on('data', (d) => appendFileSync(process.env.MAIN_LOG!, d)));
  await app.firstWindow();
  let page: Page | undefined;
  for (let i = 0; i < 120 && !page; i++) {
    page = app.context().pages().find((one) => isEditorUrl(one.url()));
    page ?? (await new Promise((resolve) => setTimeout(resolve, 500)));
  }
  const p = page!;
  p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  p.on('console', (m) => m.type() === 'error' && errors.push(`console error: ${m.text().slice(0, 200)} @ ${m.location().url}`));
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.focus());
  await p.bringToFront();
  await p.waitForTimeout(4000);
  await p.getByText('skip', { exact: true }).click({ timeout: 1500 }).catch(() => undefined);
  await p.locator('[data-testid=agent-import-ask-later]').click({ timeout: 1500 }).catch(() => undefined);

  return { app, p };
}

const first = await launch();
const ctx: Ctx = {
  app: first.app,
  p: first.p,
  project,
  check,
  note,
  turn,
  shot: async (label: string) => {
    shots++;
    await ctx.p.screenshot({ path: join(SHOTS, `${String(stepNo).padStart(2, '0')}-${shots}-${label}.png`) });
  },
  relaunch: async () => {
    const pid = ctx.app.process().pid;
    await ctx.app.close().catch(() => undefined);
    console.log('closed', pid);
    const again = await launch();
    ctx.app = again.app;
    ctx.p = again.p;
  }
};

async function runStep(no: number, fresh: typeof STEPS) {
  stepNo = no;
  errors = [];
  const step = fresh[no - 1];
  const at = Date.now();
  console.log(`=== step ${no}: ${step.name}`);
  const limit = new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`step ${no} over ${STEP_LIMIT_MS} ms`)), STEP_LIMIT_MS));
  const result = await Promise.race([step.run(ctx).then(() => 'done'), limit]).catch((e: Error) => `threw: ${e.message}`);
  const secs = Math.round((Date.now() - at) / 100) / 10;
  await ctx.shot(`step${no}-end`).catch(() => undefined);
  const out = `step ${no} ${result} in ${secs} s; errors: ${JSON.stringify([...new Set(errors)])}`;
  console.log(out);
  errors.length && notes.push(`${no}: ${[...new Set(errors)].join(' | ')}`);

  return out;
}

if (LOOP_PORT) {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    const send = (text: string) => res.end(text + '\n');
    try {
      if (url.pathname === '/step') {
        const fresh = (await import(`${pathToFileURL(STEPS_FILE).href}?t=${Date.now()}`)) as { STEPS: typeof STEPS };
        send(await runStep(Number(url.searchParams.get('n')), fresh.STEPS));
      } else if (url.pathname === '/eval') {
        const mod = (await import(`${pathToFileURL(url.searchParams.get('file')!).href}?t=${Date.now()}`)) as { default: (c: Ctx) => Promise<unknown> };
        send(JSON.stringify(await mod.default(ctx), null, 1));
      } else if (url.pathname === '/relaunch') {
        await ctx.relaunch();
        send('relaunched');
      } else if (url.pathname === '/quit') {
        send(`notes ${JSON.stringify(notes)} failures ${JSON.stringify(failures)}`);
        await ctx.app.close().catch(() => undefined);
        process.exit(0);
      } else {
        send(`failures ${JSON.stringify(failures)}`);
      }
    } catch (e) {
      send(`error: ${(e as Error).message}`);
    }
  });
  server.listen(LOOP_PORT, '127.0.0.1', () => console.log('loop ready', LOOP_PORT));
} else {
  const log: string[] = [];
  for (let no = FROM; no <= UNTIL; no++) {
    log.push(await runStep(no, STEPS));
  }
  console.log(log.join('\n'));
  console.log('NOTES', JSON.stringify(notes, null, 1));
  await ctx.app.close().catch(() => undefined);
  console.log(failures.length ? `FAILED: ${failures.join(' | ')}` : 'ALL OK');
  process.exit(failures.length ? 1 : 0);
}
