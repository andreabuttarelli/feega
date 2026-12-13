import { describe, expect, it } from 'vitest';
import { buildPage } from './page';
import { RULES, type Rule } from './rules';

type Case = { readonly id: string; readonly yes: readonly string[]; readonly no: readonly string[] };

const sizes = (n: number) => `<style>${Array.from({ length: n }, (_, i) => `.s${i}{font-size:${10 + i * 2}px}`).join('')}</style>`;
const radii = (values: readonly number[]) => `<style>${values.map((v, i) => `.r${i}{border-radius:${v}px}`).join('')}</style>`;
const colors = (hexes: readonly string[]) => `<style>${hexes.map((h, i) => `.c${i}{color:${h}}`).join('')}</style>`;
const NINE = ['#ff0000', '#00ff00', '#0000ff', '#ffff00', '#ff00ff', '#00ffff', '#ff8000', '#8000ff', '#00ff80', '#80ff00'];
const HEX_HEAVY = `<style>${Array.from({ length: 14 }, (_, i) => `.h${i}{color:#${(i * 16 + 20).toString(16).padStart(2, '0')}3344}`).join('')}</style>`;

const CASES: readonly Case[] = [
  { id: 'em-dash', yes: ['<h1>Ship fast — stay sharp</h1>', '<p>Fast — and simple.</p><p>Built — for you.</p>'], no: ['<p>Fast and simple.</p>', '<p>One — only one.</p>'] },
  { id: 'curly-quotes', yes: ['<p>It’s “great”</p><p>Don\'t stop</p>'], no: ['<p>It’s “great”</p><p>Fine</p>', '<p>It\'s "great"</p>'] },
  { id: 'decor-arrows', yes: ['<a class="btn">Get started →</a><a class="btn">Learn more →</a><p>✨ new ↗</p>'], no: ['<a class="btn">Get started</a>', '<p>One → only</p>'] },
  {
    id: 'stock-words',
    yes: ['<p>Unlock seamless, robust workflows. Elevate your team and delve deeper.</p>'],
    no: ['<p>Edit text in your running app.</p>', '<p>Unlock the door with the key.</p>']
  },
  {
    id: 'not-x-but-y',
    yes: ["<p>It's not a template. It's a system.</p>", '<p>Not just fast, but reliable.</p>', '<p>Not a tool. A teammate.</p>'],
    no: ['<p>It is not available in Italy.</p>', '<p>Edit text, spacing and colour.</p>']
  },
  {
    id: 'title-case-headings',
    yes: ['<h2>Build Faster With Smart Tools</h2><h2>Ship Your Next Big Idea</h2><h3>Our Core Values Matter</h3>'],
    no: ['<h2>Build faster with smart tools</h2><h2>Ship your next idea</h2>', '<h2>Pricing</h2><h2>FAQ</h2>']
  },
  { id: 'emoji-bullets', yes: ['<ul><li>🚀 Fast</li><li>⚡ Light</li></ul>'], no: ['<ul><li>Fast</li><li>Light</li></ul>'] },
  { id: 'emoji-in-copy', yes: ['<h2>Why Feega 🎯</h2>', '<button>Go 🚀</button>'], no: ['<h2>Why Feega</h2><p>© 2026 Feega</p>'] },
  {
    id: 'placeholder-copy',
    yes: ['<p>Lorem ipsum dolor sit amet</p>', '<p>John Doe, CEO at Acme Inc.</p>'],
    no: ['<p>Andrea Buttarelli, founder</p>']
  },
  {
    id: 'generic-ctas',
    yes: ['<a class="btn">Get Started</a><button>Learn more</button><button>Sign up</button>'],
    no: ['<button>Download Feega</button><button>Read the docs</button>', '<button>Get started</button>']
  },
  { id: 'throat-clearing', yes: ["<p>Welcome to our platform! We're excited to have you.</p>", "<p>In today's fast-paced world, apps matter.</p>"], no: ['<p>Edit your app in place.</p>'] },
  { id: 'colon-headlines', yes: ['<h2>Speed: done right</h2><h2>Design: reimagined</h2><h3>Code: simplified</h3>'], no: ['<h2>Speed done right</h2><h2>Note: one</h2>'] },
  { id: 'ai-label', yes: ['<p>AI-powered analytics</p><p>Powered by AI insights</p>'], no: ['<p>Runs on your own agent</p>'] },
  { id: 'ellipsis-labels', yes: ['<h2>Discover more…</h2>'], no: ['<button>Loading…</button>', '<p>Fine</p>'] },

  {
    id: 'purple-gradient',
    yes: ['<style>.hero{background:linear-gradient(135deg,#6366f1,#8b5cf6)}</style><div class="hero">x</div>', '<div class="bg-gradient-to-r from-indigo-500 to-purple-600">x</div>'],
    no: ['<style>.hero{background:linear-gradient(#ff5100,#ff8a3d)}</style>', '<style>.hero{background:linear-gradient(#004dff,#00a0ff)}</style>']
  },
  {
    id: 'indigo-primary',
    yes: ['<style>.btn{background:#4f46e5}</style>', '<button class="bg-indigo-600">a</button><a class="text-indigo-500">b</a>'],
    no: ['<style>.btn{background:#ff5100}</style>', '<button class="bg-indigo-600">a</button>']
  },
  {
    id: 'gradient-text',
    yes: ['<style>.t{background:linear-gradient(90deg,red,blue);-webkit-background-clip:text}</style><h1 class="t">x</h1>', '<h1 class="bg-clip-text text-transparent">x</h1>'],
    no: ['<style>.t{background:linear-gradient(90deg,red,blue)}</style><h1 class="t">x</h1>']
  },
  {
    id: 'glassmorphism',
    yes: ['<style>.a{backdrop-filter:blur(12px)}.b{backdrop-filter:blur(8px)}.c{-webkit-backdrop-filter:blur(4px)}</style>', '<div class="backdrop-blur-md"></div><div class="backdrop-blur-lg"></div><div class="backdrop-blur"></div>'],
    no: ['<style>.a{backdrop-filter:blur(12px)}</style>']
  },
  {
    id: 'glow-blobs',
    yes: ['<style>.blob{filter:blur(80px)}.b2{filter:blur(100px)}</style>', '<div class="blur-3xl"></div><div class="blur-3xl"></div>'],
    no: ['<style>.x{filter:blur(2px)}</style>', '<div class="blur-3xl"></div>']
  },
  {
    id: 'centred-everything',
    yes: ['<div class="text-center"><h1>AA</h1><p>BB</p><p>CC</p><h2>DD</h2><p>EE</p><p>FF</p></div>', '<style>.mid{text-align:center}</style><div class="mid"><h1>AA</h1><p>BB</p><p>CC</p><h2>DD</h2><p>EE</p><p>FF</p></div>'],
    no: ['<h1>AA</h1><p>BB</p><p>CC</p><h2>DD</h2><p>EE</p><p>FF</p>', '<div class="text-center"><h1>AA</h1></div><p>BB</p><p>CC</p><h2>DD</h2><p>EE</p><p>FF</p>']
  },
  {
    id: 'nested-cards',
    yes: ['<div class="card"><div class="card">x</div></div>', '<div class="rounded-xl shadow-lg p-6"><div class="rounded-lg border p-4">x</div></div>'],
    no: ['<div class="card"><p>x</p></div><div class="card"><p>y</p></div>']
  },
  {
    id: 'icon-feature-grid',
    yes: ['<div class="grid"><div><svg></svg><h3>Fast</h3><p>Quick</p></div><div><svg></svg><h3>Safe</h3><p>Secure</p></div><div><svg></svg><h3>Smart</h3><p>Clever</p></div></div>'],
    no: ['<div><div><svg></svg><h3>Fast</h3><p>Quick</p></div><div><svg></svg><h3>Safe</h3><p>Secure</p></div></div>', '<div><div><h3>Fast</h3><p>Quick</p></div><div><h3>Safe</h3><p>Secure</p></div><div><h3>Smart</h3><p>Clever</p></div></div>']
  },
  {
    id: 'fake-logo-wall',
    yes: ['<section><p>Trusted by</p><div><img alt="Acme"><img alt="Globex"><img alt="Initech"><img alt="Hooli"></div></section>'],
    no: ['<section><p>Trusted by</p><div><img alt="Stripe"><img alt="Vercel"><img alt="Linear"><img alt="Notion"></div></section>', '<div><img alt="Acme"><img alt="Globex"><img alt="Initech"></div>']
  },
  {
    id: 'pill-badge-hero',
    yes: ['<section><span class="rounded-full px-3 py-1">New: AI is here</span><h1>Big</h1></section>', '<div class="badge">Now in beta</div><h1>Big</h1>'],
    no: ['<h1>Big</h1><span class="badge">x</span>', '<p>text</p><h1>Big</h1>']
  },

  { id: 'too-many-colors', yes: [colors(NINE)], no: [colors(NINE.slice(0, 3)), '<style>.a{color:#111;background:#fff;border:1px solid #888}</style>'] },
  { id: 'too-many-sizes', yes: [sizes(9)], no: [sizes(4)] },
  { id: 'too-many-radii', yes: [radii([2, 4, 6, 8, 12])], no: [radii([4, 8]), '<style>.pill{border-radius:999px}.z{border-radius:0}</style>'] },
  {
    id: 'overused-font',
    yes: ['<style>body{font-family:Inter,sans-serif}</style>', '<style>h1{font-family:Poppins}body{font-family:Inter}</style>', '<style>body{font-family:system-ui,sans-serif}</style>'],
    no: ["<style>body{font-family:'BDO Grotesk',sans-serif}</style>", '<p>no font declared</p>']
  },
  { id: 'hardcoded-colors', yes: [HEX_HEAVY], no: [`${HEX_HEAVY}<style>:root{--ink:#111}.a{color:var(--ink)}</style>`, colors(['#112233'])] }
];

const rule = (id: string): Rule => {
  const found = RULES.find((r) => r.id === id);
  if (!found) {
    throw new Error(`no rule ${id}`);
  }

  return found;
};

const fires = (id: string, html: string) => rule(id).detect(buildPage(html)).length > 0;

describe('every rule', () => {
  it('has a case here, and no case here is orphaned', () => {
    expect(CASES.map((c) => c.id).sort()).toEqual(RULES.map((r) => r.id).sort());
  });

  it('carries the catalogue id, a reason, a fix and a source', () => {
    for (const r of RULES) {
      expect(r.catalog, r.id).toMatch(/^[A-Z]+\d+/);
      expect(r.why.length, r.id).toBeGreaterThan(20);
      expect(r.fix.length, r.id).toBeGreaterThan(10);
      expect(r.sources.length, r.id).toBeGreaterThan(0);
    }
  });
});

describe.each(CASES)('$id', ({ id, yes, no }) => {
  it.each(yes.map((html, i) => [i, html]))('fires on slop %s', (_, html) => {
    expect(fires(id, html as string)).toBe(true);
  });

  it.each(no.map((html, i) => [i, html]))('stays quiet on clean %s', (_, html) => {
    expect(fires(id, html as string)).toBe(false);
  });
});
