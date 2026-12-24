<script lang="ts">
  import AgentAvatar from './AgentAvatar.svelte';
  import PersonFace from './PersonFace.svelte';
  import { Badge } from './agent-badge';
  import { Doer, type Folder, type Mark } from './who-working';

  type Props = { project: string; folders: Folder[]; current: string | null; account: string; onopen: (route: string) => void };

  const FEEGO_PROVIDER = 'feega';

  let { project, folders, current, account, onopen }: Props = $props();

  const busy = $derived(folders.filter((folder) => folder.doing !== null));
  const quiet = $derived(folders.filter((folder) => folder.doing === null));
  const nameOf = (mark: Mark): string => (mark.worker === Doer.Agent ? mark.name : '');
</script>

<nav class="who" aria-label="Who is working where" data-testid="who-working">
  <h1>{project}</h1>
  {#if busy.length}<p class="label">who is working where</p>{/if}
  <ul>
    {#each busy as folder (folder.key)}
      {@const doing = folder.doing!}
      <li>
        <button type="button" class="row" class:on={folder.route === current} disabled={folder.route === null} onclick={() => folder.route && onopen(folder.route)} data-testid="who-row" data-worker={doing.worker}>
          <span class="stack"><span class="name">{folder.title ?? folder.label}</span>{#if folder.title}<span class="path">{folder.route}</span>{/if}</span>
          <span class="what">{doing.what}</span>
          {#if doing.worker === Doer.Feego}
            <AgentAvatar seed="designer" provider={FEEGO_PROVIDER} label="Feego" size={22} badge={Badge.Hidden} still />
          {:else if doing.worker === Doer.You}
            <PersonFace name={account} />
          {:else if doing.worker === Doer.Agent}
            <PersonFace name={nameOf(doing)} />
          {:else}
            <span class="unknown" aria-hidden="true">?</span>
          {/if}
        </button>
      </li>
    {/each}
  </ul>
  {#if busy.length && quiet.length}<p class="label">quiet</p>{/if}
  <ul>
    {#each quiet as folder (folder.key)}
      <li>
        <button type="button" class="row quiet" class:on={folder.route === current} disabled={folder.route === null} title={folder.route ?? folder.key} onclick={() => folder.route && onopen(folder.route)} data-testid="who-row">
          <span class="stack"><span class="name">{folder.title ?? folder.label}</span>{#if folder.title}<span class="path">{folder.route}</span>{/if}</span>
        </button>
      </li>
    {/each}
  </ul>
</nav>

<style>
  .who {
    display: flex;
    flex-direction: column;
    gap: 2px;
    height: 100%;
    padding: 22px 14px;
    overflow: auto;
  }

  h1 {
    margin: 0;
    padding: 0 10px 14px;
    font-size: 25px;
    font-weight: 500;
    letter-spacing: -0.045em;
    color: var(--ui-text);
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .label {
    margin: 0;
    padding: 16px 10px 6px;
    font-size: 13.5px;
    color: var(--ui-text-3);
  }

  .stack {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .path {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 12px;
    color: var(--ui-text-3);
  }

  .row {
    display: flex;
    align-items: center;
    gap: 9px;
    width: 100%;
    padding: 8px 10px;
    border: 0;
    border-radius: 12px;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: 15.5px;
    text-align: left;
    cursor: pointer;
  }

  .row:hover:not(:disabled) {
    background: var(--ui-input);
  }

  .row.on {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .row:disabled {
    cursor: default;
  }

  .name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--ui-text);
  }

  .what {
    margin-left: auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 13px;
    color: var(--ui-text-3);
  }

  .unknown {
    display: grid;
    place-items: center;
    flex: none;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: var(--ui-input-hover);
    font-size: 12px;
    font-weight: 600;
    color: var(--ui-text-2);
  }
</style>
