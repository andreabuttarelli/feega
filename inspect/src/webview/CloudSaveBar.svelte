<script lang="ts">
  import { onMount } from 'svelte';
  import { act, barOf, type CloudStatus } from './cloud-bar';

  type Props = { project: string; onheight: (px: number) => void };

  let { project, onheight }: Props = $props();

  const POLL_MS = 10_000;
  const BAR_PX = 36;

  let status = $state<CloudStatus | null>(null);
  const bar = $derived(status?.bar ?? null);

  async function load() {
    status = await barOf(project);
  }

  $effect(() => {
    onheight(bar?.kind === 'bar' ? BAR_PX : 0);
  });

  onMount(() => {
    void load();
    const timer = setInterval(load, POLL_MS);

    return () => clearInterval(timer);
  });

  const click = async (action: Parameters<typeof act>[0]) => {
    if (status) {
      await act(action, project, status, { open: (url) => window.open(url, '_blank'), here: location.pathname });
      await load();
    }
  };
</script>

{#if bar?.kind === 'bar'}
  <div class="bar" role="alert" data-testid="cloud-save-bar" style:height="{BAR_PX}px">
    <span>{bar.text}</span>
    {#if bar.button}<button type="button" data-testid="cloud-save-bar-button" onclick={() => click(bar.button!.action)}>{bar.button.label}</button>{/if}
    {#if bar.extra}<button type="button" data-testid="cloud-save-bar-download" onclick={() => click(bar.extra!.action)}>{bar.extra.label}</button>{/if}
  </div>
{/if}

<style>
  .bar {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    width: 100%;
    padding: 0 16px;
    overflow: hidden;
    background: #d92d20;
    color: #fff;
    font-size: var(--ui-text-sm, 13px);
    white-space: nowrap;
  }

  button {
    flex: none;
    padding: 2px 12px;
    border: 1px solid #fff;
    border-radius: 999px;
    background: transparent;
    color: #fff;
    font: inherit;
    cursor: pointer;
  }
</style>
