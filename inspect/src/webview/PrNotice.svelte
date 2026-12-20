<script lang="ts">
  import { ToHost } from '../messages';
  import { ai } from './ai-state.svelte';
  import { git } from './git-state.svelte';
  import { prNoticeOf } from './git-view';
  import { toHost } from './host';

  let { onai }: { onai: () => void } = $props();

  const notice = $derived(prNoticeOf(git.pr));
  const agent = $derived(ai.agents.find((a) => a.installed && a.id === ai.agent) ?? ai.agents.find((a) => a.installed) ?? null);

  $effect(() => {
    toHost({ kind: ToHost.GitPr });
  });

  function resolve() {
    if (agent) {
      toHost({ kind: ToHost.GitResolvePr, agent: agent.id });
    }
    onai();
  }
</script>

{#if notice}
  <div class="pr" role="status" data-testid="pr-notice">
    <div class="head">
      <a class="text" href={notice.url} data-testid="pr-text">{notice.text}</a>
      <button type="button" data-testid="pr-resolve" disabled={!agent} onclick={resolve}>{agent ? `Resolve with ${agent.label}` : 'Install an agent'}</button>
    </div>
    <ul data-testid="pr-files">
      {#each notice.files as file (file)}<li>{file}</li>{/each}
    </ul>
  </div>
{/if}

<style>
  .pr {
    display: flex;
    flex: none;
    flex-direction: column;
    gap: var(--ui-space-2);
    margin: 0 var(--ui-space-3) var(--ui-space-2);
    padding: var(--ui-space-2) var(--ui-space-3);
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
    box-shadow: inset 0 0 0 1px var(--ui-accent);
    font-size: var(--ui-text-sm);
  }

  .head {
    display: flex;
    align-items: center;
    gap: var(--ui-space-2);
  }

  .text {
    flex: 1;
    min-width: 0;
    color: var(--ui-text);
    font-weight: 600;
    text-decoration: none;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
    color: var(--ui-muted);
    font-family: var(--ui-mono);
  }

  button {
    flex: none;
    height: var(--ui-hit);
    padding: 0 var(--ui-space-3);
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font: inherit;
    font-weight: 500;
    cursor: pointer;
  }

  button:disabled {
    opacity: 0.45;
    cursor: default;
  }
</style>
