import { cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 3000;
const root = mkdtempSync(join(tmpdir(), 'flows-real-'));
cpSync(SITE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
const write = (file: string, text: string) => (mkdirSync(dirname(join(root, file)), { recursive: true }), writeFileSync(join(root, file), text));

const CSS = `
:global(body){margin:0;font-family:Inter,system-ui,sans-serif;background:#0b1020;color:#e8ecf7}
:global(a){color:inherit;text-decoration:none}
header{display:flex;align-items:center;gap:32px;padding:28px 64px;border-bottom:1px solid #222a44;font-size:22px}
header b{font-size:28px;margin-right:auto}
.cta{background:#ff6a1a;color:#fff;padding:12px 24px;border-radius:12px;border:0;font-size:20px}
.hero{padding:120px 64px;font-size:30px}
.hero h1{font-size:96px;margin:0 0 24px;letter-spacing:-3px}
.cards{display:flex;gap:32px;padding:0 64px}
.card{flex:1;background:#151c36;border-radius:20px;padding:36px;font-size:24px;height:200px}
`;
write('src/routes/+layout.svelte', `<script>\n  let { children } = $props();\n</script>\n<header><b>Northwind</b><a href="/pricing">Pricing</a><a href="/about">About</a><a href="/menu">Menu</a><a class="cta" href="/signup">Start free</a></header>\n{@render children()}\n<style>${CSS}</style>`);
write('src/routes/+page.svelte', `<section class="hero"><h1>Launch in an afternoon</h1><p>Plan, ship and grow from one place.</p></section><div class="cards"><div class="card">Plan</div><div class="card">Ship</div><div class="card">Grow</div></div><style>${CSS}</style>`);
write('src/routes/pricing/+page.svelte', `<section class="hero"><h1>One plan</h1><p>For every team.</p></section><div class="cards"><div class="card">Starter</div><div class="card">Team</div></div><style>${CSS}</style>`);
write('src/routes/about/+page.svelte', `<section class="hero"><h1>About us</h1><p>We build calm software.</p></section><style>${CSS}</style>`);
write('src/routes/signup/+page.svelte', `<section class="hero"><h1>Start free</h1><p>No card needed.</p></section><style>${CSS}</style>`);
write('src/routes/api/items/+server.ts', "import { json } from '@sveltejs/kit';\nexport const GET = () => json(['Roadmap', 'Changelog', 'Billing']);");
write('src/routes/+error.svelte', '<section style="padding:120px 64px;color:#fff"><h1>Nothing here</h1></section>');
write('src/routes/menu/+page.svelte', `<script>
  import { browser } from '$app/environment';
  let open = $state(false);
  let dlg;
  const items = browser ? fetch('/api/items').then((r) => (r.ok ? r.json() : Promise.reject(new Error('failed')))) : new Promise(() => {});
</script>
<section class="hero"><h1>Workspace</h1>
  <div style="position:relative;display:inline-block">
    <button class="cta" type="button" aria-haspopup="true" aria-expanded={open} onclick={() => (open = !open)}>Products</button>
    {#if open}<ul class="drop"><li>Roadmap</li><li>Changelog</li><li>Billing</li></ul>{/if}
  </div>
  <button class="cta" type="button" aria-haspopup="dialog" aria-controls="dlg" onclick={() => dlg.showModal()}>Invite team</button>
</section>
<dialog id="dlg" bind:this={dlg}><h2>Invite your team</h2><button class="cta" type="button" onclick={() => dlg.close()}>Close</button></dialog>
<div class="cards">{#await items}<div class="card">Loading your items</div>{:then list}{#if list.length === 0}<div class="card">Nothing yet. Add your first item.</div>{:else}{#each list as item}<div class="card">{item}</div>{/each}{/if}{:catch e}<div class="card" style="background:#4a1620">Could not load. Try again.</div>{/await}</div>
<style>${CSS}.drop{position:absolute;top:64px;left:0;margin:0;padding:12px;list-style:none;background:#151c36;border-radius:14px;width:260px;font-size:22px}.drop li{padding:10px}dialog{border:0;border-radius:20px;padding:48px;background:#151c36;color:#fff;font-size:24px}</style>`);

const { page } = await openPanel(root, DARK);
const shotOf = async (name: string, selector: string) => {
  await page.waitForTimeout(800);
  const box = (await page.locator(selector).first().boundingBox())!;
  await page.screenshot({ path: join(SHOTS, `${name}.png`), clip: { x: Math.max(box.x - 80, 0), y: Math.max(box.y - 60, 0), width: Math.min(box.width + 160, 2000), height: Math.min(box.height + 120, 1000) } });
};
await page.setViewportSize({ width: 1600, height: 1000 });
await page.locator('[data-testid=pages-tab]').click();
await page.locator('[data-testid=view-pages-canvas]').click();
await page.locator('[data-testid=pages-canvas]').waitFor();
await page.waitForTimeout(SETTLE_MS);
await page.waitForFunction(() => [...document.querySelectorAll('[data-testid=canvas-frame]')].filter((f) => f.querySelector('.manual') === null).every((f) => f.getAttribute('data-snap') === 'true'), undefined, { timeout: 90_000 });
const chip = page.locator('[data-testid=canvas-row]', { hasText: '/menu' }).locator('[data-testid=canvas-chip]');
await page.waitForFunction(() => [...document.querySelectorAll('[data-testid=canvas-row]')].some((r) => r.textContent?.includes('/menu') && /\d+ states/.test(r.textContent)), undefined, { timeout: 90_000 });

await page.locator('[data-testid=canvas-fit]').click();
await page.waitForTimeout(800);
const percent = async () => parseInt(await page.locator('[data-testid=canvas-percent]').innerText());
const home = (await page.locator('[data-testid=canvas-frame][data-key="/::desktop"]').boundingBox())!;
const pricing = (await page.locator('[data-testid=canvas-frame][data-key="/pricing::desktop"]').boundingBox())!;
await page.mouse.move((home.x + home.width + pricing.x) / 2, home.y + home.height / 2);
await page.keyboard.down('Control');
for (let i = 0; i < 80 && (await percent()) < 40; i++) {
  await page.mouse.wheel(0, -15);
  await page.waitForTimeout(50);
}
await page.keyboard.up('Control');
await page.mouse.wheel(-700, -120);
await shotOf('13-element-arrows-real', '[data-testid=pages-canvas]');

await page.locator('[data-testid=canvas-fit]').click();
await chip.click();
for (const kind of ['loading', 'error', 'empty']) {
  await page.waitForFunction((key) => document.querySelector(`[data-testid=canvas-frame][data-key="${key}"]`)?.getAttribute('data-snap') === 'true', `/menu::state:${kind}`, { timeout: 120_000 });
}
await page.waitForFunction(() => [...document.querySelectorAll('[data-testid=canvas-frame][data-key^="/menu::branch:"]')].length >= 2 && [...document.querySelectorAll('[data-testid=canvas-frame][data-key^="/menu::branch:"]')].every((f) => f.getAttribute('data-snap') === 'true'), undefined, { timeout: 120_000 });
await page.waitForTimeout(1200);
await shotOf('12-zoom-opened', '[data-testid=pages-canvas]');
await page.screenshot({ path: join(SHOTS, '11-states-real.png') });
process.exit(0);
