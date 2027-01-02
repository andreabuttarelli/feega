<script lang="ts">
  import { Popover } from 'bits-ui';
  import WorkingDot from './WorkingDot.svelte';
  import { elapsedText, ownedBy } from './background-agents';
  import { BACKGROUND_KINDS, Placement, workingLine } from './background-kinds';
  import { background, backgroundItems, backgroundPorts } from './background.svelte';

  type Props = { placement: Placement; chat?: string | null };

  let { placement, chat = null }: Props = $props();

  const TICK_MS = 1000;

  let open = $state(false);
  let now = $state(Date.now());

  const items = $derived(placement === Placement.Chat ? ownedBy(backgroundItems(), chat) : backgroundItems());
  const label = $derived(workingLine(items));

  $effect(() => {
    if (!open) {
      return;
    }
    now = Date.now();
    const timer = setInterval(() => (now = Date.now()), TICK_MS);

    return () => clearInterval(timer);
  });

  $effect(() => {
    if (items.length === 0) {
      open = false;
    }
  });
</script>

{#if items.length > 0}
  <Popover.Root bind:open>
    <Popover.Trigger class={placement === Placement.Chat ? 'bg-line' : 'bg-rail'} aria-label={label} title={label} data-testid="background-indicator" data-placement={placement}>
      {#if placement === Placement.Chat}
        <span class="bg-shimmer">{label}</span>
      {:else}
        <WorkingDot />
        <span class="bg-count" data-testid="background-count">{items.length}</span>
      {/if}
    </Popover.Trigger>
    <Popover.Portal>
      <Popover.Content class="agent-menu bg-menu" align="start" side={placement === Placement.Chat ? 'top' : 'right'} sideOffset={6} collisionPadding={8} data-testid="background-menu">
        <p class="bg-head"><span class="bg-shimmer">{label}</span></p>
        {#if background.awake}
          <p class="bg-head" data-testid="background-awake">Keeping your {background.awake} awake</p>
        {/if}
        {#each items as item (item.id)}
          {@const rule = BACKGROUND_KINDS[item.kind]}
          {@const stop = rule.stop(item)}
          <div class="bg-row" data-testid="background-row" data-kind={item.kind}>
            <button type="button" class="bg-open" data-testid="background-open" onclick={() => ((open = false), backgroundPorts.show(item))}>
              <rule.icon size={20} />
              <span class="bg-main">
                <span class="bg-title">{item.title}</span>
                <span class="bg-meta" data-testid="background-meta">{rule.label} · {item.parent} · {elapsedText(now - item.startedAt)}</span>
                <span class="bg-status" data-testid="background-status">{item.status}</span>
              </span>
            </button>
            {#if stop}
              <button type="button" class="bg-stop" aria-label={`Stop ${item.title}`} data-testid="background-stop" onclick={() => backgroundPorts.send(stop)}>Stop</button>
            {/if}
          </div>
        {/each}
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>
{/if}

<style>
  .bg-shimmer {
    background: linear-gradient(100deg, var(--ui-text-2) 30%, var(--ui-text) 50%, var(--ui-text-2) 70%) 0 0 / 200% 100%;
    background-clip: text;
    -webkit-background-clip: text;
    color: transparent;
    animation: bg-shimmer 1.4s linear infinite;
  }

  @keyframes bg-shimmer {
    from {
      background-position: 100% 0;
    }

    to {
      background-position: -100% 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .bg-shimmer {
      background: none;
      color: inherit;
      -webkit-text-fill-color: currentColor;
      animation: none;
    }
  }

  .bg-count {
    font-size: var(--ui-text-xs);
    font-variant-numeric: tabular-nums;
    line-height: 1;
  }

  :global(.bg-line) {
    align-self: flex-start;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--chat-text-aux);
    font-weight: 400;
    cursor: pointer;
  }

  :global(.bg-line:hover) {
    text-decoration: underline;
  }

  :global(.bg-rail) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-md, 8px);
    background: color-mix(in srgb, var(--ui-text) 6%, transparent);
    color: var(--ui-text);
    cursor: pointer;
  }

  :global(.bg-rail:hover),
  :global(.bg-rail[data-state='open']) {
    background: color-mix(in srgb, var(--ui-text) 10%, transparent);
  }

  :global(.bg-menu) {
    min-width: 280px;
    max-width: 340px;
    max-height: calc(var(--bits-popover-content-available-height) - 2 * 4px);
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  .bg-head {
    margin: 4px 8px 2px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .bg-row {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .bg-open {
    display: flex;
    flex: 1;
    align-items: flex-start;
    gap: 8px;
    min-width: 0;
    padding: 6px 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .bg-open:hover {
    background: var(--ui-input-hover);
  }

  .bg-open :global(svg) {
    flex: none;
    width: var(--sh-icon);
    height: var(--sh-icon);
    color: var(--ui-text-2);
  }

  .bg-main {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
  }

  .bg-title,
  .bg-meta,
  .bg-status {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .bg-meta,
  .bg-status {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .bg-stop {
    flex: none;
    height: 24px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input-hover);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .bg-stop:hover {
    background: color-mix(in srgb, var(--ui-text) 16%, transparent);
  }
</style>
