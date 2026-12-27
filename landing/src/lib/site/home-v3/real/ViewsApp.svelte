<script lang="ts">
  import AppShell from './AppShell.svelte';
  import BranchChip from './BranchChip.svelte';
  import { PROJECT } from './project';
  import ChatColumn from '../../../../../../inspect/src/webview/ChatColumn.svelte';
  import DashboardView from '../../../../../../inspect/src/webview/DashboardView.svelte';
  import { SideTab } from '../../../../../../inspect/src/webview/chat-layout';
  import { ai, chatState } from '../../../../../../inspect/src/webview/ai-state.svelte';
  import { AiState } from '../../../../../../inspect/src/messages';
  import { ItemKind } from '../../../../../../inspect/src/host/ai/transcript';
  import { ResultKind, type BlockResult, type DashboardResult } from '../../../../../../inspect/src/host/data/dashboard-run';
  import { Color, DisplayKind, type Display } from '../../../../../../inspect/src/host/data/display-spec';

  const NOOP = () => undefined;
  const CHAT_PX = 260;
  const ANALYST = { slug: 'data-agent', name: 'Data agent', role: 'analyst', provider: 'agent', instructions: '' };
  const TEAMS = 'active teams';
  const FUNNEL = 'signup funnel';
  const BILLING = 'billing seats';
  const RAN = { rows: null, ms: 40 };
  const PLAN: Display = { kind: DisplayKind.Enum, values: { Team: { color: Color.Blue }, Pro: { color: Color.Gray } } };
  const STATUS: Display = { kind: DisplayKind.Enum, values: { active: { color: Color.Green }, trial: { color: Color.Orange } } };

  const metric = (title: string, value: number, delta: number, spark: number[]): BlockResult => ({ kind: ResultKind.Metric, title, value, delta, spark, span: 2, ran: RAN });

  const table = (title: string, rows: Record<string, string | number>[], display: Record<string, Display>): BlockResult => ({ kind: ResultKind.Table, title, columns: Object.keys(rows[0]), rows, display, span: 12, ran: RAN });

  const view = (title: string, blocks: BlockResult[]): DashboardResult => ({ id: title, title, description: '', controls: null, state: {} as DashboardResult['state'], options: {}, blocks, at: Date.now() });

  const VIEWS: Record<string, DashboardResult> = {
    [TEAMS]: view('Active teams', [
      metric('Active teams', 1482, 6.2, [1310, 1340, 1390, 1402, 1455, 1482]),
      metric('MRR', 42800, 4.1, [39000, 39800, 40500, 41200, 42100, 42800]),
      metric('Conversion', 4.6, 0.4, [4.1, 4.2, 4.2, 4.4, 4.5, 4.6]),
      table('Teams', [
        { org: 'Lumen Studio', plan: 'Team', seats: 14, seen: '2m ago' },
        { org: 'Vela Labs', plan: 'Pro', seats: 6, seen: '8m ago' },
        { org: 'Kova Design', plan: 'Team', seats: 22, seen: '19m ago' },
        { org: 'Nordic Craft', plan: 'Pro', seats: 4, seen: '3h ago' },
        { org: 'Solis Cloud', plan: 'Team', seats: 11, seen: '12m ago' }
      ], { plan: PLAN })
    ]),
    [FUNNEL]: view('Signup funnel', [
      {
        kind: ResultKind.Funnel,
        title: 'Last 7 days',
        steps: [
          { label: 'Landing', count: 12480, step: null, overall: 100 },
          { label: 'Pricing', count: 7738, step: 62, overall: 62 },
          { label: 'Download', count: 5116, step: 66, overall: 41 },
          { label: 'Active app', count: 3619, step: 71, overall: 29 }
        ],
        span: 12,
        ran: RAN
      }
    ]),
    [BILLING]: view('Billing seats', [
      table('Subscriptions', [
        { org: 'Kova Design', mrr: '$660', seats: '22 / 25', status: 'active', renews: 'May 04' },
        { org: 'Lumen Studio', mrr: '$420', seats: '14 / 15', status: 'active', renews: 'May 11' },
        { org: 'Solis Cloud', mrr: '$330', seats: '11 / 12', status: 'active', renews: 'May 18' },
        { org: 'Vela Labs', mrr: '$180', seats: '6 / 8', status: 'trial', renews: 'May 22' },
        { org: 'Arcadia AI', mrr: '$540', seats: '18 / 20', status: 'active', renews: 'May 29' }
      ], { status: STATUS })
    ])
  };

  let active = $state(TEAMS);

  const store = chatState();

  ai.listed = true;
  store.state = AiState.Ready;
  store.items = [
    { kind: ItemKind.User, text: 'show me active teams, the signup funnel and billing seats', context: null },
    { kind: ItemKind.Agent, text: 'Three views are ready, each in its own tab. They live in .feega/views.' }
  ];
</script>

{#snippet branch()}
  <BranchChip />
{/snippet}

{#snippet column()}
  <ChatColumn def={ANALYST} {store} project={PROJECT} {branch} folders={[]} context={null} tohost={NOOP} capture={async () => null} />
{/snippet}

{#snippet page()}
  <div class="data">
    {#key active}
      <DashboardView result={VIEWS[active]} onrefresh={NOOP} />
    {/key}
  </div>
{/snippet}

<AppShell {column} {page} tab={active} titles={Object.keys(VIEWS)} kind={SideTab.Data} chatPx={CHAT_PX} onselect={(title) => (active = title)} />

<style>
  .data {
    min-width: 0;
    min-height: 0;
    overflow: auto;
  }
</style>
