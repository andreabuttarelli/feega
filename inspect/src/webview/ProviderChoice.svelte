<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { AcpAgent } from '../host/ai/acp-agents';
  import { AiListReason, type AiCredits } from '../messages';
  import { CreditsLevel, FEEGA_AGENT, byPreference, creditsLineOf, needsSignIn } from './ai-view';

  const WELL_KNOWN = ['claude', 'codex', 'gemini', 'cursor', 'copilot'];
  const LINK = /^https?:/;
  const LOGO_PX = 20;

  type Props = { agents: AcpAgent[]; credits: AiCredits | null; onPhone: boolean; glyph: Snippet<[string, string, number]>; onuse: (id: string) => void; onsignin: () => void; onbuy: () => void; onopen: (url: string) => void; oncopy: (text: string) => void; oncheck: (reason: AiListReason) => void };

  let { agents, credits, onPhone, glyph, onuse, onsignin, onbuy, onopen, oncopy, oncheck }: Props = $props();

  let more = $state(false);
  let copied = $state<string | null>(null);

  const feega = $derived(agents.find((agent) => agent.id === FEEGA_AGENT));
  const offered = $derived(feega !== undefined && (feega.installed || needsSignIn(feega, credits)));
  const out = $derived(Boolean(feega?.installed) && creditsLineOf(credits).level === CreditsLevel.Out);
  const local = $derived(byPreference(agents.filter((agent) => agent.id !== FEEGA_AGENT)));
  const installed = $derived(local.filter((agent) => agent.installed));
  const missing = $derived(local.filter((agent) => !agent.installed));
  const listed = $derived(more ? missing : missing.filter((agent) => WELL_KNOWN.includes(agent.id)));
  const hidden = $derived(missing.length - listed.length);

  const copy = (agent: AcpAgent) => {
    oncopy(agent.install);
    copied = agent.id;
  };

  const useFeega = () => {
    if (!feega?.installed) {
      onsignin();
      return;
    }
    if (out) {
      onbuy();
      return;
    }
    onuse(FEEGA_AGENT);
  };
</script>

<svelte:window onfocus={() => oncheck(AiListReason.Focus)} />

<div class="providers" data-testid="provider-choice">
  <h2>who should I think with?</h2>
  {#if offered}
    <button type="button" class="pick feega" data-testid="provider-feega" onclick={useFeega}>
      {@render glyph(FEEGA_AGENT, 'Feega', LOGO_PX)}
      <span class="words">
        <span class="name">Feega <span class="tag">recommended</span></span>
        <span class="line">nothing to install. uses your Feega credits.</span>
        {#if feega?.installed}<span class="line" data-testid="provider-credits">{creditsLineOf(credits).text}</span>{/if}
      </span>
      <span class="action">{!feega?.installed ? 'sign in' : out ? 'add credits' : 'use'}</span>
    </button>
  {/if}
  {#if installed.length}
    <h3>installed</h3>
    <div class="grid">
      {#each installed as agent (agent.id)}
        <button type="button" class="pick" data-testid="provider-installed" data-agent={agent.id} onclick={() => onuse(agent.id)}>
          {@render glyph(agent.id, agent.label, LOGO_PX)}
          <span class="words"><span class="name">{agent.label}</span></span>
          <span class="action">use</span>
        </button>
      {/each}
    </div>
  {/if}
  {#if missing.length}
    <h3>not installed</h3>
    {#if onPhone}<span class="line" data-testid="provider-on-computer">install these on your computer. Feega works right here.</span>{/if}
    <div class="grid">
      {#each listed as agent (agent.id)}
        <div class="missing" data-testid="provider-missing" data-agent={agent.id}>
          {@render glyph(agent.id, agent.label, LOGO_PX)}
          <span class="words">
            <span class="name">{agent.label}</span>
            {#if !LINK.test(agent.install)}<code title={agent.install} data-testid="ai-install">{agent.install}</code>{/if}
          </span>
          {#if LINK.test(agent.install)}
            <button type="button" class="action" aria-label="How to install {agent.label}" data-testid="provider-page" onclick={() => onopen(agent.install)}>open page</button>
          {:else}
            <button type="button" class="action" aria-label="Copy the {agent.label} install command" data-testid="provider-copy" onclick={() => copy(agent)}>{copied === agent.id ? 'copied' : 'copy'}</button>
          {/if}
        </div>
      {/each}
    </div>
    <div class="foot">
      {#if hidden}<button type="button" data-testid="provider-more" onclick={() => (more = true)}>more ({hidden})</button>{/if}
      <button type="button" data-testid="provider-check" onclick={() => oncheck(AiListReason.Again)}>check again</button>
    </div>
  {/if}
</div>

<style>
  .providers {
    container-type: inline-size;
    display: flex;
    flex: none;
    flex-direction: column;
    gap: 8px;
    width: 100%;
    text-align: left;
  }

  h2,
  h3 {
    margin: 0;
  }

  h2 {
    font-size: 1.25em;
  }

  h3 {
    margin-top: 8px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    font-weight: 500;
  }

  .grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 6px;
  }

  @container (min-width: 560px) {
    .grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  .pick,
  .missing {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 44px;
    padding: 8px 12px;
    border: 1px solid transparent;
    border-radius: 14px;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    text-align: left;
  }

  .feega {
    border-color: var(--ui-accent);
  }

  .words {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .name {
    font-weight: 500;
  }

  .tag {
    margin-left: 6px;
    color: var(--ui-accent);
    font-size: var(--ui-text-xs);
  }

  .line,
  code {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  code {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    user-select: all;
  }

  button {
    cursor: pointer;
  }

  button.pick:hover {
    background: var(--ui-input-hover);
  }

  .action,
  .foot button {
    flex: none;
    min-height: 28px;
    padding: 4px 12px;
    border: 0;
    border-radius: 999px;
    background: var(--ui-input-hover);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
  }

  .action {
    display: grid;
    place-items: center;
  }

  .feega .action {
    background: var(--ui-accent);
    color: #fff;
  }

  .foot {
    display: flex;
    gap: 8px;
  }
</style>
