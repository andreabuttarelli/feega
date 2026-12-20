<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import KeyRound from '@lucide/svelte/icons/key-round';
  import { COLOR_ICONS } from './brand-icons';

  type Provider = {
    id: string;
    name: string;
    detail: string;
    badge: string;
    icon: string;
  };

  const PROVIDERS: readonly Provider[] = [
    { id: 'claude', name: 'Claude Code', detail: 'your subscription', badge: 'Connected', icon: COLOR_ICONS.Claude },
    { id: 'codex', name: 'Codex', detail: 'your subscription', badge: 'Connected', icon: COLOR_ICONS.Codex },
    { id: 'antigravity', name: 'Antigravity', detail: 'local agent', badge: 'Connected', icon: COLOR_ICONS.Antigravity },
    { id: 'opencode', name: 'OpenCode', detail: 'open source', badge: 'Installed', icon: COLOR_ICONS.OpenCode },
    { id: 'pi', name: 'Pi', detail: 'terminal agent', badge: 'Installed', icon: COLOR_ICONS.Pi },
    { id: 'kiro', name: 'Kiro', detail: 'ACP provider', badge: 'Installed', icon: COLOR_ICONS.Kiro }
  ];

  let selected = $state('claude');
</script>

<div class="bleed">
  <div class="sheet" aria-label="Feega provider settings">
    <div class="sheet-top">
      <span class="sheet-title"><KeyRound size={12} />Runs on</span>
      <span class="markup">your subscriptions &amp; keys</span>
    </div>

    <ul class="list">
      {#each PROVIDERS as item (item.id)}
        {@const active = selected === item.id}
        <li>
          <button type="button" class:active onclick={() => (selected = item.id)}>
            <span class="ico">{@html item.icon}</span>
            <span class="info">
              <strong>{item.name}</strong>
              <em>{item.detail}</em>
            </span>
            <span class="state" class:on={active}>
              {#if active}
                <Check size={11} />Active
              {:else}
                {item.badge}
              {/if}
            </span>
          </button>
        </li>
      {/each}
    </ul>
  </div>
</div>

<style>
  .bleed {
    display: grid;
    padding: 4px 0 0 22px;
    overflow: hidden;
  }

  .sheet {
    display: grid;
    align-content: start;
    width: calc(100% + 44px);
    min-height: calc(100% + 18px);
    overflow: hidden;
    border-radius: 12px 0 0 0;
    background: #181818;
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.5);
    font-family: var(--sx-font);
  }

  .sheet-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 11px 58px 11px 14px;
    background: #1f1f1f;
  }

  .sheet-title {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    font-weight: 500;
    color: var(--site-ink);
  }

  .markup {
    padding: 2px 8px;
    border-radius: 999px;
    background: rgba(255, 81, 0, 0.16);
    font-size: 9.5px;
    color: #ff8a57;
    white-space: nowrap;
  }

  .list {
    display: grid;
    margin: 0;
    padding: 6px;
    list-style: none;
    gap: 2px;
  }

  li button {
    display: flex;
    align-items: center;
    gap: 11px;
    width: 100%;
    padding: 9px 56px 9px 10px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--site-ink);
    font-family: inherit;
    text-align: left;
    cursor: pointer;
    transition: background 0.15s ease;
  }

  li button:hover {
    background: rgba(255, 255, 255, 0.04);
  }

  li button.active {
    background: #262626;
  }

  .ico {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    flex: none;
    border-radius: 7px;
    background: rgba(255, 255, 255, 0.05);
  }

  .ico :global(svg) {
    width: 17px;
    height: 17px;
  }

  .info {
    display: grid;
    flex: 1;
    min-width: 0;
    gap: 1px;
  }

  strong {
    font-size: 13px;
    font-weight: 500;
    letter-spacing: -0.02em;
    color: var(--site-ink);
  }

  em {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-style: normal;
    font-size: 10px;
    color: rgba(240, 238, 233, 0.48);
  }

  .state {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px 8px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.06);
    font-size: 9.5px;
    color: rgba(240, 238, 233, 0.6);
    white-space: nowrap;
  }

  .state.on {
    background: rgba(48, 164, 108, 0.2);
    color: #4ade80;
  }

  @media (min-width: 900px) {
    .bleed {
      padding: 4px 0 0 26px;
    }
  }
</style>
