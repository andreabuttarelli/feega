import { FixtureTransport } from '../src/transport/fixture';
import { Look, pageUrl } from '../src/transport/fixture-pages';
import { CardKind, ItemKind, ProposalState, ToolState, type Item, type Proposal, type Subagent, type Thread, type Unsubscribe } from '../src/transport/types';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const NOW = Date.now();

const SKETCH = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200" viewBox="0 0 900 1200"><defs><linearGradient id="p" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e9e3d6"/><stop offset="1" stop-color="#cfc7b6"/></linearGradient></defs><rect width="900" height="1200" fill="url(#p)"/><g fill="none" stroke="#1d2433" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><rect x="110" y="150" width="680" height="900" rx="26"/><path d="M170 340h480"/><path d="M170 400h400"/><rect x="170" y="520" width="260" height="90" rx="45"/><path d="M170 760h560"/><path d="M170 860h560"/><path d="M170 960h380"/></g><rect x="176" y="526" width="248" height="78" rx="39" fill="#e8420a" opacity=".85"/><text x="228" y="580" font-family="Marker Felt, Comic Sans MS, sans-serif" font-size="44" fill="#fff">install</text><text x="170" y="250" font-family="Marker Felt, Comic Sans MS, sans-serif" font-size="56" fill="#1d2433">say it in one line</text></svg>`;

const SKETCH_URI = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(SKETCH)}`;

const THREADS: Thread[] = [
  { id: 'mac|hero', agent: 'Claude Code', title: 'Rewrite the hero', last: 'Two files changed. Take a look.', updatedAt: NOW - 2 * MINUTE_MS, running: false, project: 'feega-site' },
  { id: 'mac|checkout', agent: 'Codex', title: 'Checkout in one step', last: 'Two proposals are waiting for you.', updatedAt: NOW - 9 * MINUTE_MS, running: false, project: 'shop' },
  { id: 'mac|sketch', agent: 'Claude Code', title: 'Match the sketch', last: 'Done. Take a look at the page.', updatedAt: NOW - 24 * MINUTE_MS, running: false, project: 'feega-site' },
  { id: 'mac|contrast', agent: 'Gemini', title: 'Contrast pass', last: 'Fixed 9 low contrast labels.', updatedAt: NOW - 3 * HOUR_MS, running: false, project: 'shop' },
  { id: 'mac|seo', agent: 'Claude Code', title: 'Add titles to every page', last: 'Eleven pages have a title now.', updatedAt: NOW - 8 * HOUR_MS, running: false, project: 'atlas-docs' },
  { id: 'mac|footer', agent: 'Codex', title: 'Tidy the footer links', last: 'Merged the two link lists into one.', updatedAt: NOW - 20 * HOUR_MS, running: false, project: 'journal' },
  { id: 'mac|grid', agent: 'Designer', title: 'Check the page grid', last: 'Looks level at 375 and 1280.', updatedAt: NOW - 5 * HOUR_MS, running: false, project: 'feega-site' }
];

const CSS_BEFORE = '.hero h1 {\n  font-size: 40px;\n}';
const CSS_AFTER = '.hero h1 {\n  font-size: 56px;\n  letter-spacing: -0.04em;\n}';
const COPY_BEFORE = '<h1>Design tools for teams</h1>\n<a href="/start">Learn more</a>';
const COPY_AFTER = '<h1>Design in your codebase</h1>\n<a href="/install">Install the extension</a>';

const HERO_PREVIEW = { id: 'pv-hero', title: 'Home', route: '/', url: pageUrl(Look.HeroAfter) };

const HISTORY: Record<string, Item[]> = {
  'mac|hero': [
    { kind: ItemKind.User, text: 'The hero says nothing. Say what it does.' },
    { kind: ItemKind.Agent, text: 'I changed the headline and pointed the button at the install.' },
    { kind: ItemKind.Tool, tool: { id: 'h1', title: 'Edit Hero.tsx', state: ToolState.Done, kind: 'edit', diffs: [{ path: 'src/components/Hero.tsx', before: COPY_BEFORE, after: COPY_AFTER }, { path: 'src/styles/hero.css', before: CSS_BEFORE, after: CSS_AFTER }], command: null, parent: null } },
    { kind: ItemKind.Agent, text: 'Two files changed. Take a look.' },
    { kind: ItemKind.Preview, preview: HERO_PREVIEW }
  ],
  'mac|sketch': [
    { kind: ItemKind.User, text: 'Make the home page look like this sketch.', images: [{ uri: SKETCH_URI }] },
    { kind: ItemKind.Agent, text: 'Got it. One line on top, then a single install button.' },
    { kind: ItemKind.Tool, tool: { id: 's1', title: 'Edit Hero.tsx', state: ToolState.Done, kind: 'other', diffs: [], command: null, parent: null } },
    { kind: ItemKind.Agent, text: 'Done. Take a look at the page.' },
    { kind: ItemKind.Preview, preview: HERO_PREVIEW }
  ]
};

const PROPOSALS: Proposal[] = [
  {
    id: 'p-hero',
    kind: CardKind.Proposal,
    chat: null,
    files: 2,
    added: 9,
    removed: 6,
    agent: 'Claude Code',
    title: 'Say what it does in the first line',
    route: '/',
    summary: 'Swaps the generic headline for "Design in your codebase" and points the button at the install.',
    paths: ['src/components/Hero.tsx', 'src/routes/index.tsx'],
    pr: null,
    note: null,
    state: ProposalState.Ready,
    beforeUrl: pageUrl(Look.HeroBefore),
    afterUrl: pageUrl(Look.HeroAfter),
    project: 'feega-site'
  }
];

export class DemoTransport extends FixtureTransport {
  async listThreads(): Promise<Thread[]> {
    return THREADS;
  }

  async history(threadId: string): Promise<Item[]> {
    return HISTORY[threadId] ?? [];
  }

  subagents(onChange: (rows: Subagent[]) => void): Unsubscribe {
    onChange([]);

    return () => undefined;
  }

  async proposals(): Promise<Proposal[]> {
    return PROPOSALS;
  }
}
