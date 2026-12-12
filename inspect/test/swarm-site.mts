export type Write = (file: string, text: string) => void;

const CSS = `
:global(body){margin:0;font-family:Inter,system-ui,sans-serif;background:#0b1020;color:#e8ecf7}
:global(a){color:inherit;text-decoration:none}
header{display:flex;align-items:center;gap:32px;padding:26px 56px;border-bottom:1px solid #222a44;font-size:22px}
header b{font-size:28px;margin-right:auto}
.cta{background:#ff6a1a;color:#fff;padding:12px 24px;border-radius:12px;border:0;font-size:20px;cursor:pointer}
.hero{padding:56px 56px 36px;font-size:26px}
.hero h1{font-size:64px;margin:0 0 20px;letter-spacing:-3px}
.cards{display:flex;gap:28px;padding:0 56px 40px}
.card{flex:1;background:#151c36;border-radius:20px;padding:36px;font-size:24px;height:120px}
.form{display:grid;gap:18px;max-width:560px;padding:0 56px}
.form input,.form textarea{padding:16px;border-radius:12px;border:1px solid #2c3558;background:#151c36;color:#fff;font-size:20px;font-family:inherit}
.msg{padding:0 56px;font-size:22px;margin-top:40px}
.bad{color:#ff9a55}
.ok{color:#7fa2ff}
@media (max-width:600px){
  header{flex-wrap:wrap;gap:10px 20px;padding:18px;font-size:16px}
  header b{width:100%;font-size:22px}
  .hero{padding:44px 18px}
  .hero h1{font-size:40px}
  .cards{flex-direction:column;padding:0 18px 40px}
  .form,.msg{padding:0 18px}
  .gap{height:520px}
  .msg{margin-top:0}
}
`;
const NAV = `<header><b>Northwind</b><a href="/pricing">Pricing</a><a href="/about">About</a><a href="/contact">Contact</a><a class="cta" href="/signup">Start free</a></header>`;
const page = (body: string) => `${NAV}\n${body}\n<style>${CSS}</style>`;
export const writeSite = (write: Write) => {
write('src/routes/+layout.svelte', `<script>\n  let { children } = $props();\n</script>\n{@render children()}`);
write('src/routes/+page.svelte', page(`<section class="hero"><h1>Launch in an afternoon</h1><p>Plan, ship and grow from one place.</p></section><div class="cards"><div class="card">Plan</div><div class="card">Ship</div><div class="card">Grow</div></div>`));
write('src/routes/pricing/+page.svelte', page(`<section class="hero"><h1>One plan</h1><p>For every team.</p></section><div class="gap" style="height:120px"></div><div class="cards"><div class="card">Starter · 12 a month</div><div class="card">Team · 39 a month</div></div><div style="padding:0 56px 40px"><a class="cta" href="/signup">Start free</a></div>`));
write('src/routes/about/+page.svelte', page(`<section class="hero"><h1>About us</h1><p>We build calm software.</p></section><div class="cards"><div class="card">Founded 2021</div><div class="card">Remote first</div></div>`));
write('src/routes/contact/+page.svelte', `<script>\n  let failed = $state(false);\n</script>\n` + page(`<section class="hero"><h1>Say hello</h1></section><form class="form" onsubmit={(e) => { e.preventDefault(); failed = true; }}><input name="name" placeholder="Name" /><input name="email" placeholder="Email" /><textarea name="message" placeholder="Message" rows="4"></textarea><button class="cta" type="submit">Send message</button></form><div class="gap" style="height:60px"></div>{#if failed}<p class="msg bad">Something went wrong. Try again later.</p>{/if}<div style="height:60px"></div>`));
write('src/routes/signup/+page.svelte', `<script>\n  let value = $state('');\n  let result = $state('');\n  const send = (e) => { e.preventDefault(); result = value.includes('@') ? 'ok' : 'bad'; };\n</script>\n` + page(`<section class="hero"><h1>Start free</h1></section><form class="form" onsubmit={send}><input name="email" placeholder="Email" bind:value /><button class="cta" type="submit">Create account</button></form><div class="gap" style="height:50px"></div>{#if result === 'ok'}<p class="msg ok">You are in. Check your inbox.</p>{/if}{#if result === 'bad'}<p class="msg bad">Use a valid email address.</p>{/if}<div style="height:80px"></div>`));
};

const FLOW_NAV = `<header><b>Northwind</b><a href="/pricing">Pricing</a><a href="/docs">Docs</a><a href="/about">About</a><a href="/contact">Contact</a><a class="cta" href="/signup">Start free</a></header>`;
const flowPage = (body: string) => `${FLOW_NAV}\n${body}\n<style>${CSS}</style>`;
const step = (n: number, next: string, label: string) => `<section class="hero"><h1>Step ${n} of 3</h1><p>${['Name your workspace', 'Invite your team', 'Pick a first project'][n - 1]}.</p></section><div class="cards"><div class="card">Workspace</div><div class="card">Team</div></div><div style="padding:0 56px 40px"><a class="cta" href="${next}">${label}</a></div>`;

export const writeFlowSite = (write: Write) => {
  write('src/routes/+layout.svelte', `<script>\n  let { children } = $props();\n</script>\n{@render children()}`);
  write('src/routes/+page.svelte', flowPage(`<section class="hero"><h1>Launch in an afternoon</h1><p>Plan, ship and grow from one place.</p></section><div class="cards"><div class="card">Plan</div><div class="card">Ship</div><div class="card">Grow</div></div>`));
  write('src/routes/pricing/+page.svelte', flowPage(`<section class="hero"><h1>One plan</h1><p>For every team.</p></section><div class="cards"><div class="card">Starter · 12 a month</div><div class="card">Team · 39 a month</div></div><div style="padding:0 56px 40px;display:flex;gap:24px"><a class="cta" href="/signup">Start free</a><a href="/docs">How billing works</a></div>`));
  write('src/routes/docs/+page.svelte', flowPage(`<section class="hero"><h1>Docs</h1><p>Guides for every plan.</p></section><div class="cards"><div class="card">Getting started</div><div class="card">Billing</div></div><div style="padding:0 56px 40px;display:flex;gap:24px"><a href="/pricing">See the plans</a><a href="/contact">Ask us</a></div>`));
  write('src/routes/about/+page.svelte', flowPage(`<section class="hero"><h1>About us</h1><p>We build calm software.</p></section><div class="cards"><div class="card">Founded 2021</div><div class="card">Remote first</div></div><div style="padding:0 56px 40px;display:flex;gap:24px"><a href="/docs">Read the docs</a><a href="/contact">Talk to us</a></div>`));
  write('src/routes/contact/+page.svelte', `<script>\n  let failed = $state(false);\n</script>\n` + flowPage(`<section class="hero"><h1>Say hello</h1></section><form class="form" onsubmit={(e) => { e.preventDefault(); failed = true; }}><input name="name" placeholder="Name" /><input name="email" placeholder="Email" /><textarea name="message" placeholder="Message" rows="4"></textarea><button class="cta" type="submit">Send message</button></form><div class="gap" style="height:60px"></div>{#if failed}<p class="msg bad">Something went wrong. Try again later.</p>{/if}<div style="height:60px"></div>`));
  write('src/routes/signup/+page.svelte', `<script>\n  import { goto } from '$app/navigation';\n  let value = $state('');\n  let bad = $state(false);\n  const send = (e) => { e.preventDefault(); if (value.includes('@')) { goto('/onboarding/1'); } else { bad = true; } };\n</script>\n` + flowPage(`<section class="hero"><h1>Start free</h1></section><form class="form" onsubmit={send}><input name="email" placeholder="Email" bind:value /><button class="cta" type="submit">Create account</button></form><div class="gap" style="height:50px"></div>{#if bad}<p class="msg bad">Use a valid email address.</p>{/if}<div style="height:80px"></div>`));
  write('src/routes/onboarding/1/+page.svelte', flowPage(step(1, '/onboarding/2', 'Next')));
  write('src/routes/onboarding/2/+page.svelte', flowPage(step(2, '/onboarding/3', 'Next')));
  write('src/routes/onboarding/3/+page.svelte', flowPage(step(3, '/dashboard', 'Finish')));
  write('src/routes/dashboard/+page.svelte', flowPage(`<section class="hero"><h1>Welcome aboard</h1><p>Your workspace is ready.</p></section><div class="cards"><div class="card">First project</div><div class="card">Invite sent</div></div>`));
};
