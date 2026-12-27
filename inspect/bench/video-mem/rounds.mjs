import { execSync } from 'node:child_process';

const { EDITOR_URL, ENGINE_PID, PLAYWRIGHT = 'playwright', SMALL = 'changelog', VIDEO = 'clip', ROUNDS = '6' } = process.env;
const { chromium } = await import(PLAYWRIGHT);
const IDLE_MS = 60000;
const sh = (command) => { try { return execSync(command, { encoding: 'utf8' }).trim(); } catch { return ''; } };
const rss = (pid) => Math.round(Number(sh(`ps -o rss= -p ${pid}`) || 0) / 1024);
const under = (pid) => [pid, ...sh(`pgrep -P ${pid}`).split('\n').filter(Boolean).flatMap(under)];
const roleOf = (pid) => (pid === ENGINE_PID ? 'engine' : sh(`ps -o command= -p ${pid}`).split(' ').map((part) => part.split('/').at(-1)).slice(0, 3).join(' ').slice(0, 40));

const browser = await chromium.launch({ channel: 'chrome' });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const system = await browser.newBrowserCDPSession();
const id = (name) => page.locator(`[data-testid="${name}"]`);

async function say(label) {
  await page.waitForTimeout(IDLE_MS);
  const chrome = (await system.send('SystemInfo.getProcessInfo')).processInfo.reduce((sum, one) => sum + rss(one.id), 0);
  const load = sh('uptime').split(/averages?: /)[1]?.split(/[ ,]+/)[0];
  console.log(`${label} | load ${load} | window ${chrome} | ` + under(ENGINE_PID).map((pid) => `${pid} ${roleOf(pid)} ${rss(pid)}`).join(' | '));
}

async function add(name) {
  await id('tab-plus').first().click();
  await page.locator('[data-testid=tab-kind][data-kind="page"]').click();
  await id('tab-search').fill(name);
  await page.waitForTimeout(500);
  await id('tab-entry').first().click();
  await page.waitForTimeout(4000);
}

await page.goto(EDITOR_URL);
await id('device-name').first().waitFor({ timeout: 120000 });
await page.waitForTimeout(15000);
await add(SMALL);
await id('tab').first().hover();
await id('tab').first().locator('[data-testid=tab-close]').click();
await page.waitForTimeout(3000);
await page.reload();
await id('device-name').first().waitFor({ timeout: 60000 });
await say('start, small page alone');

for (let round = 1; round <= Number(ROUNDS); round++) {
  await add(VIDEO);
  await id('tab').first().click();
  await page.waitForTimeout(2000);
  await id('tab').nth(1).click({ button: 'right' });
  await id('ctx-split').click();
  await id('page-pane').waitFor({ state: 'attached' });
  await page.waitForTimeout(10000);
  if (round === 1) {
    await say('open 1, two pages');
  }
  await id('pane-head').nth(1).hover();
  await id('pane-head').nth(1).locator('[data-testid=pane-menu]').click();
  await page.getByText('close', { exact: true }).click();
  await say(`closed ${round}`);
}
await browser.close();
