<script lang="ts">
  import { Popover } from 'bits-ui';
  import Eye from '@lucide/svelte/icons/eye';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { Worktree } from './chat-worktree';
  import CompactChoice from './CompactChoice.svelte';
  import { meterLine, type CompactSetting } from '../host/ai/auto-compact';
  import { compactTokens, contextRows, toneOf, usedPercent, type ContextUsage } from './context-usage';

  type Compact = { setting: CompactSetting; supported: boolean; who: string; onchange: (setting: CompactSetting) => void };

  type Props = { place: string; branch: string | null; enterable: boolean; model: string | null; usage: ContextUsage | null; worktree: Worktree; compact?: Compact; onenter: () => void; onstop: () => void };

  let { place, branch, enterable, model, usage, worktree, compact, onenter, onstop }: Props = $props();

  let confirming = $state(false);
  const percent = $derived(usage ? usedPercent(usage) : 0);
  const tone = $derived(toneOf(percent));
  const rows = $derived(usage ? contextRows(usage) : []);
  const line = $derived(usage && compact ? meterLine(usage.used, usage.size, compact.setting, compact.supported, compact.who) : null);
</script>

{#snippet where()}{#if worktree !== Worktree.None}<span class="dot" data-testid="chat-footer-dot" data-state={worktree}></span>{/if}{place}{#if branch}<span class="branch"> · {branch}</span>{/if}{/snippet}

<div class="footer" data-testid="chat-footer">
  {#if enterable}
    <button type="button" class="place link" data-testid="chat-footer-place" title="Open this worktree" onclick={onenter}>{@render where()}</button>
  {:else}
    <span class="place" data-testid="chat-footer-place">{@render where()}</span>
  {/if}
  {#if worktree === Worktree.Working}
    <button type="button" class="act" data-testid="chat-footer-follow" title="Follow" aria-label="Follow" onclick={onenter}><Eye size={12} /></button>
    {#if confirming}
      <span class="confirm" data-testid="chat-footer-confirm">Discard?
        <button type="button" class="ask yes" data-testid="chat-footer-yes" onclick={() => ((confirming = false), onstop())}>Yes</button>
        <button type="button" class="ask" data-testid="chat-footer-no" onclick={() => (confirming = false)}>Cancel</button>
      </span>
    {:else}
      <button type="button" class="act stop" data-testid="chat-footer-stop" title="Stop and discard" aria-label="Stop and discard" onclick={() => (confirming = true)}><Trash2 size={12} /></button>
    {/if}
  {/if}
  <span class="grow"></span>
  {#if model}<span class="model" data-testid="chat-footer-model">{model}</span>{/if}
  <Popover.Root>
    <Popover.Trigger class="meter" data-testid="chat-footer-usage" data-percent={percent} data-tone={tone.tone} title={usage ? `${usage.used.toLocaleString('en-US')} of ${usage.size.toLocaleString('en-US')} tokens used (${percent}%)` : 'Context usage appears after the first reply'} aria-label="Context usage">
      <span class="track"><span class="fill" style:width="{percent}%" style:background={tone.color}></span>{#if line?.markAt}<span class="mark" data-testid="context-mark" style:left="{line.markAt}%"></span>{/if}</span>
    </Popover.Trigger>
    <Popover.Portal>
      <Popover.Content class="agent-menu sheet context" align="end" side="top" sideOffset={6} collisionPadding={8} data-testid="context-panel">
        <p class="title" data-testid="context-title">Context</p>
        {#if usage}
          <p class="total" data-testid="context-total"><span>{percent}% used</span><span class="num">{compactTokens(usage.used)} / {compactTokens(usage.size)}</span></p>
          {#if line}<p class="total" data-testid="context-compact-line">{line.text}</p>{#if line.note}<p class="hint" data-testid="context-compact-note">{line.note}</p>{/if}{/if}
          <div class="bar">{#each rows as row (row.name)}<span style:flex-grow={row.tokens} style:background={row.color}></span>{/each}</div>
          {#each rows as row (row.name)}
            <p class="row" data-testid="context-row"><span class="swatch" style:background={row.color}></span><span class="name">{row.name}</span><span class="num">{compactTokens(row.tokens)}</span><span class="num pct">{row.percent}%</span></p>
          {/each}
        {:else}
          <p class="total" data-testid="context-total">No usage reported yet</p>
        {/if}
        {#if compact}
          <p class="row" data-testid="context-compact"><span class="name">Compact this chat at</span><CompactChoice setting={compact.setting} limit={usage?.size ?? null} supported={compact.supported} who={compact.who} testid="chat-compact" onchange={compact.onchange} /></p>
          <p class="hint">Applies the next time this agent starts.</p>
        {/if}
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>
</div>

<style>
  .footer {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    padding: 4px 12px 8px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .place {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .link {
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .link:hover {
    color: var(--ui-text);
  }

  .dot {
    display: inline-block;
    width: 7px;
    height: 7px;
    margin-right: 6px;
    border-radius: var(--ui-radius-full);
    background: #30d158;
  }

  .dot[data-state='working'] {
    animation: pulse 1.2s ease-in-out infinite;
  }

  @keyframes pulse {
    50% {
      opacity: 0.3;
    }
  }

  .act {
    display: grid;
    place-items: center;
    padding: 2px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: inherit;
    cursor: pointer;
  }

  .act:hover {
    color: var(--ui-text);
  }

  .act.stop:hover {
    color: #ff453a;
  }

  .confirm {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    white-space: nowrap;
  }

  .ask {
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
    text-decoration: underline;
  }

  .ask.yes {
    color: #ff453a;
  }

  .grow {
    flex: 1;
  }

  .model {
    white-space: nowrap;
  }

  :global(.meter) {
    display: grid;
    place-items: center;
    padding: 6px 0;
    border: 0;
    background: none;
    cursor: pointer;
  }

  .mark {
    position: absolute;
    top: -1px;
    width: 2px;
    height: 6px;
    background: var(--ui-text-2);
  }

  .hint {
    margin: 0;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .track {
    position: relative;
    display: block;
    width: 40px;
    height: 4px;
    overflow: hidden;
    border-radius: var(--ui-radius-full);
    background: var(--ui-divider);
  }

  .fill {
    display: block;
    height: 100%;
    border-radius: inherit;
    transition: width var(--ui-dur-fast), background var(--ui-dur-fast);
  }

  :global(.context) {
    display: flex;
    flex-direction: column;
    gap: 6px;
    color: var(--ui-text);
    font-size: var(--ui-text-xs);
  }

  :global(.context p) {
    margin: 0;
  }

  :global(.context .title) {
    font-weight: 600;
  }

  :global(.context .total) {
    display: flex;
    justify-content: space-between;
  }

  :global(.context .bar) {
    display: flex;
    gap: 1px;
    height: 8px;
    overflow: hidden;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-divider);
  }

  :global(.context .row) {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  :global(.context .swatch) {
    width: 8px;
    height: 8px;
    border-radius: 2px;
  }

  :global(.context .name) {
    flex: 1;
  }

  :global(.context .num) {
    font-variant-numeric: tabular-nums;
  }

  :global(.context .pct) {
    min-width: 32px;
    text-align: right;
    color: var(--ui-text-3);
  }
</style>
