<script lang="ts">
  import { _ } from 'svelte-i18n';
  import AppHead from '$lib/components/app/AppHead.svelte';
  import BoardsState from '$lib/components/app/BoardsState.svelte';
  import { LoadState } from '$lib/web-boards/load';
  import { boardsPathOf } from '$lib/projects/paths';
  import { boardFileUrl } from '$lib/web-boards/types';

  let { data } = $props();

  const list = $derived(data.list.state === LoadState.Ready ? data.list.data : null);
</script>

<svelte:head><title>Boards · Feega</title></svelte:head>

<div class="boards" data-testid="boards">
  <AppHead title={list ? `${list.project.name} · ${$_('app.boards.title')}` : $_('app.boards.title')} />

  {#if data.list.state !== LoadState.Ready}
    <BoardsState state={data.list.state} />
  {:else if !list?.boards.length}
    <BoardsState state="empty" edit={list?.project.edit} />
  {:else}
    {#if list.project.edit}
      <a class="edit" href={list.project.edit} data-sveltekit-reload data-testid="boards-edit">{$_('app.boards.edit')}</a>
    {/if}
    <ul class="grid">
      {#each list.boards as board (board.id)}
        <li>
          <a class="board" href={`${boardsPathOf(data.id)}/${board.id}`} data-testid="board-card">
            <span class="shot">
              {#if board.picture}
                <img src={boardFileUrl(data.id, board.id, board.picture)} alt="" loading="lazy" decoding="async" />
              {:else}
                <span class="initial" aria-hidden="true">{board.title.charAt(0).toUpperCase()}</span>
              {/if}
            </span>
            <span class="name">{board.title}</span>
            <span class="count">{$_('app.boards.count', { values: { count: board.count } })}</span>
          </a>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .edit {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    margin-bottom: 18px;
    padding: 0 22px;
    border-radius: 999px;
    background: var(--sx-accent);
    color: #fff;
    font-size: 15px;
    font-weight: 600;
    text-decoration: none;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
    gap: 14px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    min-width: 0;
  }

  .board {
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border: 1px solid var(--sx-line);
    border-radius: var(--sx-radius-xl);
    background: var(--fd-card);
    color: #fff;
    text-decoration: none;
  }

  .board:hover {
    border-color: var(--sx-line-strong);
    background: var(--fd-card-hover);
  }

  .shot {
    display: grid;
    place-items: center;
    aspect-ratio: 16 / 10;
    overflow: hidden;
    background: var(--fd-card-hover);
  }

  .shot img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top;
  }

  .initial {
    font-size: 56px;
    color: var(--sx-ink-2);
  }

  .name {
    overflow: hidden;
    padding: 16px 20px 0;
    font-size: 20px;
    letter-spacing: var(--sx-track-title);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .count {
    padding: 4px 20px 18px;
    font-size: 13px;
    color: var(--sx-ink-2);
  }

  @media (max-width: 767.98px) {
    .grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
