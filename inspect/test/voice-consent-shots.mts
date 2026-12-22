import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ToView } from '../src/messages';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const APP = process.env.INSPECT_APP_ROOT!;
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(APP);
const { page } = panel;
const card = page.locator('[data-testid=voice-consent]');

await page.waitForSelector('[data-testid=talk-button]', { timeout: 60_000 });
await page.evaluate((kind) => {
  window.postMessage({ kind, downloads: [{ what: 'Voice engine', source: 'npm packages @fugood/whisper.node (or Homebrew whisper-cpp if npm fails)', bytes: 62_700_000 }, { what: 'Whisper model', source: 'huggingface.co', bytes: 488_000_000 }] }, '*');
}, ToView.VoiceOffer);
await card.waitFor({ timeout: 5000 });
assert.match(await card.innerText(), /488 MB from huggingface\.co/);
await page.screenshot({ path: join(SHOTS, 'voice-consent-card.png') });

await page.locator('[data-testid=voice-consent-cancel]').click();
assert.equal(await card.count(), 0, 'Cancel closes the card');
await page.close();
process.exit(0);
