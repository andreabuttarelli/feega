<script lang="ts">
  import { act } from './cloud-bar';
  import { askCloud, cloudWork } from './cloud-work-state.svelte';

  type Props = { onheight: (px: number) => void; onopen: (url: string) => void };

  let { onheight, onopen }: Props = $props();

  let height = $state(0);
  const work = $derived(cloudWork.work);
  const bar = $derived(work?.bar?.kind === 'bar' ? work.bar : null);
  const buttons = $derived(bar ? [{ button: bar.button, testid: 'cloud-save-bar-button' }, { button: bar.extra, testid: 'cloud-save-bar-download' }] : []);

  $effect(() => {
    onheight(bar ? height : 0);
    document.documentElement.style.setProperty('--cloud-bar', `${bar ? height : 0}px`);
  });
</script>

{#if work && bar}
  <div class="bar" role="alert" data-testid="cloud-save-bar" bind:offsetHeight={height}>
    <span>{bar.text}</span>
    {#each buttons as { button, testid } (testid)}
      {#if button}<button type="button" data-testid={testid} disabled={cloudWork.pending !== null} onclick={() => act(button.action, work, { ask: askCloud, open: onopen })}>{button.label}</button>{/if}
    {/each}
    {#if cloudWork.said?.url}<a href={cloudWork.said.url} target="_blank" rel="noreferrer">Open it</a>{/if}
  </div>
{/if}

<style>
  .bar {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    gap: 6px 12px;
    min-height: 36px;
    width: 100%;
    padding: calc(4px + env(safe-area-inset-top)) 16px 4px;
    background: #d92d20;
    color: #fff;
    font-size: var(--ui-text-sm, 13px);
    text-align: center;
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

  button:disabled {
    opacity: 0.6;
    cursor: default;
  }

  a {
    color: #fff;
  }
</style>
