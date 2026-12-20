import assert from 'node:assert/strict';
import { cpSync, mkdirSync, rmSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { saveFlow } from '../src/host/flow-files.ts';
import { StepKind, withImagePaths, type Flow } from '../src/host/flow-record.ts';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 2500;
const STEP_MS = 1800;
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'flows-placeholder-'));
cpSync(SITE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
rmSync(join(root, '.feega/swarm.json'), { force: true });
const write = (file: string, text: string) => (mkdirSync(dirname(join(root, file)), { recursive: true }), writeFileSync(join(root, file), text));

const CSS = `:global(body){margin:0;font-family:Inter,system-ui,sans-serif;background:#0b1020;color:#e8ecf7}.hero{padding:120px 64px;font-size:30px}.hero h1{font-size:96px;margin:0 0 24px}.cta{background:#ff6a1a;color:#fff;padding:14px 28px;border-radius:12px;display:inline-block}`;
write('src/routes/+page.svelte', `<section class="hero"><h1>Launch in an afternoon</h1><a class="cta" href="/signup">Get started</a></section><style>${CSS}</style>`);
write('src/routes/signup/+page.svelte', `<section class="hero"><h1>Create your account</h1><a class="cta" href="/welcome">Create account</a></section><style>${CSS}</style>`);
write('src/routes/welcome/+page.svelte', `<section class="hero"><h1>Welcome aboard</h1></section><style>${CSS}</style>`);

const step = (url: string, kind: StepKind, label: string) => ({ url, kind, label, src: null, box: null, image: '' });
const SIGNUP = [step('/', StepKind.Click, "Click 'Get started'"), step('/signup', StepKind.Click, "Click 'Create account'"), step('/welcome', StepKind.Navigate, 'Go to /welcome')];
const flowOf = (name: string, slug: string, steps: ReturnType<typeof step>[]): Flow => withImagePaths({ name, slug, start: '/', viewport: { w: 1280, h: 800 }, steps });

const panel = await openPanel(root, DARK);
const { page } = panel;
await page.setViewportSize({ width: 1600, height: 1000 });
await page.waitForTimeout(SETTLE_MS * 2);
await page.getByText('skip', { exact: true }).click({ timeout: 3000 }).catch(() => undefined);
await page.waitForTimeout(SETTLE_MS);

const flowsMode = page.locator('[data-testid=flows-mode]');
await flowsMode.click();
await page.locator('[data-testid=pages-canvas]').waitFor();
await page.waitForTimeout(SETTLE_MS);
const shot = async (name: string) => (await page.waitForTimeout(600), page.screenshot({ path: join(SHOTS, `${name}.png`) }));
const placeholders = () => page.locator('[data-testid=flows-placeholder] [data-testid=flow-row]').count();

assert.equal(await placeholders(), 5, 'five example flows behind the hint');
assert.equal(await page.locator('[data-testid=flows-empty]').count(), 1, 'the hint stays on top');
assert.equal(await page.locator('[data-testid=flows-placeholder]').evaluate((el) => el.hasAttribute('inert')), true, 'the examples are inert');
await shot('1-empty-desktop');

await page.evaluate(() => window.postMessage({ kind: 'ai-state', state: 'busy' }, '*'));
await page.waitForTimeout(400);
await saveFlow(root, flowOf('Sign up', 'sign-up', SIGNUP.slice(0, 1)), []);
await page.waitForFunction(() => document.querySelectorAll('[data-testid=flow-panel]').length >= 1, undefined, { timeout: 20_000 });
await page.waitForTimeout(STEP_MS);
assert.equal(await placeholders(), 4, 'the first real flow takes the place of the first example');
assert.equal(await page.locator('[data-testid=flows-empty]').count(), 0, 'the hint leaves once a flow is on the desktop');
await shot('2-first-flow-first-screen');

await saveFlow(root, flowOf('Sign up', 'sign-up', SIGNUP.slice(0, 2)), []);
await page.waitForTimeout(STEP_MS);
await shot('3-first-flow-second-screen');

await saveFlow(root, flowOf('Sign up', 'sign-up', SIGNUP), []);
await page.waitForTimeout(STEP_MS);
await saveFlow(root, flowOf('Checkout', 'checkout', SIGNUP.slice(0, 2)), []);
await page.waitForTimeout(STEP_MS * 2);
assert.equal(await placeholders(), 3, 'the second flow takes the second place');
await shot('4-second-flow-arrives');

await page.evaluate(() => window.postMessage({ kind: 'ai-state', state: 'ready' }, '*'));
await page.waitForTimeout(STEP_MS);
assert.equal(await placeholders(), 0, 'no example once the agent is done');
await shot('5-agent-done');

await page.locator('[data-testid=flows-mode-phone]').click();
await page.waitForTimeout(SETTLE_MS);
assert.equal(await placeholders(), 5, 'a device without flows shows the examples again');
assert.equal(await page.locator('[data-testid=flows-empty]').count(), 1, 'and the hint');
await shot('6-empty-phone');


process.exit(0);
