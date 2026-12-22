import { Look, pageUrl } from './fixture-pages';
import {
  AgentState,
  ConfigCategory,
  EventKind,
  ItemKind,
  PeerKind,
  ProposalState,
  Route,
  ToolState,
  UpgradePhase,
  Verdict,
  type ChatSetup,
  type Item,
  type Proposal,
  type Roster,
  type StartTarget,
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

const PRICING_PREVIEW = { id: 'pv-pricing', title: 'Pricing', route: '/pricing', url: pageUrl(Look.PricingAfter) };

const PROPOSALS: Proposal[] = [
  {
    id: 'p-pricing',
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
  { id: 'claude', label: 'Claude Code', installed: true, install: 'npm i -g @anthropic-ai/claude-code' },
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
  upgrade: { phase: UpgradePhase.Offered, to: { id: 'opus', name: 'Opus 5.6' } }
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
    { kind: ItemKind.Preview, preview: PRICING_PREVIEW },
    { kind: ItemKind.Proposal, proposal: PROPOSALS[0] }
  ],
  hero: [
    { kind: ItemKind.User, text: 'The hero says nothing. Rewrite it.' },
    { kind: ItemKind.Agent, text: 'On it. I am changing the headline and the call to action.' },
    { kind: ItemKind.Tool, tool: { id: 't4', title: 'Edit Hero.tsx', state: ToolState.Running, kind: 'other', diffs: [], command: null, parent: null } }
  ],
  checkout: [
    { kind: ItemKind.User, text: 'Checkout feels long.' },
    { kind: ItemKind.Agent, text: 'It has four steps. I made two versions.' },
    { kind: ItemKind.Proposal, proposal: PROPOSALS[2] }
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

export class FixtureTransport implements Transport {
  readonly route = Route.Cloud;
  private readonly listeners = new Map<string, Set<(event: ThreadEvent) => void>>();
  private proposalStates = new Map<string, ProposalState>();
  private detailers = new Set<(level: string) => void>();
  private level = 'conversation';
  private states = new Map<string, AgentState>();
  private stance = 'ask';
  private stancers = new Set<(policy: string) => void>();
  private setups = new Map<string, ChatSetup>();
  private setuppers = new Map<string, Set<(setup: Partial<ChatSetup>) => void>>();

  async listThreads(): Promise<Thread[]> {
    return THREADS;
  }

  async history(threadId: string): Promise<Item[]> {
    return HISTORY[threadId] ?? [];
  }

  watch(threadId: string, onEvent: (event: ThreadEvent) => void): Unsubscribe {
    const set = this.listeners.get(threadId) ?? new Set();
    set.add(onEvent);
    this.listeners.set(threadId, set);

    return () => {
      set.delete(onEvent);
    };
  }

  async send(threadId: string, text: string): Promise<void> {
    this.emit(threadId, { kind: EventKind.Said, text });
    REPLY_STEPS.forEach((step, index) => {
      setTimeout(() => this.emit(threadId, step), (index + 1) * REPLY_STEP_MS);
    });
  }

  async start(text: string, _target?: StartTarget): Promise<string> {
    await this.send('pricing', text);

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

  private setupOf(threadId: string): ChatSetup {
    const found = this.setups.get(threadId) ?? claudeSetup();
    this.setups.set(threadId, found);

    return found;
  }

  private update(threadId: string, change: Partial<ChatSetup>): void {
    this.setups.set(threadId, { ...this.setupOf(threadId), ...change });
    this.setuppers.get(threadId)?.forEach((listen) => listen(change));
  }

  async proposals(): Promise<Proposal[]> {
    return PROPOSALS.map((proposal) => ({ ...proposal, state: this.proposalStates.get(proposal.id) ?? proposal.state }));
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

  async stop(): Promise<void> {}

  async unqueue(): Promise<void> {}

  async decide(proposalId: string, verdict: Verdict): Promise<void> {
    const next: Record<Verdict, ProposalState> = {
      [Verdict.Accept]: ProposalState.Accepted,
      [Verdict.Discard]: ProposalState.Discarded,
      [Verdict.Redo]: ProposalState.Redoing
    };
    this.proposalStates.set(proposalId, next[verdict]);
  }

  private emit(threadId: string, event: ThreadEvent): void {
    this.listeners.get(threadId)?.forEach((listener) => listener(event));
  }
}
