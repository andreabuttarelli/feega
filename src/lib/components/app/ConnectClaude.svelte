<script lang="ts">
  import { _ } from 'svelte-i18n';
  import CheckIcon from '@lucide/svelte/icons/check';
  import CopyIcon from '@lucide/svelte/icons/copy';
  import PlusIcon from '@lucide/svelte/icons/plus';
  import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
  import FeegaMark from '$lib/components/FeegaMark.svelte';
  import { LOGO_PATHS } from '../../../../packages/desktop-ui/src/logos';
  import { claudeConnectorLink } from '../../../../packages/connect/src/connect';
  import { CONNECT_TABS, COPY_BOXES, COPY_TABS, ConnectTab } from './connect-tabs';

  const COPIED_MS = 1500;
  const CLAUDE_ORANGE = '#D97757';
  const CLAUDE_MARK_PX = 26;
  const FEEGA_MARK_PX = 36;

  let tab = $state<ConnectTab>(ConnectTab.ClaudeAi);
  let copiedId = $state<string | null>(null);

  async function copy(id: string, lines: string[]) {
    await navigator.clipboard.writeText(lines.join('\n'));
    copiedId = id;
    setTimeout(() => (copiedId = null), COPIED_MS);
  }
</script>

{#snippet box(id: string, lines: string[])}
  <div class="box">
    <p class="label">{$_(`app.connect.${id}`)}<span>{$_(`app.connect.${id}Hint`)}</span></p>
    <div class="code">
      <code>{#each lines as line (line)}<span>{line}</span>{/each}</code>
      <button type="button" data-testid="connect-copy" aria-label={copiedId === id ? $_('app.connect.copied') : $_('app.connect.copy')} title={copiedId === id ? $_('app.connect.copied') : $_('app.connect.copy')} onclick={() => copy(id, lines)}>
        {#if copiedId === id}<CheckIcon size={14} aria-hidden="true" /><span>{$_('app.connect.copied')}</span>{:else}<CopyIcon size={14} aria-hidden="true" />{/if}
      </button>
    </div>
  </div>
{/snippet}

<section class="connect" data-testid="connect-claude">
  <div class="logos" data-testid="connect-logos">
    <span class="mark feega"><FeegaMark size={FEEGA_MARK_PX} /></span>
    <span class="glyph" data-testid="connect-link-glyph"><PlusIcon size={16} aria-hidden="true" /></span>
    <span class="mark claude">
      <svg viewBox="0 0 24 24" width={CLAUDE_MARK_PX} height={CLAUDE_MARK_PX} fill={CLAUDE_ORANGE} aria-hidden="true" focusable="false"><path d={LOGO_PATHS.Claude} /></svg>
    </span>
  </div>

  <h2>{$_('app.connect.title')}</h2>
  <p class="lead">{$_('app.connect.lead')}</p>

  <div class="tabs" role="tablist">
    {#each CONNECT_TABS as item (item.id)}
      <button type="button" role="tab" id="connect-tab-{item.id}" aria-selected={tab === item.id} aria-controls="connect-panel-{item.id}" onclick={() => (tab = item.id)}>{$_(item.label)}</button>
    {/each}
  </div>

  <div class="panel" role="tabpanel" id="connect-panel-{ConnectTab.ClaudeAi}" aria-labelledby="connect-tab-{ConnectTab.ClaudeAi}" hidden={tab !== ConnectTab.ClaudeAi}>
    <p class="note">{$_('app.connect.claudeAiHint')}</p>
    <a class="add" href={claudeConnectorLink()} target="_blank" rel="noopener noreferrer" data-testid="add-to-claude">
      {$_('app.connect.addToClaude')}
      <ExternalLinkIcon size={14} aria-hidden="true" />
    </a>
  </div>

  {#each COPY_TABS as id (id)}
    <div class="panel" role="tabpanel" id="connect-panel-{id}" aria-labelledby="connect-tab-{id}" hidden={tab !== id}>
      {#each COPY_BOXES[id] as item (item.id)}
        {@render box(item.id, item.lines)}
      {/each}
    </div>
  {/each}
</section>

<style>
  .connect {
    margin-top: 28px;
    padding: 24px;
    border: 1px solid var(--sx-line);
    border-radius: var(--sx-radius-xl);
    background: var(--fd-card);
    color: #fff;
  }

  .logos {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 20px;
  }

  .mark {
    display: grid;
    place-items: center;
    box-sizing: border-box;
    width: 48px;
    height: 48px;
    padding: 0;
    border-radius: 14px;
    line-height: 0;
  }

  .mark :global(svg) {
    display: block;
    margin: 0;
  }

  .mark.feega {
    border: 1px solid rgb(255 81 0 / 0.35);
    background: var(--sx-tint-accent);
  }

  .mark.claude {
    border: 1px solid rgb(217 119 87 / 0.35);
    background: rgb(217 119 87 / 0.1);
  }

  .glyph {
    display: grid;
    place-items: center;
    color: var(--sx-ink-3);
  }

  h2 {
    margin: 0 0 8px;
    font-size: 26px;
    font-weight: var(--sx-w-body);
    letter-spacing: var(--sx-track-title);
    line-height: 1.05;
    text-transform: lowercase;
  }

  .lead {
    max-width: 560px;
    margin: 0 0 20px;
    font-size: 14px;
    line-height: 1.5;
    color: var(--sx-ink-2);
  }

  .tabs {
    display: inline-flex;
    max-width: 100%;
    margin-bottom: 16px;
    padding: 3px;
    border-radius: 999px;
    background: rgb(255 255 255 / 0.06);
    overflow-x: auto;
  }

  .tabs button {
    flex: none;
    height: 32px;
    padding: 0 14px;
    border: 0;
    border-radius: 999px;
    background: none;
    font: inherit;
    font-size: 13px;
    color: var(--sx-ink-2);
    cursor: pointer;
    white-space: nowrap;
  }

  .tabs button:hover {
    color: #fff;
  }

  .tabs button[aria-selected='true'] {
    background: var(--sx-pill);
    color: #fff;
  }

  .panel {
    display: grid;
    gap: 16px;
    justify-items: start;
  }

  .panel[hidden] {
    display: none;
  }

  .note {
    max-width: 520px;
    margin: 0;
    font-size: 14px;
    line-height: 1.5;
    color: var(--sx-ink-2);
  }

  .add {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    height: 40px;
    padding: 0 18px;
    border-radius: 999px;
    background: var(--sx-blue);
    font-size: 14px;
    color: #fff;
    text-decoration: none;
    white-space: nowrap;
  }

  .add:hover {
    background: #2a6bff;
  }

  .add:focus-visible,
  button:focus-visible {
    outline: 2px solid var(--sx-accent);
    outline-offset: 2px;
  }

  .box {
    display: grid;
    gap: 8px;
    justify-self: stretch;
    min-width: 0;
  }

  .label {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 10px;
    margin: 0;
    font-size: 14px;
    font-weight: 600;
  }

  .label span {
    font-weight: 400;
    color: var(--sx-ink-3);
  }

  .code {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    padding: 8px 8px 8px 14px;
    border: 1px solid var(--sx-line);
    border-radius: var(--sx-radius-lg);
    background: rgb(0 0 0 / 0.3);
  }

  code {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    font-family: var(--sx-mono);
    font-size: 13px;
    line-height: 1.5;
    overflow-x: auto;
    white-space: nowrap;
  }

  .code button {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-width: 30px;
    height: 30px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--sx-radius-md);
    background: none;
    font: inherit;
    font-size: 12px;
    color: var(--sx-ink-2);
    cursor: pointer;
  }

  .code button:hover {
    background: var(--sx-hover);
    color: #fff;
  }
</style>
