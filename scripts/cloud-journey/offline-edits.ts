import { execFileSync } from 'node:child_process';
import { chromium, devices, webkit, type Browser, type Page } from 'playwright';
import { DESKTOP_EDITS } from './edit-table';
import { PHONE_EDITS } from './edit-table-phone';
import { lostAfterReopen, problemsOf, runEdits, Pointer, type Edit, type Source } from './edit-kit';
import { MEMBER, authUrl, startHost, startRig, type Host, type OfflineState } from './offline-rig';
import { tracePage } from './page-trace';
import { TOOL_PATH } from './proc';

const SOURCE_DIRS = ['src', 'index.html'];
const SETTLE_MS = 6000;
const PHONE_SIZE = { width: 390, height: 844 };
const DESKTOP_SIZE = { width: 1440, height: 900 };

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const projectSource = (state: OfflineState): Source => ({
  changes: () => diffOf(state),
  count: async (pattern) => {
    try {
      return execFileSync('grep', ['-rhoE', pattern, ...SOURCE_DIRS], { cwd: state.project, encoding: 'utf8', env: { ...process.env, PATH: TOOL_PATH } }).split('\n').filter(Boolean).length;
    } catch {
      return 0;
    }
  }
});

const diffOf = (state: OfflineState): string => execFileSync('git', ['diff', '--unified=0'], { cwd: state.project, encoding: 'utf8', env: { ...process.env, PATH: TOOL_PATH } });

const RESET_ATTEMPTS = 8;
const RESET_RETRY_MS = 1500;

async function resetProject(state: OfflineState): Promise<void> {
  for (let attempt = 1; attempt <= RESET_ATTEMPTS; attempt++) {
    try {
      execFileSync('git', ['checkout', '--', '.'], { cwd: state.project, stdio: 'ignore', env: { ...process.env, PATH: TOOL_PATH } });

      return;
    } catch (error) {
      attempt === RESET_ATTEMPTS && (() => { throw error; })();
      await sleep(RESET_RETRY_MS);
    }
  }
}

async function opened(browser: Browser, state: OfflineState, pointer: Pointer): Promise<Page> {
  const context = await browser.newContext(pointer === Pointer.Touch ? { ...devices['iPhone 13'], viewport: PHONE_SIZE, hasTouch: true } : { viewport: DESKTOP_SIZE });
  const page = await context.newPage();
  tracePage(page);
  await page.goto(await authUrl(state, MEMBER));
  await page.getByText('Layers').or(page.locator('iframe')).first().waitFor({ timeout: 90_000 });
  await page.getByRole('button', { name: /not now/i }).click({ timeout: 4000 }).catch(() => undefined);
  await sleep(SETTLE_MS);

  return page;
}

type Kind = { label: string; pointer: Pointer; edits: Edit[]; browser: () => Promise<Browser> };

const KINDS: Kind[] = [
  { label: 'desktop', pointer: Pointer.Mouse, edits: DESKTOP_EDITS, browser: () => chromium.launch() },
  { label: 'phone', pointer: Pointer.Touch, edits: PHONE_EDITS, browser: () => webkit.launch() }
];

type Hosts = { current: Host };

async function runKind(state: OfflineState, hosts: Hosts, kind: Kind): Promise<string[]> {
  await resetProject(state);
  const source = projectSource(state);
  const browser = await kind.browser();
  const page = await opened(browser, state, kind.pointer);
  const outcomes = await runEdits(page, kind.pointer, source, kind.edits);
  await page.screenshot({ path: `${process.env.SHOTS_DIR ?? '/tmp'}/offline-${kind.label}.png` });
  console.log(`SOURCE DIFF ${kind.label}\n${diffOf(state)}`);
  await browser.close();

  return [...problemsOf(outcomes).map((line) => `${kind.label}: ${line}`), ...(await afterReopen(state, hosts, kind, source, outcomes))];
}

async function afterReopen(state: OfflineState, hosts: Hosts, kind: Kind, source: Source, outcomes: Awaited<ReturnType<typeof runEdits>>): Promise<string[]> {
  hosts.current.stop();
  hosts.current = await startHost(state);
  await sleep(SETTLE_MS);
  const lost = await lostAfterReopen(source, kind.edits, outcomes);

  return lost.map((name) => `${kind.label}: ${name} lost after the host restarted`);
}

const { state, relay, host } = await startRig();
const hosts: Hosts = { current: host };
const problems: string[] = [];
for (const kind of KINDS) {
  problems.push(...(await runKind(state, hosts, kind)));
}
console.log(problems.length === 0 ? 'OFFLINE EDITS: all in the source and kept' : `OFFLINE EDITS FAIL:\n${problems.join('\n')}`);
hosts.current.stop();
relay.stop();
process.exit(problems.length === 0 ? 0 : 1);
