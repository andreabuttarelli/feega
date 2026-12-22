import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DARK, LIGHT, openPanel } from './harness.mts';
import { GitHost, GitState, ToView, type GitView } from '../src/messages.ts';

const SHOTS = process.env.SHOTS_DIR!;
const APP = process.env.INSPECT_APP_ROOT!;
const PROJECT = '33333333-3333-4333-8333-333333333333';
const WIDTHS = [1440, 1024];
const HEIGHT = 900;
const BAR_PX = 36;
mkdirSync(SHOTS, { recursive: true });

const view: GitView = { state: GitState.Ready, branch: 'main', upstream: 'origin/main', remote: 'origin', ahead: 0, behind: 0, feega: [], others: [], message: '', open: true, host: GitHost.GitHub, cloud: PROJECT };

const bar = (text: string, button: string | null, extra: string | null = null) => ({
  bar: { kind: 'bar', text, button: button ? { label: button, action: 'connect' } : null, extra: extra ? { label: extra, action: 'download' } : null },
  saved: { allowUrl: null }
});

const STATES: Record<string, unknown> = {
  'not-connected': bar("GitHub isn't connected. Your work isn't saved outside this machine.", 'Connect GitHub'),
  'no-write': bar("Feega can't write to this repository. A private copy is kept for 14 days.", 'Allow access', 'Download the copy'),
  failed: bar('Not saved since 14:32.', 'Try again'),
  visitor: bar("GitHub isn't connected. Your work isn't saved outside this machine.", null),
  saved: { bar: { kind: 'saved', text: 'Saved to GitHub, 2 min ago', href: 'https://github.com/acme/site/tree/feega/x' }, saved: { allowUrl: null } }
};

for (const [themeName, theme] of [['dark', DARK], ['light', LIGHT]] as const) {
  const panel = await openPanel(APP, theme);
  const { page } = panel;
  let current: unknown = STATES['not-connected'];
  await page.route('**/api/cloud/sandbox/status*', (route) => route.fulfill({ json: current }));

  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: HEIGHT });
    for (const [name, payload] of Object.entries(STATES)) {
      current = payload;
      await panel.reply({ kind: ToView.Git, view: { ...view, message: name } });
      await page.waitForTimeout(1500);
      const barShown = await page.locator('[data-testid=cloud-save-bar]').count();
      const before = (await page.locator('main').first().boundingBox())!;
      await page.screenshot({ path: join(SHOTS, `${themeName}-${width}-${name}.png`) });
      if (barShown) {
        const rect = (await page.locator('[data-testid=cloud-save-bar]').boundingBox())!;
        assert.equal(Math.round(rect.height), BAR_PX, 'the bar is one line');
        assert.ok(before.y >= rect.y + rect.height - 1, 'the editor starts below the bar, nothing is covered');
      }
    }
  }
  await panel.close();
}
