import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 3000;
const SNAP_TIMEOUT_MS = 150_000;
const root = mkdtempSync(join(tmpdir(), 'flows-demo-'));
cpSync(SITE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
const write = (file: string, text: string) => (mkdirSync(dirname(join(root, file)), { recursive: true }), writeFileSync(join(root, file), text));

const BASE = `
:global(body){margin:0;font-family:Inter,system-ui,sans-serif;background:#0b1020;color:#e8ecf7}
:global(a){color:inherit;text-decoration:none}
:global(button){font-family:inherit}
:global(.bar){display:flex;align-items:center;gap:28px;padding:26px 56px;border-bottom:1px solid #222a44;font-size:22px}
:global(.bar b){font-size:28px;margin-right:auto}
:global(.btn){background:#ff6a1a;color:#fff;padding:12px 26px;border-radius:12px;border:0;font-size:20px;cursor:pointer}
:global(.ghost){background:#151c36;color:#e8ecf7}
:global(.panel){background:#151c36;border:1px solid #2a3358;border-radius:16px;box-shadow:0 18px 40px #0008}
`;

const LAYOUT = `<script>\n  let { children } = $props();\n</script>\n{@render children()}\n<style>${BASE}</style>`;
write('src/routes/+layout.svelte', LAYOUT);

write('src/routes/+page.svelte', `<script>
  let docs = $state(false);
  let company = $state(false);
</script>
<header class="bar">
  <b>Northwind</b>
  <ul class="nav">
    <li class="has"><a href="/pricing">Products</a>
      <div class="menu panel"><a href="/pricing">Analytics</a><a href="/pricing">Automations</a><a href="/pricing">Integrations</a></div>
    </li>
    <li onmouseenter={() => (docs = true)} onmouseleave={() => (docs = false)}><a href="/pricing">Resources</a>
      {#if docs}<div class="menu panel shown"><a href="/pricing">Guides</a><a href="/pricing">API reference</a><a href="/pricing">Changelog</a></div>{/if}
    </li>
    <li><button class="plain" type="button" aria-haspopup="true" aria-expanded={company} onclick={() => (company = !company)}>Company</button>
      {#if company}<div class="menu panel shown"><a href="/pricing">About</a><a href="/pricing">Careers</a><a href="/pricing">Press</a></div>{/if}
    </li>
    <li><a href="/pricing">Pricing</a></li>
  </ul>
  <a class="btn" href="/calendar">Start free</a>
</header>
<section class="hero"><h1>Run your whole team from one place</h1><p>Plan, ship and report without the tab soup.</p></section>
<div class="cards"><div class="card">Plan</div><div class="card">Ship</div><div class="card">Report</div></div>
<style>
  :global(.nav){display:flex;gap:36px;list-style:none;margin:0 24px 0 0;padding:0}
  :global(.nav li){position:relative}
  :global(.menu){position:absolute;top:44px;left:-16px;width:260px;padding:14px;display:flex;flex-direction:column;gap:4px;z-index:5}
  :global(.menu a){padding:10px 12px;border-radius:8px;font-size:20px}
  :global(.nav .has .menu){display:none}
  :global(.nav .has:hover .menu){display:flex}
  :global(.plain){background:none;border:0;color:inherit;font-size:22px;padding:0;cursor:pointer}
  .hero{padding:110px 56px 70px;font-size:28px}
  .hero h1{font-size:84px;margin:0 0 20px;letter-spacing:-3px;max-width:1000px}
  .cards{display:flex;gap:28px;padding:0 56px}
  .card{flex:1;background:#151c36;border-radius:20px;padding:36px;font-size:24px;height:190px}
</style>`);

write('src/routes/pricing/+page.svelte', `<header class="bar"><b>Northwind</b><a href="/">Home</a></header><section style="padding:100px 56px"><h1 style="font-size:72px;margin:0">One plan</h1></section>`);
write('src/routes/contacts/+page.svelte', `<header class="bar"><b>Northwind</b><a href="/calendar">Calendar</a></header><section style="padding:100px 56px"><h1 style="font-size:72px;margin:0">Contacts</h1></section>`);

write('src/routes/calendar/+page.svelte', `<script>
  let open = $state(false);
  let dlg;
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
  const events = { Tue: 'Design review', Thu: 'Planning', Fri: 'Demo day' };
  function newEvent() {
    open = false;
    dlg.showModal();
  }
</script>
<header class="bar">
  <b>Calendar</b>
  <span class="month">June 2026</span>
  <div class="addwrap">
    <button class="btn" type="button" aria-haspopup="true" aria-expanded={open} onclick={() => (open = !open)}>Add</button>
    {#if open}
      <div class="menu panel" role="menu">
        <button role="menuitem" type="button" onclick={newEvent}>New event</button>
        <button role="menuitem" type="button" onclick={() => (open = false)}>All-day event</button>
        <a role="menuitem" href="/contacts">New contact</a>
      </div>
    {/if}
  </div>
</header>
<div class="grid">
  {#each days as day}
    <div class="day"><span>{day}</span>{#if events[day]}<em>{events[day]}</em>{/if}</div>
  {/each}
</div>
<dialog bind:this={dlg} class="panel">
  <h2>New event</h2>
  <form method="dialog">
    <label>Title<input name="title" placeholder="Team sync" /></label>
    <label>Date<input name="date" value="June 12" /></label>
    <div class="row"><button class="btn ghost" value="cancel">Cancel</button><button class="btn" value="save">Save event</button></div>
  </form>
</dialog>
<style>
  .month{font-size:24px;color:#98a2c8;margin-right:auto}
  .addwrap{position:relative}
  .menu{position:absolute;top:56px;right:0;width:240px;padding:12px;display:flex;flex-direction:column;gap:4px;z-index:5}
  .menu :global(button),.menu :global(a){background:none;border:0;color:#e8ecf7;text-align:left;padding:12px 14px;border-radius:8px;font-size:20px;cursor:pointer}
  .grid{display:grid;grid-template-columns:repeat(5,1fr);gap:20px;padding:48px 56px}
  .day{background:#151c36;border-radius:16px;height:300px;padding:20px;font-size:22px;display:flex;flex-direction:column;gap:12px}
  .day em{font-style:normal;background:#1f3a8a;border-radius:10px;padding:10px 14px;font-size:20px}
  dialog{width:520px;padding:40px;color:#e8ecf7}
  dialog h2{margin:0 0 24px;font-size:36px}
  label{display:flex;flex-direction:column;gap:8px;font-size:20px;margin-bottom:20px}
  input{background:#0b1020;border:1px solid #2a3358;border-radius:10px;padding:14px;font-size:20px;color:#e8ecf7}
  .row{display:flex;gap:12px;justify-content:flex-end}
  dialog::backdrop{background:#000a}
</style>`);


const { page } = await openPanel(root, DARK);
await page.setViewportSize({ width: 1920, height: 1080 });
const app = page.frameLocator('[data-testid=app-frame]');
await page.waitForTimeout(3000);
await app.getByText('Add').first().waitFor({timeout:30000}).catch(()=>{});
console.log(await page.evaluate(() => [...document.querySelectorAll('[data-testid]')].map((e) => e.getAttribute('data-testid')).filter((v,i,a)=>a.indexOf(v)===i).join(' ')));
await app.locator('a.btn').click();
await page.waitForTimeout(1500);
console.log(await page.evaluate(() => [...document.querySelectorAll('[data-testid=properties] *')].filter((e)=>/INPUT|BUTTON|SELECT|TEXTAREA/.test(e.tagName)).slice(0,60).map((e) => e.tagName+':'+(e.getAttribute('data-testid')||'')+':'+(e.getAttribute('aria-label')||e.getAttribute('title')||e.getAttribute('placeholder')||'')).join('\n')));
await page.screenshot({path:'/tmp/x/props.png'});
process.exit(0);
