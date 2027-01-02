import { applyEvent } from '../src/state/thread';
import { isBrief } from '../src/transport/move-chat';
import { peopleIn } from '../src/transport/chat-people';
import { FixtureTransport } from '../src/transport/fixture';
import { NO_PROJECT, CardKind, EventKind, ItemKind, ProposalState, ToolState, UpgradePhase, type Attach, type ChatSetup, type Pictures, type Item, type Proposal, type Subagent, type Thread, type Unsubscribe } from '../src/transport/types';

const OPENING_MS = 3000;
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const NOW = Date.now();

const origin = (): string => globalThis.location?.origin ?? '';

const pageOf = (file: string, crop = '', zoom = 'width:100%'): string => {
  const html = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;background:#000"><div style="overflow:hidden;${crop}"><img src="${origin()}/pages/${file}" style="display:block;${zoom}"></div>`;

  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
};

const AGENTS_PHONE = { before: pageOf('agents-phone-before.png'), after: pageOf('agents-phone-after.png') };
const FEATURES_PHONE = { before: pageOf('features-phone-before.png'), after: pageOf('features-phone-after.png') };
const AGENTS_DESKTOP = pageOf('agents-desktop-after.png', 'aspect-ratio:1280/800', 'width:160%;margin-left:-30%');
const SKETCH_URI = `${origin()}/pages/sketch.png`;

const THREADS: Thread[] = [
  { id: 'mac|demo-site', agent: 'Claude Code', title: 'Update the home hero', last: 'Updated the headline on site.', updatedAt: NOW - MINUTE_MS / 2, running: false, project: 'site' },
  { id: 'mac|demo-shop', agent: 'Claude Code', title: 'Update the home hero', last: 'Ready to continue in shop.', updatedAt: NOW - MINUTE_MS / 4, running: false, project: 'shop' },
  { id: 'mac|hero', agent: 'Claude Code', title: 'Say it in one line', last: 'Editing the hero', updatedAt: NOW - MINUTE_MS, running: true, project: 'feega-site' },
  { id: 'mac|checkout', agent: 'Codex', title: 'Checkout in one step', last: 'Which payment methods should it show first?', updatedAt: NOW - 4 * MINUTE_MS, running: true, waiting: true, project: 'shop' },
  { id: 'mac|sketch', agent: 'Claude Code', title: 'Match the sketch', last: 'Done. Take a look at the page.', updatedAt: NOW - 24 * MINUTE_MS, running: false, project: 'feega-site' },
  { id: 'mac|contrast', agent: 'Gemini', title: 'Contrast pass', last: 'Fixed 9 low contrast labels.', updatedAt: NOW - 3 * HOUR_MS, running: false, project: 'shop' },
  { id: 'mac|seo', agent: 'Claude Code', title: 'Add titles to every page', last: 'Eleven pages have a title now.', updatedAt: NOW - 5 * HOUR_MS, running: false, project: 'atlas-docs' },
  { id: 'mac|footer', agent: 'Codex', title: 'Tidy the footer links', last: 'Merged the two link lists into one.', updatedAt: NOW - 8 * HOUR_MS, running: false, project: 'journal' },
  { id: 'mac|grid', agent: 'Designer', title: 'Check the page grid', last: 'Looks level at 375 and 1280.', updatedAt: NOW - 20 * HOUR_MS, running: false, project: 'feega-site' },
  { id: 'mac|dark', agent: 'Claude Code', title: 'Add a dark theme', last: 'Colours are variables now.', updatedAt: NOW - 26 * HOUR_MS, running: false, project: 'studio-pages' },
  { id: 'mac|rewrite', agent: 'Claude Code', title: 'Shorter install note', last: 'Trying two versions of the line.', updatedAt: NOW - 12 * MINUTE_MS, running: true, project: 'feega-site' },
  { id: 'mac|pricing', agent: 'Codex', title: 'Rework the pricing page so the three plans line up on small screens and the yearly toggle stays visible', last: 'Both plans now share one card height and the toggle sticks under the header.', updatedAt: NOW - 6 * HOUR_MS, running: false, project: 'shop' },
  { id: 'mac|mail', agent: 'Claude Code', title: 'Fix the unsubscribe link', last: 'Link now works in every client.', updatedAt: NOW - 30 * HOUR_MS, running: false, project: 'mail' },
  { id: 'mac|blog', agent: 'Codex', title: 'Add reading time to posts', last: 'Shown under every title.', updatedAt: NOW - 31 * HOUR_MS, running: false, project: 'blog' },
  { id: 'mac|kit', agent: 'Claude Code', title: 'Split the button variants', last: 'Three files instead of one.', updatedAt: NOW - 32 * HOUR_MS, running: false, project: 'landing-kit' },
  { id: 'mac|api', agent: 'Gemini', title: 'Rename the status field', last: 'Renamed in 14 places.', updatedAt: NOW - 33 * HOUR_MS, running: false, project: 'api' },
  { id: 'mac|forms', agent: 'Gemini', title: 'Label every form field', last: 'Seven fields had no label.', updatedAt: NOW - 30 * HOUR_MS, running: false, project: 'notes-app' }
];

const COPY_BEFORE = '<section class="hero">\n  <h1>one agent for every project</h1>\n  <p>Every project starts with one agent.</p>\n  <p class="note">It reads your code.</p>\n  <code>npx feega</code>\n</section>';
const COPY_AFTER = '<section class="hero">\n  <h1>a team in every project</h1>\n  <p>Every project starts with four agents.</p>\n  <p class="note">Each one knows its teammates.</p>\n  <code>npx feega</code>\n</section>';
const CSS_BEFORE = '.hero h1 {\n  font-size: 40px;\n  line-height: 1.2;\n}\n\n.hero p {\n  margin: 0 0 8px;\n  color: #999;\n}';
const CSS_AFTER = '.hero h1 {\n  font-size: 56px;\n  line-height: 1;\n  letter-spacing: -0.04em;\n}\n\n.hero p {\n  margin: 0 0 16px;\n  color: #bbb;\n}';
const NAV_BEFORE = '<nav>\n  <a href="/start">Learn more</a>\n  <a href="/docs">Docs</a>\n</nav>';
const NAV_AFTER = '<nav>\n  <a href="/install">Install</a>\n  <a href="/docs">Docs</a>\n</nav>';

const PREVIEW = { id: 'pv-agents', title: 'Agents', route: '/agents', url: AGENTS_DESKTOP };

const done = (id: string, title: string) => ({ kind: ItemKind.Tool as const, tool: { id, title, state: ToolState.Done, kind: 'other', diffs: [], command: null, parent: null } });

const HISTORY: Record<string, Item[]> = {
  'mac|demo-site': [
    { kind: ItemKind.User, text: 'Tighten the hero headline on site.' },
    { kind: ItemKind.Agent, text: 'Updated the hero headline to one line.' }
  ],
  'mac|demo-shop': [
    { kind: ItemKind.User, text: 'Match the hero style in shop.' },
    { kind: ItemKind.Agent, text: 'Matched the hero style in shop.' }
  ],
  'mac|contrast': [
    { kind: ItemKind.User, text: 'Some labels are hard to read on the pricing page.' },
    { kind: ItemKind.Agent, text: 'Fixed 9 low contrast labels.' }
  ],
  'mac|hero': [
    { kind: ItemKind.User, text: 'The agents page says nothing about the team. Say it in one line.' },
    { kind: ItemKind.Agent, text: 'I changed the headline, the line under it and the button.' },
    {
      kind: ItemKind.Tool,
      tool: {
        id: 'h1',
        title: 'Edit the hero',
        state: ToolState.Done,
        kind: 'edit',
        diffs: [
          { path: 'src/routes/agents/Hero.svelte', before: COPY_BEFORE, after: COPY_AFTER },
          { path: 'src/routes/agents/hero.css', before: CSS_BEFORE, after: CSS_AFTER },
          { path: 'src/lib/Nav.svelte', before: NAV_BEFORE, after: NAV_AFTER }
        ],
        command: null,
        parent: null
      }
    },
    { kind: ItemKind.Agent, text: 'Three files changed. Take a look.' },
    { kind: ItemKind.Preview, preview: PREVIEW }
  ],
  'mac|rewrite': [
    { kind: ItemKind.User, text: 'Rewrite the hero so it says a team lives in every project.' },
    { kind: ItemKind.Agent, text: 'On it. Starting with the headline and the line under it.' },
    { kind: ItemKind.Tool, tool: { id: 'w1', title: 'Edit the hero', state: ToolState.Running, kind: 'edit', diffs: [], command: null, parent: null } },
    { kind: ItemKind.Preview, preview: PREVIEW }
  ],
  'mac|sketch': [
    { kind: ItemKind.User, text: 'Make the agents page look like this sketch.', images: [{ uri: SKETCH_URI }] },
    { kind: ItemKind.Agent, text: 'Got it. One big line, a short note under it, then the install command.' },
    done('s1', 'Edit the hero'),
    done('s2', 'Edit the styles'),
    { kind: ItemKind.Agent, text: 'Done. Take a look at the page.' },
    { kind: ItemKind.Preview, preview: PREVIEW },
    { kind: ItemKind.User, text: 'Nice. Can the command box sit a bit lower?' },
    done('s3', 'Edit the styles'),
    { kind: ItemKind.Agent, text: 'Moved it down by 24 pixels. Nothing else changed.' }
  ]
};

const proposalOf = (id: string, title: string, summary: string, route: string, pages: { before: string; after: string }, agent: string, project: string, chat: string | null = null): Proposal => ({
  id,
  kind: CardKind.Proposal,
  chat,
  files: 3,
  added: 18,
  removed: 11,
  agent,
  title,
  route,
  summary,
  paths: ['src/routes/agents/Hero.svelte', 'src/routes/agents/hero.css', 'src/lib/Nav.svelte'],
  pr: null,
  note: null,
  state: ProposalState.Ready,
  beforeUrl: pages.before,
  afterUrl: pages.after,
  project
});

const comparing = (): boolean => new URLSearchParams(globalThis.location?.search ?? '').get('view') === 'compare';

const QUESTION = 'I wrote two headlines for the pricing page.\n\n- **Short:** One price, every project\n- **Clear:** Pay once a month for all your projects\n\nI would pick **Short**: it fits one line on a phone.';

const PROPOSALS: Proposal[] = [
  { ...proposalOf('note:launch', 'Which headline goes live?', QUESTION, '', AGENTS_PHONE, 'Claude Code', 'feega-site', 'mac|sketch'), kind: CardKind.Note, note: QUESTION, answers: ['Use the short one', 'Use the clear one', 'Write two more'] },
  proposalOf('p1', 'Say there is a team in the first line', 'A team in every project, in one line.', '/agents', AGENTS_PHONE, 'Claude Code', 'feega-site', 'mac|sketch'),
  proposalOf('p2', 'Name what Feega does besides editing', 'The headline now says what the page covers.', '/features', FEATURES_PHONE, 'Codex', 'feega-site', 'mac|sketch'),
  proposalOf('p3', 'Shorter title on the agents page', 'Cuts the title to one line on phones.', '/docs', AGENTS_PHONE, 'Gemini', 'shop'),
  proposalOf('p4', 'Lead the features page with the team', 'Moves the team line above the list.', '/blog', FEATURES_PHONE, 'Claude Code', 'atlas-docs'),
  proposalOf('p5', 'One line on top of the agents page', 'Removes the second paragraph.', '/community', AGENTS_PHONE, 'Designer', 'journal')
];

const waitingAsked = (): number | null => {
  const asked = new URLSearchParams(globalThis.location?.search ?? '').get('waiting');

  return asked === null ? null : Number(asked);
};

const withWaiting = (threads: Thread[]): Thread[] => {
  const count = waitingAsked();

  return count === null ? threads : threads.map((thread, at) => ({ ...thread, waiting: at < count }));
};

const refusing = (): boolean => new URLSearchParams(globalThis.location?.search ?? '').get('refuse') === '1';

export class DemoTransport extends FixtureTransport {
  private created = new Map<string, Thread>();
  private nextId = 1;
  private told = new Map<string, Item[]>();

  async listThreads(): Promise<Thread[]> {
    return peopleIn([...this.created.values(), ...withWaiting(THREADS)].map((thread, at) => ({ ...thread, cwd: thread.project, createdAt: at })));
  }

  async history(threadId: string): Promise<Item[]> {
    return this.told.get(threadId) ?? HISTORY[threadId] ?? [];
  }

  async start(text: string, target?: { provider: string; slug?: string; project?: string }, attach?: Attach): Promise<string> {
    const project = target?.project === NO_PROJECT ? '' : (target?.project ?? 'site');
    if (isBrief(text)) {
      await new Promise((resolve) => setTimeout(resolve, OPENING_MS));
      if (refusing()) {
        throw new Error('offline');
      }
    }
    const id = `mac|demo-${project}-${this.nextId}`;
    this.nextId += 1;
    this.created.set(id, { id, agent: target?.provider ?? 'claude', title: text.slice(0, 40), last: text, updatedAt: Date.now(), running: false, project });
    this.told.set(id, [{ kind: ItemKind.User, text, ...(attach?.mid && { mids: [attach.mid] }) }]);
    this.watch(id, (event) => event.kind !== EventKind.Said && void this.told.set(id, applyEvent(this.told.get(id) ?? [], event)));
    await this.send(id, text);

    return id;
  }

  async proposals(): Promise<Proposal[]> {
    const rows = this.stated(PROPOSALS);
    const shown = waitingAsked() === null ? rows : rows.map((each) => ({ ...each, chat: null }));

    return comparing() ? shown.map((each) => ({ ...each, afterUrl: '' })) : shown;
  }

  async pictures(_proposalId: string): Promise<Pictures> {
    return { before: { uri: `${origin()}/pages/agents-phone-before.png` }, after: { uri: `${origin()}/pages/agents-phone-after.png` } };
  }

  subagents(onChange: (rows: Subagent[]) => void): Unsubscribe {
    onChange([]);

    return () => undefined;
  }

  setup(threadId: string, onChange: (setup: Partial<ChatSetup>) => void): Unsubscribe {
    return super.setup(threadId, (setup) => onChange({ ...setup, upgrade: { phase: UpgradePhase.Done } }));
  }
}
