import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS!;
const PREFIX = process.env.PREFIX ?? 'i18n';
const root = process.env.INSPECT_APP_ROOT!;
const HEADING = process.env.HEADING ?? 'h1';
const MESSAGES = process.env.MESSAGES ?? 'messages';
const EDITED = 'Edited from the editor';

const panel = await openPanel(root);
const { page, frame } = panel;
const wait = (ms: number) => page.waitForTimeout(ms);
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${PREFIX}-${name}.png`) });
const file = (locale: string) => readFileSync(join(root, MESSAGES, `${locale}.json`), 'utf8');
const heading = () => frame.locator(HEADING).first().innerText();

await wait(4000);
await page.locator('[data-testid=locale-switch]').waitFor({ timeout: 60000 });
console.log('locales', await page.locator('[data-testid=locale-switch]').click().then(() => page.locator('[data-testid=locale-item]').allInnerTexts()));
console.log('active', await page.locator('[data-testid=locale-current]').innerText());
await page.keyboard.press('Escape');
await shot('01-switcher');

await page.locator('[data-testid=locale-switch]').click();
await page.locator('[data-testid=locale-item][data-locale=it]').click();
await wait(5000);
console.log('heading after switch to it:', await heading());
assert.notEqual(await heading(), '');
await shot('02-italian');

const box = await frame.locator(HEADING).first().boundingBox();
const frameBox = (await page.locator('[data-testid=app-frame]').boundingBox())!;
await page.mouse.click(box!.x + 6, box!.y + 6);
await page.locator('[data-testid=translation]').waitFor({ timeout: 20000 });
console.log('right bar:', await page.locator('[data-testid=translation-where]').innerText());
await shot('03-right-bar');

await page.mouse.dblclick(box!.x + 6, box!.y + 6);
await wait(800);
await page.keyboard.press('ControlOrMeta+a');
await page.keyboard.type(EDITED);
await page.keyboard.press('Escape');
await wait(300);
await page.mouse.click(frameBox.x + 4, frameBox.y + frameBox.height - 4);
await wait(4000);
console.log('it file has edit:', file('it').includes(EDITED), '| en file untouched:', !file('en').includes(EDITED));
await shot('04-after-edit');

await page.locator('[data-testid=locale-switch]').click();
await page.locator('[data-testid=locale-item][data-locale=en]').click();
await wait(5000);
console.log('heading in en:', await heading());
await shot('05-english');

const templateAt = frame.locator(process.env.TEMPLATE_SELECTOR ?? 'footer p').first();
const tbox = await templateAt.boundingBox();
await page.mouse.click(tbox!.x + 6, tbox!.y + 6);
await wait(1500);
console.log('template tokens in right bar:', await page.locator('[data-testid=template-token]').allInnerTexts());
await shot('06-template');
const text = page.locator('[data-testid=template-text]').last();
await text.fill(', welcome back to Feega');
await text.blur();
await wait(4000);
console.log('en file template:', file('en').split('\n').filter((l) => l.includes('{name}')));
await shot('07-template-edited');
await panel.close();
