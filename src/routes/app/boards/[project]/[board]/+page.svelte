<script lang="ts">
  import { _ } from 'svelte-i18n';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import BoardsState from '$lib/components/app/BoardsState.svelte';
  import { boardsPathOf } from '$lib/projects/paths';
  import { LoadState, loadBoards } from '$lib/web-boards/load';
  import { loadReader } from '$lib/web-boards/reader';
  import { BOARDS_API, type BoardSources } from '$lib/web-boards/types';

  let { data } = $props();

  const open = $derived(data.open.state === LoadState.Ready ? data.open.data : null);

  const filesReader = async () => {
    const found = await loadBoards<BoardSources>(fetch, `${BOARDS_API}/${data.board}/source?${new URLSearchParams({ project: data.id })}`);
    const files = found.state === LoadState.Ready ? found.data.files : {};

    return async (path: string) => files[path] ?? null;
  };
</script>

<svelte:head><title>{open?.board.title ?? 'Board'} · Feega</title></svelte:head>

<div class="full">
  <header>
    <a class="back" href={boardsPathOf(data.id)} aria-label={$_('app.boards.allBoards')} data-testid="boards-back"><ArrowLeft size={20} /></a>
    <h1>{open?.board.title ?? ''}</h1>
    {#if open?.project.edit}
      <a class="edit" href={open.project.edit} data-sveltekit-reload data-testid="board-edit">{$_('app.boards.edit')}</a>
    {/if}
  </header>

  <main>
    {#if data.open.state !== LoadState.Ready}
      <BoardsState state={data.open.state} />
    {:else if open}
      {#await loadReader() then Reader}
        {#key open.board.id}
          <Reader board={open.board} shots={open.shots} tooLarge={open.tooLarge} read={filesReader} />
        {/key}
      {:catch}
        <BoardsState state={LoadState.Failed} />
      {/await}
    {/if}
  </main>
</div>

<style>
  .full {
    position: fixed;
    inset: 0;
    z-index: 100;
    display: flex;
    flex-direction: column;
    background: #080808;
    color: #fff;
  }

  header {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: max(10px, env(safe-area-inset-top)) 14px 10px;
  }

  h1 {
    flex: 1;
    min-width: 0;
    margin: 0;
    overflow: hidden;
    font-size: 18px;
    font-weight: 500;
    letter-spacing: -0.02em;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .back {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: 999px;
    background: #1f1f1f;
    color: #fff;
  }

  .edit {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding: 0 22px;
    border-radius: 999px;
    background: var(--sx-accent, #ff5100);
    color: #fff;
    font-size: 15px;
    font-weight: 600;
    text-decoration: none;
  }

  main {
    position: relative;
    flex: 1;
    min-height: 0;
  }
</style>
