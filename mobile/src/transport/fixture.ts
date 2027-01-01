import type { FeegoLook } from '../../../packages/faces/src';
import type { Run } from '../state/runs';
import { Look, pageUrl } from './fixture-pages';
import {
  AgentState,
  ConfigCategory,
  EventKind,
  ItemKind,
  PeerKind,
  PlanAct,
  PlanState,
  PlanWay,
  ProposalState,
  Route,
  ToolState,
  UpgradePhase,
  Verdict,
  CardKind,
  type PlanProvider,
  type PlanRow,
  type Pictures,
  type FileView,
  type AdoptItem,
  type Attach,
  type BoardRef,
  type ChatSetup,
  type Imported,
  type Item,
  type Comment,
  type Comments,
  type DirectionSet,
  type Proposal,
  type Restored,
  type Versions,
  type Queued,
  type Roster, type Routine,
  type Session,
  SessionSource,
  type StartTarget,
  type Subagent,
  type TeamAgent,
  type Thread,
  type ThreadEvent,
  type Transport,
  type Unsubscribe
} from './types';

const MINUTE_MS = 60_000;
const REPLY_STEP_MS = 450;

const NOW = Date.now();

const THREADS: Thread[] = [
  { id: 'everything', agent: 'Claude Code', title: 'Tidy the pricing grid', last: 'The build failed: out of memory.', updatedAt: NOW - MINUTE_MS / 2, running: false, project: 'feega-site' },
  { id: 'designer-run', agent: 'Designer', title: 'Check the pricing grid', last: 'Looks level at 375 and 1280.', updatedAt: NOW - MINUTE_MS, running: false, project: 'feega-site' },
  { id: 'pricing', agent: 'Claude Code', title: 'Cut the pricing clicks', last: 'One slider replaces three steps. Take a look.', updatedAt: NOW - 3 * MINUTE_MS, running: false, project: 'feega-site' },
  { id: 'hero', agent: 'Codex', title: 'Rewrite the hero', last: 'Editing Hero.tsx', updatedAt: NOW - MINUTE_MS, running: true, project: 'feega-site' },
  { id: 'checkout', agent: 'Claude Code', title: 'Checkout in one step', last: 'Two proposals are waiting for you.', updatedAt: NOW - 42 * MINUTE_MS, running: false, project: 'shop' },
  { id: 'a11y', agent: 'Gemini', title: 'Contrast pass', last: 'Fixed 9 low contrast labels.', updatedAt: NOW - 26 * 60 * MINUTE_MS, running: false, project: 'shop' }
];

const BOARDS: BoardRef[] = [
  {
    id: 'pricing',
    title: 'Pricing',
    items: [
      { id: 'headline', kind: 'text', name: 'Headline', content: 'Pick a plan', x: 0, y: 0, w: 320, h: 48 },
      { id: 'cards', kind: 'frame', name: 'Plan cards', content: '', x: 0, y: 80, w: 640, h: 360 }
    ]
  },
  { id: 'hero', title: 'Hero ideas', items: [{ id: 'sketch', kind: 'image', content: '', x: 0, y: 0, w: 400, h: 240 }] }
];

const FILES = ['src/components/Hero.tsx', 'src/components/PriceSlider.tsx', 'src/components/PlanCard.tsx', 'src/routes/pricing.tsx', 'src/routes/index.tsx', 'src/styles/pricing.css', 'README.md'];

const VERSIONS: Versions = {
  possible: true,
  say: null,
  versions: [
    { ref: 'refs/feega/checkpoints/2-b', title: 'Shorter pricing page', line: 'One slider instead of three steps.', at: NOW - 20 * MINUTE_MS },
    { ref: 'refs/feega/checkpoints/1-a', title: 'Where you started', line: 'Your project before Feega changed anything.', at: NOW - 26 * 60 * MINUTE_MS }
  ]
};

const COMMENTS: Comment[] = [
  { id: 'k1', author: 'Vera', body: 'Can the headline be shorter?', selector: 'h1', file: 'src/components/Hero.tsx', line: 12, column: 4, parent: null, at: NOW - 50 * MINUTE_MS, resolved: false },
  { id: 'k2', author: 'Ana', body: 'Yes, I will cut it to one line.', selector: 'h1', file: 'src/components/Hero.tsx', line: 12, column: 4, parent: 'k1', at: NOW - 40 * MINUTE_MS, resolved: false }
];

const setOf = (proposal: Proposal): DirectionSet => ({ id: proposal.id, chat: proposal.chat, title: proposal.title, directions: [{ ...proposal, name: proposal.title }] });

const SESSIONS: Session[] = [
  { source: SessionSource.ClaudeCode, id: 'cc-1', title: 'Fix the checkout total', at: NOW - 40 * MINUTE_MS, count: 14, agent: 'claude' },
  { source: SessionSource.Codex, id: 'cx-1', title: 'Refactor the price slider', at: NOW - 5 * 60 * MINUTE_MS, count: 8, agent: 'codex' },
  { source: SessionSource.ClaudeCode, id: 'cc-2', title: 'Why is the hero slow', at: NOW - 30 * 60 * MINUTE_MS, count: 22, agent: 'claude' }
];

const PRICING_PREVIEW = { id: 'pv-pricing', title: 'Pricing', route: '/pricing', url: pageUrl(Look.PricingAfter) };

const PROPOSALS: Proposal[] = [
  {
    id: 'p-pricing',
    kind: CardKind.Proposal,
    chat: 'pricing',
    files: 3,
    added: 48,
    removed: 31,
    agent: 'Claude Code',
    title: 'Why not cut the clicks from 3 to 1?',
    route: '/pricing',
    summary: 'Replaces the plan, period and seat steps with one slider and a single call to action.',
    paths: ['src/routes/pricing.tsx', 'src/components/PriceSlider.tsx', 'src/components/PlanCard.tsx'],
    pr: 214,
    note: null,
    state: ProposalState.Ready,
    beforeUrl: pageUrl(Look.PricingBefore),
    afterUrl: pageUrl(Look.PricingAfter),
    project: 'feega-site'
  },
  {
    id: 'p-hero',
    kind: CardKind.Proposal,
    chat: null,
    files: 2,
    added: 9,
    removed: 6,
    agent: 'Codex',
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
  },
  {
    id: 'p-checkout',
    kind: CardKind.Run,
    chat: null,
    files: 8,
    added: 212,
    removed: 97,
    agent: 'Claude Code',
    title: 'Offer Apple Pay first',
    route: '/checkout',
    summary: 'Collapses four steps into one sheet and puts Apple Pay above the card form.',
    paths: ['src/routes/checkout.tsx', 'src/components/ApplePay.tsx', 'src/components/CardForm.tsx', 'src/lib/pay.ts', 'src/routes/checkout.test.tsx', 'src/components/StepBar.tsx', 'src/lib/cart.ts', 'src/styles/checkout.css'],
    pr: 218,
    note: 'Checkout had four steps: back, next, next, pay. It is one sheet now, with Apple Pay on top and the card form folded under it.\n\nNothing about tax or shipping changed.',
    state: ProposalState.Ready,
    beforeUrl: pageUrl(Look.CheckoutBefore),
    afterUrl: pageUrl(Look.CheckoutAfter),
    project: 'shop'
  }
];

const TEAM: TeamAgent[] = [
  { slug: 'designer', name: 'Designer', role: 'Leads the team: UI, UX, copy, accessibility', provider: 'claude' },
  { slug: 'developer', name: 'Developer', role: 'Builds and fixes what the page needs', provider: 'claude' },
  { slug: 'seo-geo', name: 'SEO & GEO', role: 'Search and AI answers', provider: 'claude' },
  { slug: 'growth', name: 'Growth', role: 'Pricing, onboarding, funnels', provider: 'codex' }
];

const PROVIDERS = [
  { id: 'claude', label: 'Claude Code', installed: true, install: 'npm i -g @anthropic-ai/claude-code', model: 'Opus 5.6' },
  { id: 'codex', label: 'Codex', installed: true, install: 'npm i -g @openai/codex' },
  { id: 'gemini', label: 'Gemini CLI', installed: true, install: 'npm i -g @google/gemini-cli' },
  { id: 'opencode', label: 'OpenCode', installed: false, install: 'npm i -g opencode-ai' }
];

const CLAUDE_MODELS = [
  { id: 'default', name: 'Default (recommended)', description: 'Opus 5.5' },
  { id: 'opus', name: 'Opus 5.6', description: '' },
  { id: 'claude-opus-5-5', name: 'Opus 5.5', description: '' },
  { id: 'fable', name: 'Fable 5.2', description: '' },
  { id: 'sonnet', name: 'Sonnet 5.6', description: '' },
  { id: 'claude-sonnet-5-5', name: 'Sonnet 5.5', description: '' },
  { id: 'haiku', name: 'Haiku 5.5', description: '' }
];

const EFFORTS = ['low', 'medium', 'high'].map((id) => ({ id, name: id[0].toUpperCase() + id.slice(1), description: '' }));

const claudeSetup = (): ChatSetup => ({
  provider: 'claude',
  configs: [
    { id: 'model', name: 'Model', category: ConfigCategory.Model, current: 'claude-opus-5-5', values: CLAUDE_MODELS },
    { id: 'effort', name: 'Effort', category: ConfigCategory.Effort, current: 'medium', values: EFFORTS }
  ],
  modes: [
    { id: 'default', name: 'Ask before edits', description: '' },
    { id: 'plan', name: 'Plan', description: '' }
  ],
  mode: 'default',
  upgrade: { phase: UpgradePhase.Offered, to: { id: 'opus', name: 'Opus 5.6' } },
  usage: { used: 62_000, size: 200_000 }
});

const GRID_BEFORE = '.grid {\n  display: flex;\n  gap: 8px;\n}';
const GRID_AFTER = '.grid {\n  display: grid;\n  grid-template-columns: repeat(3, 1fr);\n  gap: 16px;\n}';

const EVERYTHING: Item[] = [
  { kind: ItemKind.User, text: 'Tidy the pricing grid and ask the Designer to check it.' },
  { kind: ItemKind.Thought, text: 'The cards use flex with a fixed gap. A three column grid keeps them level at every width.' },
  { kind: ItemKind.Plan, entries: [{ content: 'Read the pricing styles', status: 'completed' }, { content: 'Switch the cards to a grid', status: 'in_progress' }, { content: 'Ask the Designer to review', status: 'pending' }] },
  { kind: ItemKind.Tool, tool: { id: 'e1', title: 'Read src/styles/pricing.css', state: ToolState.Done, kind: 'read', diffs: [], command: null, parent: null } },
  { kind: ItemKind.Tool, tool: { id: 'e2', title: 'Edit src/styles/pricing.css', state: ToolState.Done, kind: 'edit', diffs: [{ path: 'src/styles/pricing.css', before: GRID_BEFORE, after: GRID_AFTER }], command: null, parent: null } },
  { kind: ItemKind.Tool, tool: { id: 'e3', title: 'Run npm run build', state: ToolState.Done, kind: 'execute', diffs: [], command: 'npm run build', parent: null } },
  { kind: ItemKind.Tool, tool: { id: 'e4', title: 'Search for .grid', state: ToolState.Done, kind: 'search', diffs: [], command: null, parent: 'e3' } },
  { kind: ItemKind.Peer, from: { slug: 'designer', name: 'Designer', provider: 'claude', chat: 'designer-run' }, peer: PeerKind.Message, text: 'Can you check the pricing grid at phone width?' },
  { kind: ItemKind.Peer, from: { slug: 'designer', name: 'Designer', provider: 'claude', chat: 'designer-run' }, peer: PeerKind.Reply, text: 'Looks level at 375 and 1280. The gap could be 12 on phones.' },
  {
    kind: ItemKind.Agent,
    text: 'The grid is in `src/styles/pricing.css:1-5`. I also touched [Pricing board](feega:board/pricing) and [Plans table](feega:table/plans).\n\n```css\n.grid {\n  display: grid;\n  grid-template-columns: repeat(3, 1fr);\n}\n```\n\nThe Designer says it is level at 375 and 1280.'
  },
  { kind: ItemKind.Error, text: 'The build failed: out of memory.' }
];

const HISTORY: Record<string, Item[]> = {
  everything: EVERYTHING,
  'designer-run': [
    { kind: ItemKind.User, text: 'Can you check the pricing grid at phone width?' },
    { kind: ItemKind.Agent, text: 'Looks level at 375 and 1280. The gap could be 12 on phones.' }
  ],
  pricing: [
    { kind: ItemKind.User, text: 'People drop off on pricing. Can you make it simpler?' },
    { kind: ItemKind.Agent, text: 'The page asks for a plan, a period and a seat count in three separate steps. I will merge them.' },
    { kind: ItemKind.Tool, tool: { id: 't1', title: 'Read src/routes/pricing.tsx', state: ToolState.Done, kind: 'other', diffs: [], command: null, parent: null } },
    { kind: ItemKind.Tool, tool: { id: 't2', title: 'Edit PriceSlider.tsx', state: ToolState.Done, kind: 'other', diffs: [], command: null, parent: null } },
    { kind: ItemKind.Tool, tool: { id: 't3', title: 'Edit pricing.tsx', state: ToolState.Done, kind: 'other', diffs: [], command: null, parent: null } },
    { kind: ItemKind.Agent, text: 'One slider replaces three steps. Take a look.' },
    { kind: ItemKind.Preview, preview: PRICING_PREVIEW }
  ],
  hero: [
    { kind: ItemKind.User, text: 'The hero says nothing. Rewrite it.' },
    { kind: ItemKind.Agent, text: 'On it. I am changing the headline and the call to action.' },
    { kind: ItemKind.Tool, tool: { id: 't4', title: 'Edit Hero.tsx', state: ToolState.Running, kind: 'other', diffs: [], command: null, parent: null } }
  ],
  checkout: [
    { kind: ItemKind.User, text: 'Checkout feels long.' },
    { kind: ItemKind.Agent, text: 'It has four steps. I made two versions.' }
  ],
  a11y: [
    { kind: ItemKind.User, text: 'Check contrast on the shop.' },
    { kind: ItemKind.Tool, tool: { id: 't5', title: 'Audit 14 routes', state: ToolState.Done, kind: 'other', diffs: [], command: null, parent: null } },
    { kind: ItemKind.Agent, text: 'Fixed 9 low contrast labels.' }
  ]
};

const REPLY_STEPS: ThreadEvent[] = [
  { kind: EventKind.Delta, text: 'On it. ' },
  { kind: EventKind.Tool, tool: { id: 'live', title: 'Edit components', state: ToolState.Running, kind: 'other', diffs: [], command: null, parent: null } },
  { kind: EventKind.Tool, tool: { id: 'live', title: 'Edit components', state: ToolState.Done, kind: 'other', diffs: [], command: null, parent: null } },
  { kind: EventKind.Delta, text: 'Done, here is the page.' },
  { kind: EventKind.Preview, preview: PRICING_PREVIEW },
  { kind: EventKind.Finished }
];

const ROUTINES: Routine[] = [
  { id: 'morning-check', name: 'Morning check', enabled: true, trigger: 'every day at 09:00', agent: 'Agent', prompt: 'Look for broken pages and offer a fix for each one.', model: 'default', next: null, runsToday: 1, runsPerDay: 3, needsHost: false, history: [{ at: '2026-12-29T09:00:00.000Z', outcome: 'ok', note: 'No broken pages.' }], running: false },
  { id: 'copy-review', name: 'Copy review', enabled: false, trigger: 'every Friday at 17:00', agent: 'Agent', prompt: 'Read the new pages and suggest shorter copy.', model: 'default', next: null, runsToday: 0, runsPerDay: 1, needsHost: false, history: [], running: false }
];

const SAMPLE_PROVIDERS: PlanProvider[] = [
  { id: 'opencode-go', label: 'OpenCode Go', url: 'https://opencode.ai/auth', connected: false },
  { id: 'opencode', label: 'OpenCode Zen', url: 'https://opencode.ai/auth', connected: false },
  { id: 'openrouter', label: 'OpenRouter', url: 'https://openrouter.ai/keys', connected: false },
  { id: 'anthropic', label: 'Anthropic', url: 'https://console.anthropic.com/settings/keys', connected: false },
  { id: 'openai', label: 'OpenAI', url: 'https://platform.openai.com/api-keys', connected: false },
  { id: 'google', label: 'Google Gemini', url: 'https://aistudio.google.com/apikey', connected: false },
  { id: 'deepseek', label: 'DeepSeek', url: 'https://platform.deepseek.com/api_keys', connected: false },
  { id: 'xai', label: 'xAI', url: 'https://console.x.ai', connected: false },
  { id: 'groq', label: 'Groq', url: 'https://console.groq.com/keys', connected: false },
  { id: 'mistral', label: 'Mistral', url: 'https://console.mistral.ai/api-keys', connected: false },
  { id: 'moonshotai', label: 'Moonshot AI', url: 'https://platform.moonshot.ai/console/api-keys', connected: false },
  { id: 'zai', label: 'Z.AI', url: 'https://z.ai/manage-apikey/apikey-list', connected: false },
  { id: 'vercel', label: 'Vercel AI Gateway', url: 'https://vercel.com/dashboard/ai-gateway', connected: false },
  { id: 'cerebras', label: 'Cerebras', url: 'https://cloud.cerebras.ai', connected: false },
  { id: 'togetherai', label: 'Together AI', url: 'https://api.together.ai/settings/api-keys', connected: false },
  { id: 'fireworks-ai', label: 'Fireworks AI', url: 'https://fireworks.ai/account/api-keys', connected: false },
  { id: 'cohere', label: 'Cohere', url: 'https://dashboard.cohere.com/api-keys', connected: false },
  { id: 'huggingface', label: 'Hugging Face', url: 'https://huggingface.co/settings/tokens', connected: false },
  { id: 'minimax', label: 'MiniMax', url: 'https://platform.minimax.io', connected: false },
  { id: 'alibaba', label: 'Alibaba', url: 'https://modelstudio.console.alibabacloud.com', connected: false }
];

const SAMPLE_PLANS: PlanRow[] = [
  { agent: 'claude', label: 'Claude', way: PlanWay.PasteCode, state: PlanState.Out, url: null, code: null, problem: null },
  { agent: 'codex', label: 'Codex', way: PlanWay.ShowCode, state: PlanState.In, url: null, code: null, problem: null },
  { agent: 'opencode', label: 'OpenCode', way: PlanWay.Key, state: PlanState.Out, url: null, code: null, problem: null, providers: SAMPLE_PROVIDERS }
];

const SAMPLE_URL: Record<PlanWay, string> = {
  [PlanWay.PasteCode]: 'https://claude.ai/oauth/authorize',
  [PlanWay.ShowCode]: 'https://auth.openai.com/codex/device',
  [PlanWay.Key]: 'https://opencode.ai/auth'
};

const SAMPLE_CODE = 'ABCD-1234';

export class FixtureTransport implements Transport {
  readonly route = Route.Cloud;
  private readonly listeners = new Map<string, Set<(event: ThreadEvent) => void>>();
  private reviewers = new Set<() => void>();
  private said = COMMENTS;
  private proposalStates = new Map<string, ProposalState>();
  private detailers = new Set<(level: string) => void>();
  private level = 'conversation';
  private busy = new Set<string>(THREADS.filter((thread) => thread.running).map((thread) => thread.id));
  private queues = new Map<string, Queued[]>();
  private counted = 0;
  private subagentWatchers = new Set<(rows: Subagent[]) => void>();
  private states = new Map<string, AgentState>();
  private stance = 'ask';
  private stancers = new Set<(policy: string) => void>();
  private setups = new Map<string, ChatSetup>();
  private setuppers = new Map<string, Set<(setup: Partial<ChatSetup>) => void>>();

  private threads: Thread[] = [...THREADS];

  async listThreads(): Promise<Thread[]> {
    return this.threads;
  }

  private routineRows: Routine[] = [...ROUTINES];

  async setFace(threadId: string, look: FeegoLook): Promise<void> {
    this.threads = this.threads.map((thread) => (thread.id === threadId ? { ...thread, face: look } : thread));
  }

  async routines(): Promise<Routine[]> {
    return this.routineRows;
  }

  async setRoutine(_threadId: string, routineId: string, enabled: boolean): Promise<Routine[]> {
    this.routineRows = this.routineRows.map((row) => (row.id === routineId ? { ...row, enabled } : row));

    return this.routineRows;
  }

  async rename(threadId: string, title: string): Promise<void> {
    this.threads = this.threads.map((thread) => (thread.id === threadId ? { ...thread, title } : thread));
  }

  async remove(threadId: string): Promise<void> {
    this.threads = this.threads.filter((thread) => thread.id !== threadId);
  }


  async history(threadId: string): Promise<Item[]> {
    return HISTORY[threadId] ?? [];
  }

  watch(threadId: string, onEvent: (event: ThreadEvent) => void): Unsubscribe {
    const set = this.listeners.get(threadId) ?? new Set();
    set.add(onEvent);
    this.listeners.set(threadId, set);
    this.busy.has(threadId) && onEvent({ kind: EventKind.Working, working: true });
    onEvent({ kind: EventKind.Queue, queue: this.queues.get(threadId) ?? [] });

    return () => {
      set.delete(onEvent);
    };
  }

  async send(threadId: string, text: string, _attach?: Attach): Promise<void> {
    if (this.busy.has(threadId)) {
      this.queues.set(threadId, [...(this.queues.get(threadId) ?? []), { id: `q${++this.counted}`, text, atNextStep: true }]);
      this.emit(threadId, { kind: EventKind.Queue, queue: this.queues.get(threadId) ?? [] });

      return;
    }

    this.reply(threadId, text);
  }

  private reply(threadId: string, text: string): void {
    this.busy.add(threadId);
    this.emit(threadId, { kind: EventKind.Working, working: true });
    this.emit(threadId, { kind: EventKind.Said, text });
    REPLY_STEPS.forEach((step, index) => {
      setTimeout(() => this.emit(threadId, step), (index + 1) * REPLY_STEP_MS);
    });
    setTimeout(() => this.settle(threadId), (REPLY_STEPS.length + 1) * REPLY_STEP_MS);
  }

  private settle(threadId: string): void {
    this.busy.delete(threadId);
    this.emit(threadId, { kind: EventKind.Working, working: false });
    const [next, ...rest] = this.queues.get(threadId) ?? [];
    if (!next) {
      return;
    }

    this.queues.set(threadId, rest);
    this.emit(threadId, { kind: EventKind.Queue, queue: rest });
    this.reply(threadId, next.text);
  }

  async start(text: string, _target?: StartTarget, attach?: Attach): Promise<string> {
    await this.send('pricing', text, attach);

    return 'pricing';
  }

  async adopt(_agent: string, _items: AdoptItem[]): Promise<string> {
    return 'pricing';
  }

  async roster(): Promise<Roster> {
    return { team: TEAM.map((agent) => ({ ...agent, state: this.states.get(agent.slug) ?? AgentState.Active })), providers: PROVIDERS };
  }

  async setAgentState(slug: string, state: AgentState): Promise<void> {
    this.states.set(slug, state);
  }

  policy(onChange: (policy: string) => void): Unsubscribe {
    this.stancers.add(onChange);
    onChange(this.stance);

    return () => {
      this.stancers.delete(onChange);
    };
  }

  async setPolicy(policy: string): Promise<void> {
    this.stance = policy;
    this.stancers.forEach((listen) => listen(policy));
  }

  setup(threadId: string, onChange: (setup: Partial<ChatSetup>) => void): Unsubscribe {
    const set = this.setuppers.get(threadId) ?? new Set();
    set.add(onChange);
    this.setuppers.set(threadId, set);
    onChange(this.setupOf(threadId));

    return () => {
      set.delete(onChange);
    };
  }

  async setConfig(threadId: string, config: string, value: string): Promise<void> {
    const now = this.setupOf(threadId);
    const configs = now.configs.map((each) => (each.id === config ? { ...each, current: value } : each));
    this.update(threadId, { configs });
  }

  async setMode(threadId: string, mode: string): Promise<void> {
    this.update(threadId, { mode });
  }

  async upgrade(threadId: string): Promise<void> {
    const now = this.setupOf(threadId);
    const configs = now.configs.map((each) => (each.category === ConfigCategory.Model ? { ...each, current: now.upgrade.to?.id ?? each.current } : each));
    this.update(threadId, { configs, upgrade: { phase: UpgradePhase.Done } });
  }

  async switchAgent(threadId: string, target: StartTarget): Promise<void> {
    const now = this.setupOf(threadId);
    this.update(threadId, { provider: target.provider, usage: null, configs: now.configs });
  }

  private setupOf(threadId: string): ChatSetup {
    const found = this.setups.get(threadId) ?? claudeSetup();
    this.setups.set(threadId, found);

    return found;
  }

  private update(threadId: string, change: Partial<ChatSetup>): void {
    this.setups.set(threadId, { ...this.setupOf(threadId), ...change });
    this.setuppers.get(threadId)?.forEach((listen) => listen(change));
  }

  private sampleRuns: Run[] = [];

  private runWatchers = new Set<(rows: Run[]) => void>();

  runs(onChange: (rows: Run[]) => void): Unsubscribe {
    this.runWatchers.add(onChange);
    onChange(this.sampleRuns);

    return () => {
      this.runWatchers.delete(onChange);
    };
  }

  async applyRun(runId: string): Promise<void> {
    this.sampleRuns = this.sampleRuns.filter((run) => run.id !== runId);
    this.runWatchers.forEach((watch) => watch(this.sampleRuns));
  }

  async discardRun(runId: string): Promise<void> {
    return this.applyRun(runId);
  }

  protected stated(proposals: Proposal[]): Proposal[] {
    return proposals.map((proposal) => ({ ...proposal, state: this.proposalStates.get(proposal.id) ?? proposal.state }));
  }

  async proposals(): Promise<Proposal[]> {
    return this.stated(PROPOSALS);
  }

  reviews(threadId: string, onChange: (sets: DirectionSet[]) => void): Unsubscribe {
    const tell = () => void this.proposals().then((rows) => onChange(rows.filter((row) => row.chat === threadId).map(setOf)));
    this.reviewers.add(tell);
    tell();

    return () => {
      this.reviewers.delete(tell);
    };
  }

  private move(proposalId: string, state: ProposalState): void {
    this.proposalStates.set(proposalId, state);
    this.reviewers.forEach((tell) => tell());
  }

  async undo(proposalId: string): Promise<void> {
    this.move(proposalId, ProposalState.Ready);
  }

  async versions(): Promise<Versions> {
    return VERSIONS;
  }

  async restore(_threadId: string, ref: string): Promise<Restored> {
    return { text: `Back to ${VERSIONS.versions.find((one) => one.ref === ref)?.title}. You can undo this.`, undo: VERSIONS.versions[0].ref };
  }

  async comments(): Promise<Comments> {
    return { enabled: true, comments: this.said };
  }

  async answerComment(_threadId: string, comment: Comment, text: string): Promise<Comments> {
    this.said = [...this.said, { ...comment, id: `k${this.said.length + 1}`, author: 'You', body: text, parent: comment.id, at: Date.now() }];

    return this.comments();
  }

  async retry(threadId: string): Promise<void> {
    this.emit(threadId, { kind: EventKind.Retried });
    ['Trying ', 'again. ', 'The build passes now.'].forEach((text, index) => {
      setTimeout(() => this.emit(threadId, { kind: EventKind.Delta, text }), (index + 1) * REPLY_STEP_MS);
    });
    setTimeout(() => this.emit(threadId, { kind: EventKind.Finished }), 4 * REPLY_STEP_MS);
  }

  detail(onChange: (level: string) => void): Unsubscribe {
    this.detailers.add(onChange);
    onChange(this.level);

    return () => {
      this.detailers.delete(onChange);
    };
  }

  async setDetail(level: string): Promise<void> {
    this.level = level;
    this.detailers.forEach((listen) => listen(level));
  }

  async answer(): Promise<void> {}

  async stop(threadId: string): Promise<void> {
    this.emit(threadId, { kind: EventKind.Finished });
    this.settle(threadId);
  }

  async unqueue(threadId: string, queuedId: string): Promise<void> {
    const rest = (this.queues.get(threadId) ?? []).filter((row) => row.id !== queuedId);
    this.queues.set(threadId, rest);
    this.emit(threadId, { kind: EventKind.Queue, queue: rest });
  }

  async editQueued(threadId: string, queuedId: string, text: string): Promise<void> {
    const rows = (this.queues.get(threadId) ?? []).map((row) => (row.id === queuedId ? { ...row, text } : row)).filter((row) => row.text.trim());
    this.queues.set(threadId, rows);
    this.emit(threadId, { kind: EventKind.Queue, queue: rows });
  }

  subagents(onChange: (rows: Subagent[]) => void): Unsubscribe {
    this.subagentWatchers.add(onChange);
    onChange([{ id: 'sa1', chat: 'hero', name: 'Explore the hero styles', startedAt: NOW - 70_000, status: 'Reading Hero.tsx' }]);

    return () => {
      this.subagentWatchers.delete(onChange);
    };
  }

  async files(query: string): Promise<string[]> {
    return FILES.filter((file) => file.toLowerCase().includes(query.trim().toLowerCase()));
  }

  async image(): Promise<{ uri: string }> {
    throw new Error('The sample project has no pictures to show.');
  }

  async file(_threadId: string, path: string): Promise<FileView> {
    return { ok: false, path, reason: 'The sample project has no files to show.' };
  }

  async showOnComputer(): Promise<void> {}

  async boards(): Promise<BoardRef[]> {
    return BOARDS;
  }

  async sessions(): Promise<Session[]> {
    return SESSIONS;
  }

  async importSession(): Promise<Imported> {
    return { chat: 'pricing' };
  }

  async pictures(_proposalId: string): Promise<Pictures> {
    const reason = { reason: 'Pictures need a connected computer.' };

    return { before: reason, after: reason };
  }

  async decide(proposalId: string, verdict: Verdict, _say?: string): Promise<void> {
    const next: Record<Verdict, ProposalState> = {
      [Verdict.Accept]: ProposalState.Accepted,
      [Verdict.Discard]: ProposalState.Discarded,
      [Verdict.Tweak]: ProposalState.Redoing,
      [Verdict.Another]: ProposalState.Redoing,
      [Verdict.Never]: ProposalState.Discarded
    };
    this.move(proposalId, next[verdict]);
  }

  private emit(threadId: string, event: ThreadEvent): void {
    this.listeners.get(threadId)?.forEach((listener) => listener(event));
  }

  private planRows: PlanRow[] = SAMPLE_PLANS.map((row) => ({ ...row, ...(row.providers ? { providers: row.providers.map((item) => ({ ...item })) } : {}) }));
  private planWatchers = new Set<(rows: PlanRow[]) => void>();

  plans(onChange: (rows: PlanRow[]) => void): Unsubscribe {
    this.planWatchers.add(onChange);
    onChange(this.planRows);

    return () => {
      this.planWatchers.delete(onChange);
    };
  }

  plan(act: PlanAct, agent: string, _code?: string, provider?: string): void {
    const nextOf = (row: PlanRow): PlanRow => {
      if (row.agent !== agent) {
        return row;
      }

      if (act === PlanAct.Start) {
        const code = row.way === PlanWay.ShowCode ? SAMPLE_CODE : null;

        return { ...row, state: PlanState.Waiting, url: SAMPLE_URL[row.way], code, problem: null };
      }

      if (row.providers) {
        const providers = row.providers.map((item) => {
          if (act === PlanAct.Code && item.id === (provider ?? 'opencode-go')) {
            return { ...item, connected: true };
          }
          if (act === PlanAct.Leave && (provider === undefined || item.id === provider)) {
            return { ...item, connected: false };
          }

          return item;
        });
        const anyIn = providers.some((item) => item.connected);

        return { ...row, providers, state: anyIn ? PlanState.In : PlanState.Out, url: null, code: null, problem: null };
      }

      const state = act === PlanAct.Code ? PlanState.In : PlanState.Out;

      return { ...row, state, url: null, code: null, problem: null };
    };

    this.planRows = this.planRows.map(nextOf);
    this.planWatchers.forEach((watch) => watch(this.planRows));
  }
}
