<script lang="ts">
  import Search from '@lucide/svelte/icons/search';
  import { COLOR_ICONS } from './brand-icons';

  type AppRow = {
    name: string;
    category: string;
    tools: string;
    icon: string;
    connected: boolean;
  };

  const APPS: readonly AppRow[] = [
    { name: 'PostHog', category: 'Analytics', tools: '14 MCP tools', icon: COLOR_ICONS.PostHog, connected: true },
    { name: 'Figma', category: 'Design', tools: '9 MCP tools', icon: COLOR_ICONS.Figma, connected: true },
    { name: 'Linear', category: 'Issues', tools: '11 MCP tools', icon: COLOR_ICONS.Linear, connected: true },
    { name: 'Slack', category: 'Alerts', tools: '8 MCP tools', icon: COLOR_ICONS.Slack, connected: true },
    { name: 'GitHub', category: 'Repo & PRs', tools: '18 MCP tools', icon: COLOR_ICONS.GitHub, connected: true },
    { name: 'Google Analytics', category: 'Traffic', tools: '6 MCP tools', icon: COLOR_ICONS.GoogleAnalytics, connected: true }
  ];

  const CHIPS = ['All', 'Analytics', 'Design', 'Code'] as const;
</script>

<div class="bleed">
  <div class="dialog" aria-label="Feega Connect apps dialog">
    <div class="top">
      <div class="title-row">
        <strong>Connect apps</strong>
        <span class="count">{APPS.length} connected</span>
      </div>
      <div class="search" aria-hidden="true">
        <Search size={11} />
        <span>Search 40+ integrations...</span>
      </div>
      <div class="chips" aria-hidden="true">
        {#each CHIPS as chip, i (chip)}
          <span class:on={i === 0}>{chip}</span>
        {/each}
      </div>
    </div>

    <ul class="rows">
      {#each APPS as app (app.name)}
        <li>
          <span class="ico">{@html app.icon}</span>
          <span class="meta">
            <b>{app.name}</b>
            <em>{app.category} · {app.tools}</em>
          </span>
          <span class="toggle" aria-hidden="true"><i></i></span>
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

  .dialog {
    display: grid;
    align-content: start;
    width: calc(100% + 52px);
    min-height: calc(100% + 20px);
    overflow: hidden;
    border-radius: 12px 0 0 0;
    background: #181818;
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.5);
    color: var(--site-ink);
    font-family: var(--sx-font);
  }

  .top {
    display: grid;
    gap: 8px;
    padding: 12px 64px 10px 14px;
    background: #1f1f1f;
  }

  .title-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .title-row strong {
    font-size: 12.5px;
    font-weight: 500;
    color: var(--site-ink);
  }

  .count {
    font-size: 9.5px;
    color: #4ade80;
  }

  .search {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 26px;
    padding: 0 9px;
    border-radius: 7px;
    background: #141414;
    font-size: 11px;
    color: rgba(240, 238, 233, 0.38);
  }

  .chips {
    display: flex;
    gap: 5px;
  }

  .chips span {
    padding: 2px 8px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.05);
    font-size: 10px;
    color: rgba(240, 238, 233, 0.56);
  }

  .chips span.on {
    background: var(--site-ink);
    color: #111;
    font-weight: 600;
  }

  .rows {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px;
    margin: 0;
    padding: 10px 14px 14px;
    list-style: none;
  }

  li {
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 8px 10px;
    border-radius: 8px;
    background: #222222;
  }

  .ico {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    flex: none;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.05);
  }

  .ico :global(svg) {
    width: 16px;
    height: 16px;
  }

  .meta {
    display: grid;
    flex: 1;
    min-width: 0;
    gap: 1px;
  }

  b {
    font-size: 12px;
    font-weight: 500;
    color: var(--site-ink);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  em {
    font-style: normal;
    font-size: 9px;
    color: rgba(240, 238, 233, 0.46);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .toggle {
    display: inline-flex;
    align-items: center;
    justify-content: flex-end;
    width: 24px;
    height: 14px;
    flex: none;
    padding: 2px;
    border-radius: 999px;
    background: #30a46c;
    box-sizing: border-box;
  }

  .toggle i {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #fff;
  }

  @media (min-width: 900px) {
    .bleed {
      padding: 4px 0 0 26px;
    }
  }
</style>
