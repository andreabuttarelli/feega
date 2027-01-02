<script lang="ts">
  import { holdOpen } from './open-panels';
  import Globe from '@lucide/svelte/icons/globe';
  import Clock from '@lucide/svelte/icons/clock';
  import GitCommit from '@lucide/svelte/icons/git-commit-horizontal';
  import { DeployTarget } from '../messages';
  import { agoOf } from './page-trail';
  import { pending } from './pending';
  import { PublishTrigger, TAB_LABEL, changesLabel, fixPrompt, hostOf, type Publish } from './publish-button';

  type Props = { publish: Publish; now?: () => number; oninfo: () => void; ondeploy: (target: DeployTarget) => Promise<unknown>; onagent: (prompt: string) => void; oncopy: (prompt: string) => void; onopen: (url: string) => void; plain?: boolean; disabled?: boolean; trigger?: PublishTrigger; summon?: number };

  let { publish, now = Date.now, oninfo, ondeploy, onagent, oncopy, onopen, plain = false, disabled = false, trigger = PublishTrigger.Button, summon = 0 }: Props = $props();
  let more = $state(false);
  let second = $state(false);

  let open = $state(false);
  let panelEl = $state<HTMLElement | null>(null);
  let triggerEl = $state<HTMLElement | null>(null);
  let lastSummon = 0;

  $effect(() => {
    if (!open) {
      return;
    }

    return holdOpen({ close: () => (open = false), inside: () => panelEl, ignore: () => [triggerEl] });
  });

  $effect(() => {
    if (summon <= lastSummon) {
      return;
    }
    lastSummon = summon;
    if (open) {
      return;
    }
    open = true;
    second = false;
    oninfo();
  });
  let tab = $state(DeployTarget.Production);

  const facts = $derived(publish.targets.find((one) => one.target === tab) ?? null);
  const failure = $derived(publish.failed?.target === tab ? publish.failed : null);
  const running = $derived(publish.running === tab);

  function toggle() {
    open = !open;
    second = false;
    if (open) {
      oninfo();
    }
  }
</script>

<div class="publish">
  {#if trigger === PublishTrigger.Button}<button type="button" class="publish-trigger" data-testid="publish-button" bind:this={triggerEl} aria-expanded={open} title="Deploy the site" {disabled} onclick={toggle}>{publish.running ? 'Publishing…' : 'Publish'}</button>{/if}

  {#if open}
    <div class="panel" data-testid="publish-panel" bind:this={panelEl}>
      {#if plain && second}
        <div class="plain-head">
          <button type="button" class="dots back" aria-label="back" data-testid="publish-back" onclick={() => (second = false)}>←</button>
          <strong>where to publish</strong>
        </div>
        <div class="plain-rows" role="tablist">
          {#each Object.values(DeployTarget) as target (target)}
            <button type="button" role="tab" class="plain-row" class:on={tab === target} aria-selected={tab === target} data-testid={`publish-tab-${target}`} onclick={() => (tab = target)}>{TAB_LABEL[target].toLowerCase()}</button>
          {/each}
        </div>
        {#if facts}<button type="button" class="copy" data-testid="publish-copy" onclick={() => oncopy(facts.prompt)}>copy for another agent</button>{/if}
      {:else if plain}
        <div class="plain-head">
          <strong>{facts?.ready ? [facts.url ? hostOf(facts.url) : null, facts.at ? agoOf(facts.at, now()) : 'never published', facts.changes !== null ? changesLabel(facts.changes) : null].filter(Boolean).join(' · ') : 'first time: your agent prepares it once'}</strong>
          <button type="button" class="dots" aria-label="more" data-testid="publish-more" onclick={() => (second = true)}>…</button>
        </div>
        {#if facts?.ready}
          {#if failure}<button type="button" class="fix" data-testid="publish-fix" onclick={() => onagent(fixPrompt(facts, failure))}>Ask your agent to fix it</button>{/if}
          <button type="button" class="primary" data-testid="publish-deploy" disabled={running} use:pending={() => ondeploy(tab)}>{running ? 'publishing…' : 'publish'}</button>
        {:else if facts}
          <button type="button" class="primary" data-testid="publish-agent" onclick={() => onagent(facts.prompt)}>prepare it</button>
        {/if}
      {:else}
      <div class="tabs" role="tablist">
        {#each Object.values(DeployTarget) as target (target)}
          <button type="button" role="tab" class="tab" class:on={tab === target} aria-selected={tab === target} data-testid={`publish-tab-${target}`} onclick={() => (tab = target)}>{TAB_LABEL[target]}</button>
        {/each}
      </div>
      {/if}

      {#if plain}{:else if facts?.ready}
        <div class="rows">
          {#if facts.url}<button type="button" class="row link" data-testid="publish-url" onclick={() => onopen(facts.url!)}><Globe size={16} />{hostOf(facts.url)}</button>{/if}
          <div class="row" data-testid="publish-last"><Clock size={16} />{facts.at ? `${agoOf(facts.at, now())}${facts.by ? ` · by ${facts.by}` : ''}` : 'Never deployed'}</div>
          {#if facts.changes !== null}<div class="row" data-testid="publish-changes"><GitCommit size={16} />{changesLabel(facts.changes)}</div>{/if}
        </div>
        {#if failure}
          <pre class="log" data-testid="publish-log">{failure.log.join('\n')}</pre>
          <button type="button" class="fix" data-testid="publish-fix" onclick={() => onagent(fixPrompt(facts, failure))}>Ask your agent to fix it</button>
        {/if}
        <button type="button" class="primary" data-testid="publish-deploy" disabled={running} use:pending={() => ondeploy(tab)}>{running ? 'Deploying…' : 'Deploy'}</button>
      {:else if facts}
        {#if plain}
          <p class="lead">first time: your agent prepares it once</p>
          <button type="button" class="primary" data-testid="publish-agent" onclick={() => onagent(facts.prompt)}>prepare it</button>
        {:else}
        <p class="lead">An agent writes the {TAB_LABEL[tab].toLowerCase()} deploy script for this site once. Then Deploy is one click.</p>
        <button type="button" class="primary" data-testid="publish-agent" onclick={() => onagent(facts.prompt)}>Ask your agent</button>
        <button type="button" class="copy" data-testid="publish-copy" onclick={() => oncopy(facts.prompt)}>Copy for your external agent</button>
        {/if}
      {/if}
    </div>
  {/if}
</div>

<style>
  .publish {
    position: relative;
    flex: none;
  }

  .publish-trigger {
    height: var(--topbar-control-h);
    padding: 0 12px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--sh-t12);
    font-weight: 500;
    cursor: pointer;
  }

  .publish-trigger:hover {
    background: var(--ui-input-hover);
  }

  .panel {
    position: absolute;
    top: calc(100% + 8px);
    right: 0;
    z-index: 50;
    width: 300px;
    padding: 12px;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 12px 32px rgb(0 0 0 / 0.28);
    display: flex;
    flex-direction: column;
    gap: 8px;
    font-size: var(--sh-t13);
  }

  .tabs {
    display: flex;
    gap: 4px;
    padding-bottom: 8px;
    border-bottom: 1px solid var(--ui-divider);
  }

  .tab {
    padding: 4px 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: inherit;
    font: inherit;
    font-weight: 500;
    opacity: 0.6;
    cursor: pointer;
  }

  .tab.on {
    background: var(--ui-hover, rgb(255 255 255 / 0.06));
    opacity: 1;
  }

  .rows {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 2px;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    opacity: 0.75;
    text-align: left;
  }

  .row.link {
    cursor: pointer;
  }

  .row.link:hover {
    opacity: 1;
  }

  .lead {
    margin: 0;
    opacity: 0.7;
    line-height: 1.45;
  }

  .primary {
    height: var(--sh-h32);
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-accent);
    color: #fff;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  .primary:disabled {
    opacity: 0.6;
    cursor: default;
  }

  .copy,
  .fix {
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    font-size: var(--sh-t12);
    opacity: 0.65;
    text-decoration: underline;
    cursor: pointer;
    align-self: center;
  }

  .log {
    margin: 0;
    max-height: 140px;
    overflow: auto;
    padding: 8px;
    border-radius: var(--ui-radius-sm);
    background: rgb(0 0 0 / 0.3);
    font-size: var(--sh-t11);
    white-space: pre-wrap;
  }

  .plain-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: var(--sh-t16);
  }

  .dots {
    width: var(--sh-h32);
    height: var(--sh-h32);
    border: 0;
    border-radius: 16px;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .dots:hover,
  .plain-row:hover {
    background: var(--ui-input-hover, rgb(255 255 255 / 0.08));
  }

  .plain-rows {
    display: flex;
    flex-direction: column;
  }

  .plain-row {
    min-height: var(--sh-h48);
    padding: 0 14px;
    border: 0;
    border-radius: 16px;
    background: none;
    color: inherit;
    font: inherit;
    font-size: var(--sh-t16);
    text-align: left;
    cursor: pointer;
  }

  .plain-row.on {
    background: var(--ui-input, rgb(255 255 255 / 0.06));
  }
</style>
