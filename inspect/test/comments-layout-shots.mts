import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { CommentsCloud } from '../src/host/comments.ts';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SHOT_NAME = process.env.SHOT_NAME ?? 'comments';
const SESSION = 's1';
const ONE_LINE_PX = 24;
mkdirSync(SHOTS, { recursive: true });

const refusing = async (): Promise<never> => {
  throw new Error('not signed in to Feega');
};

const cloud: CommentsCloud = {
  sessionId: () => SESSION,
  api: { comments: refusing, addComment: refusing, resolve: refusing, revisions: refusing, publishRevision: refusing }
};

const panel = await openPanel(process.env.INSPECT_APP_ROOT!, undefined, cloud);
const { page } = panel;
await page.evaluate(() => window.postMessage({ kind: 'share', state: 'live', available: true, name: 'Ada', visibility: 'link', orgSharing: false, teamUrl: '', url: 'https://x.test/s1', visitors: [], notice: false }, '*'));
await page.locator('[data-testid=comments-tab]').click();
await page.locator('[data-testid=comments-error]').waitFor();
await page.screenshot({ path: join(SHOTS, `${SHOT_NAME}-error.png`) });

const [lineBox, errorBox, panelBox] = await Promise.all([
  page.locator('[data-testid=review-line]').boundingBox(),
  page.locator('[data-testid=comments-error]').boundingBox(),
  page.locator('[data-testid=comments]').boundingBox()
]);
assert.ok(lineBox && errorBox && panelBox);
assert.ok(lineBox.x >= panelBox.x, 'the round line stays inside the panel');
assert.ok(lineBox.y + lineBox.height <= errorBox.y + 1, 'the error sits below the round line');
assert.ok(lineBox.height < ONE_LINE_PX, 'the round line is one line');

await page.evaluate(() => window.postMessage({ kind: 'comments', enabled: true, comments: [], review: { status: 'open', revisions: [] } }, '*'));
await page.waitForFunction(() => !document.querySelector('[data-testid=comments-error]'));
await page.screenshot({ path: join(SHOTS, `${SHOT_NAME}-empty.png`) });
console.log('comments layout ok');
process.exit(0);
