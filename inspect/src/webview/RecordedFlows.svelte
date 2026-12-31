<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import CircleDashed from '@lucide/svelte/icons/circle-dashed';
  import CircleX from '@lucide/svelte/icons/circle-x';
  import RefreshCw from '@lucide/svelte/icons/refresh-cw';
  import { FlowAudience, StepKind, type AgentFinding } from '../host/flow-record';
  import { pending } from './pending';
  import AddToBoard from './AddToBoard.svelte';
  import { MenuSide } from './board-capture';
  import type { NewView } from './boards-state.svelte';
  import { FlowMark, MARK_LABELS, StepStatus } from './flow-status';
  import { CardDetail, RECORDED_PANEL_PAD, type RecordedBranch, type RecordedCard, type RecordedRow } from './recorded-layout';

  type Props = { cards: RecordedCard[]; rows: RecordedRow[]; branches?: RecordedBranch[]; replaying: string | null; onopen: (url: string) => void; onreplay: (slug: string) => unknown; onretake?: (slug: string, step: number) => unknown; onbranch?: (slug: string, step: number) => void; onplay?: (slug: string, index?: number) => void; viewOf?: (slug: string, index: number) => NewView | null; onfix?: (flowName: string, finding: AgentFinding) => void; onsignin: () => void; signinIcon?: string; hasAccount?: boolean; skeleton?: boolean; detail?: CardDetail; onask?: (prompt: string) => void };

  let { cards, rows, branches = [], replaying, onopen, onreplay, onretake = () => undefined, onbranch = () => undefined, onplay, viewOf = () => null, onfix = () => undefined, onsignin, signinIcon, hasAccount = false, skeleton = false, detail = CardDetail.Brief, onask = () => undefined }: Props = $props();

  const flowNameOf = (slug: string): string =>
    rows.find((row) => row.slug === slug)?.name ?? branches.find((branch) => branch.slug === slug)?.name ?? slug;

  const replayLabel = (slug: string): string => {
    if (replaying === null) {
      return 'Check again';
    }

    return replaying === slug ? 'Checking…' : `Waiting for ${flowNameOf(replaying)}`;
  };

  const full = $derived(detail === CardDetail.Full);
  const WORDS = { [StepStatus.Passed]: MARK_LABELS[FlowMark.Passed], [StepStatus.Broken]: MARK_LABELS[FlowMark.Broken], [StepStatus.NotRun]: 'Not run' };
  const ICONS = { [FlowMark.Passed]: Check, [FlowMark.Broken]: CircleX, [FlowMark.Recheck]: RefreshCw, [FlowMark.None]: CircleDashed };
  const MARK_OF = { [StepStatus.Passed]: FlowMark.Passed, [StepStatus.Broken]: FlowMark.Broken, [StepStatus.NotRun]: FlowMark.None };

  const markOfRow = (slug: string): FlowMark => rows.find((row) => row.slug === slug)?.mark ?? branches.find((branch) => branch.slug === slug)?.mark ?? FlowMark.None;
  const unsure = (card: RecordedCard) => markOfRow(card.flow) === FlowMark.Recheck || (card.lost && card.status !== StepStatus.Broken);
  const markOfCard = (card: RecordedCard): FlowMark => (unsure(card) ? FlowMark.Recheck : MARK_OF[card.status]);
  const wordOf = (card: RecordedCard): string => (unsure(card) ? MARK_LABELS[FlowMark.Recheck] : WORDS[card.status]);
  const fixPrompt = (card: RecordedCard) => `Fix the flow "${flowNameOf(card.flow)}": step ${card.step} "${card.label}" is broken: ${card.reason}`;
</script>

{#each rows as row (row.slug)}
  <div class="panel" style={`left:${row.x - RECORDED_PANEL_PAD}px;top:${row.y}px;width:${row.width + RECORDED_PANEL_PAD * 2}px;height:${row.panelHeight}px`} data-testid="flow-panel"></div>
  <h2 class="row-label" style={`left:${row.x - RECORDED_PANEL_PAD / 2}px;top:${row.y + RECORDED_PANEL_PAD / 2}px`} data-testid="flow-row">
    <span class="pid">{row.id}</span>{row.name}
    {#if row.audience === FlowAudience.Agent}<span class="audience" data-testid="flow-audience-badge">Agent</span>{/if}
    {@render markBadge(row.mark)}
    {#if !hasAccount && row.mark === FlowMark.Broken && cards.some((card) => card.flow === row.slug && card.login && card.status === StepStatus.Broken)}<button type="button" class="signin" data-testid="flow-signin" onclick={onsignin}>{#if signinIcon}<img src={signinIcon} width="14" height="14" alt="" draggable="false" />{/if}Sign in with your browser</button>{/if}
    {@render playButton(row.slug)}
    {#if !skeleton}<button type="button" class="replay" data-testid="flow-replay" disabled={replaying !== null} use:pending={() => onreplay(row.slug)}>{replayLabel(row.slug)}</button>{/if}
  </h2>
{/each}

{#each branches as branch (branch.slug)}
  <h3 class="branch-label" style={`left:${branch.x}px;top:${branch.y}px`} data-testid="flow-branch">
    <span class="pid">{branch.id}</span>{branch.name}
    {@render markBadge(branch.mark)}
    {@render playButton(branch.slug)}
    <button type="button" class="replay" data-testid="flow-replay" disabled={replaying !== null} use:pending={() => onreplay(branch.slug)}>{replayLabel(branch.slug)}</button>
  </h3>
{/each}

{#snippet playButton(slug: string)}
  {#if onplay}<button type="button" class="replay" data-testid="flow-play" onclick={() => onplay(slug)}>▶ Play</button>{/if}
{/snippet}

{#snippet markBadge(mark: FlowMark)}
  {@const Icon = ICONS[mark]}
  {#if full}
    <span class="mark" data-testid="flow-mark" data-mark={mark}><Icon size="1em" />{mark === FlowMark.None ? WORDS[StepStatus.NotRun] : MARK_LABELS[mark]}</span>
  {:else if mark !== FlowMark.None}
    <span class="mark" data-testid="flow-mark" data-mark={mark}>{MARK_LABELS[mark]}</span>
  {/if}
{/snippet}

{#snippet verdict(card: RecordedCard)}
  {@const Icon = ICONS[markOfCard(card)]}
  <div class="verdict" data-testid="step-verdict" data-mark={markOfCard(card)}>
    <span class="word"><Icon size="1em" />{wordOf(card)}</span>
    {#if card.status === StepStatus.Broken}
      <span class="reason" data-testid="flow-broken" title={card.reason}>{card.reason}</span>
      <button type="button" class="branch" data-testid="step-fix" onclick={() => onask(fixPrompt(card))}>Fix with your agent</button>
    {/if}
  </div>
{/snippet}

{#each cards as card (card.key)}
  <figure class="snap" class:headless={card.headless} data-testid="flow-snap" data-key={card.key} data-status={card.status} title={card.reason ?? undefined} style={`left:${card.x}px;top:${card.y}px;width:${card.width}px;height:${card.height}px${card.radius === null ? '' : `;--card-radius:${card.radius}px`}`}>
    {#if skeleton}
      <figcaption title={card.label}><b>{card.step}</b> {card.label}</figcaption>
      <div class="block" data-testid="skeleton-step"></div>
    {:else if card.headless}
      <div class="headless-card" data-testid="headless-step">
        <div class="headless-head">
          <span class="headless-num">{card.step}</span>
          <span class="headless-badge" data-kind={card.kind}>{card.kind === StepKind.Tool ? 'MCP' : 'API'}</span>
          {#if card.endpoint}<code class="headless-endpoint">{card.endpoint}</code>{/if}
        </div>
        <div class="headless-label">{card.label}</div>
        {#if card.detail}<p class="headless-detail">{card.detail}</p>{/if}
      </div>
      {#if onplay}<div class="tail"><button type="button" class="branch" data-testid="step-play" onclick={() => onplay(card.flow, card.index)}>Play</button></div>{/if}
      {#if full}<figcaption>{@render verdict(card)}</figcaption>{/if}
    {:else}
      <figcaption title={card.label}><b>{card.step}</b> {card.label}{#if !full && card.status === StepStatus.Broken}<span class="broken" data-testid="flow-broken">{card.reason}</span>{/if}{#if full}{@render verdict(card)}{/if}</figcaption>
      <button type="button" class="open" aria-label={`Open ${card.url}`} title={`Open ${card.url}`} onclick={() => onopen(card.url)}>
        {#if card.image}<img src={card.image} alt={card.label} draggable="false" />{:else}<span class="empty">Needs picture</span>{/if}
      </button>
      <div class="tail" class:needs={!card.image} class:icons={card.radius !== null}>
        {#if !card.image || full}<button type="button" class="branch" data-testid="flow-retake" title="Retake" aria-label="Retake" disabled={replaying !== null} use:pending={() => onretake(card.flow, card.index)}>{card.radius === null ? 'Retake' : '↻'}</button>{/if}
        {#if onplay}<button type="button" class="branch" data-testid="step-play" title="Play from here" aria-label="Play from here" onclick={() => onplay(card.flow, card.index)}>{card.radius === null ? 'Play' : '▶'}</button>{/if}
        <button type="button" class="branch" data-testid="flow-branch-from" title="Branch from here" aria-label="Branch from here" onclick={() => onbranch(card.flow, card.step)}>{card.radius === null ? 'Branch from here' : '⑂'}</button>
        {#if !skeleton}
          <AddToBoard capture={() => viewOf(card.flow, card.index)} side={MenuSide.Above} testid="flow-add-to-board">
            {#snippet trigger(toggle)}<button type="button" class="branch" data-testid="flow-add-to-board" title="Add to board" aria-label="Add to board" onclick={toggle}>{card.radius === null ? 'Add to board' : '▦'}</button>{/snippet}
          </AddToBoard>
        {/if}
      </div>
    {/if}
    {#if card.findings.length > 0}
      <div class="findings" data-testid="agent-findings" title={card.findings.map((item) => item.message).join(' • ')}>
        <span class="findings-badge" data-testid="agent-findings-badge">{card.findings.length} {card.findings.length === 1 ? 'finding' : 'findings'}</span>
        <ul class="findings-list">
          {#each card.findings as item (item.kind + ':' + item.message)}
            <li class="finding-item">
              <span class="finding-message">{item.message}</span>
              <button type="button" class="finding-fix" data-testid="agent-finding-fix" onclick={() => onfix(flowNameOf(card.flow), item)}>{full ? 'Fix with your agent' : 'Fix with agent'}</button>
            </li>
          {/each}
        </ul>
      </div>
    {/if}
  </figure>
{/each}

<style>
  .panel {
    position: absolute;
    border-radius: 24px;
    background: color-mix(in srgb, var(--ui-panel) 50%, transparent);
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--ui-text) 8%, transparent);
    pointer-events: none;
  }

  .row-label {
    position: absolute;
    display: flex;
    align-items: center;
    gap: 0.6em;
    margin: 0;
    color: var(--ui-text);
    font-size: max(calc(var(--label) * 1.15), 30px);
    font-weight: 600;
    letter-spacing: -0.01em;
    white-space: nowrap;
  }

  .pid {
    padding: 0.2em 0.5em;
    border-radius: 0.35em;
    background: var(--ui-text);
    color: var(--ui-panel);
    font-family: var(--ui-mono, ui-monospace, 'SF Mono', Menlo, monospace);
    font-size: 0.75em;
  }

  .signin {
    display: inline-flex;
    align-items: center;
    gap: 0.4em;
    margin-left: 0.8em;
    padding: 0.1em 0.7em;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font: inherit;
    font-size: 0.75em;
    cursor: pointer;
  }

  .replay {
    margin-left: 0.8em;
    padding: 0.1em 0.7em;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font: inherit;
    font-size: 0.7em;
    font-weight: 500;
    cursor: pointer;
  }

  .replay:hover:not(:disabled) {
    background: var(--ui-input-hover);
  }

  .branch-label {
    position: absolute;
    display: flex;
    align-items: center;
    gap: 0.6em;
    margin: 0;
    color: var(--ui-text);
    font-size: max(var(--label), 26px);
    font-weight: 600;
    white-space: nowrap;
  }

  .tail {
    position: absolute;
    bottom: 0;
    right: 0;
    padding: calc(10px / var(--zoom));
    opacity: 0;
    pointer-events: none;
  }

  .tail {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    box-sizing: border-box;
    width: 100%;
    gap: 0.5em;
  }

  .tail.icons {
    top: 0;
    bottom: auto;
    padding: 12px;
    width: auto;
  }

  .tail.icons .branch {
    min-width: 2.2em;
    padding: 0.1em 0.5em;
    border-radius: var(--ui-radius-full);
    background: color-mix(in srgb, var(--ui-panel) 80%, transparent);
    font-size: 28px;
    line-height: 1.4;
  }

  .snap:hover .tail,
  .snap:focus-within .tail {
    pointer-events: auto;
    opacity: 1;
  }

  .branch {
    padding: 0.1em 0.8em;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font: inherit;
    font-size: max(var(--label), 22px);
    font-weight: 500;
    white-space: nowrap;
    cursor: pointer;
  }

  .branch:hover {
    background: var(--ui-input-hover);
  }

  .snap {
    position: absolute;
    margin: 0;
    border-radius: var(--card-radius, calc(12px / var(--zoom)));
    box-shadow:
      0 0 0 calc(1px / var(--zoom)) color-mix(in srgb, var(--ui-text) 8%, transparent),
      0 calc(4px / var(--zoom)) calc(18px / var(--zoom)) color-mix(in srgb, #000 12%, transparent);
  }

  .snap[data-status='broken'] {
    box-shadow:
      0 0 0 calc(2px / var(--zoom)) var(--ui-danger, #e5484d),
      0 calc(2px / var(--zoom)) calc(14px / var(--zoom)) color-mix(in srgb, #000 22%, transparent);
  }

  figcaption {
    position: absolute;
    top: 100%;
    left: 0;
    padding-top: calc(10px / var(--zoom));
    color: var(--ui-text-2);
    right: 0;
    overflow: hidden;
    font-size: max(var(--label), 22px);
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  figcaption b {
    margin-right: 0.5em;
    padding: 0 0.5em;
    border-radius: var(--ui-radius-full);
    background: color-mix(in srgb, var(--ui-orange) 22%, transparent);
    color: var(--ui-orange);
    font-weight: 500;
  }

  .broken {
    display: none;
    margin-left: 1em;
    color: var(--ui-danger, #e5484d);
  }

  .snap:hover .broken {
    display: inline;
  }

  .snap[data-status='broken'] figcaption b {
    background: color-mix(in srgb, var(--ui-danger, #e5484d) 22%, transparent);
    color: var(--ui-danger, #e5484d);
  }

  .snap[data-status='passed'] figcaption b {
    background: color-mix(in srgb, var(--ui-success, #30a46c) 22%, transparent);
    color: var(--ui-success, #30a46c);
  }

  .mark {
    margin-left: 0.8em;
    padding: 0.1em 0.7em;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: 0.7em;
    font-weight: 500;
  }

  .mark[data-mark='broken'] {
    background: color-mix(in srgb, var(--ui-danger, #e5484d) 20%, transparent);
    color: var(--ui-danger, #e5484d);
  }

  .mark[data-mark='passed'] {
    background: color-mix(in srgb, var(--ui-success, #30a46c) 20%, transparent);
    color: var(--ui-success, #30a46c);
  }

  .mark[data-mark='recheck'] {
    background: color-mix(in srgb, var(--ui-orange) 20%, transparent);
    color: var(--ui-orange);
  }

  .verdict {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.3em 0.6em;
    white-space: normal;
    margin-top: 0.3em;
    color: var(--ui-text-3);
    font-size: max(var(--label), 20px);
  }

  .word {
    display: inline-flex;
    align-items: center;
    gap: 0.3em;
  }

  .verdict[data-mark='passed'] .word {
    color: var(--ui-success, #30a46c);
  }

  .verdict[data-mark='broken'] {
    color: var(--ui-danger, #e5484d);
  }

  .verdict[data-mark='recheck'] .word {
    color: var(--ui-orange);
  }

  .reason {
    order: 1;
    flex-basis: 100%;
  }

  .mark :global(svg) {
    margin-right: 0.3em;
    vertical-align: -0.12em;
  }

  .block {
    width: 100%;
    height: 100%;
    border-radius: inherit;
    background: var(--ui-panel);
  }

  .open {
    overflow: hidden;
    border-radius: inherit;
    display: block;
    width: 100%;
    height: 100%;
    padding: 0;
    border: 0;
    background: var(--ui-panel);
    cursor: pointer;
  }

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top;
    display: block;
  }

  .empty {
    color: var(--ui-text-2);
  }

  .headless-card {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 8px;
    box-sizing: border-box;
    width: 100%;
    height: 100%;
    padding: 16px 24px;
    border-radius: inherit;
    background: var(--ui-panel);
    color: var(--ui-text);
  }

  .headless-head {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .headless-num {
    padding: 0 0.5em;
    border-radius: var(--ui-radius-full);
    background: color-mix(in srgb, var(--ui-accent) 18%, transparent);
    color: var(--ui-accent);
    font-size: max(var(--label), 20px);
    font-weight: 600;
  }

  .headless-badge {
    padding: 0.1em 0.6em;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: max(var(--label), 18px);
    font-weight: 600;
    letter-spacing: 0.04em;
  }

  .headless-badge[data-kind='tool'] {
    background: color-mix(in srgb, var(--ui-accent) 18%, transparent);
    color: var(--ui-accent);
  }

  .headless-badge[data-kind='api'] {
    background: color-mix(in srgb, var(--ui-orange) 18%, transparent);
    color: var(--ui-orange);
  }

  .headless-endpoint {
    overflow: hidden;
    color: var(--ui-text-2);
    font-family: var(--ui-mono, ui-monospace, 'SF Mono', Menlo, monospace);
    font-size: max(var(--label), 20px);
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .headless-label {
    overflow: hidden;
    font-size: max(var(--label), 24px);
    font-weight: 600;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .headless-detail {
    margin: 0;
    overflow: hidden;
    color: var(--ui-text-2);
    font-size: max(var(--label), 20px);
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .audience {
    padding: 0.1em 0.6em;
    border-radius: var(--ui-radius-full);
    background: color-mix(in srgb, var(--ui-accent) 18%, transparent);
    color: var(--ui-accent);
    font-size: 0.65em;
    font-weight: 500;
  }

  .findings {
    position: absolute;
    left: 0;
    bottom: calc(100% + 10px);
    display: flex;
    flex-direction: column;
    gap: 6px;
    max-width: 100%;
    z-index: 2;
  }

  .findings-badge {
    align-self: flex-start;
    padding: 0.15em 0.65em;
    border-radius: var(--ui-radius-full);
    background: color-mix(in srgb, var(--ui-orange) 22%, var(--ui-panel));
    color: var(--ui-orange);
    font-size: max(var(--label), 20px);
    font-weight: 600;
    white-space: nowrap;
  }

  .findings-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0;
    padding: 10px 12px;
    border-radius: 12px;
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--ui-text) 12%, transparent);
    list-style: none;
  }

  .finding-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    font-size: max(var(--label), 20px);
    color: var(--ui-text);
  }

  .finding-message {
    min-width: 0;
  }

  .finding-fix {
    flex: none;
    padding: 0.15em 0.7em;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-weight: 500;
    white-space: nowrap;
    cursor: pointer;
  }

  .finding-fix:hover {
    background: var(--ui-input-hover);
  }
</style>
