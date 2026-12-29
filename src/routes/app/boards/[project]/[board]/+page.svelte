<script lang="ts">
  import { _ } from 'svelte-i18n';
  import BoardBar from '$lib/components/app/BoardBar.svelte';
  import BoardEditor from '$lib/components/app/BoardEditor.svelte';
  import BoardNote from '$lib/components/app/BoardNote.svelte';
  import BoardsState from '$lib/components/app/BoardsState.svelte';
  import { LoadState, loadBoards } from '$lib/web-boards/load';
  import { loadReader } from '$lib/web-boards/reader';
  import { BOARDS_API, Editing, type BoardSources } from '$lib/web-boards/types';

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
  {#if open?.editing?.how === Editing.Here}
    {#key open}
      <BoardEditor project={data.id} user={data.profile.email} {open} />
    {/key}
  {:else}
    <BoardBar project={data.id} open={open?.project.edit ?? null}>
      <h1>{open?.board.title ?? ''}</h1>
    </BoardBar>
    {#if open?.editing?.how === Editing.InCloud}
      <BoardNote testid="board-in-cloud" text={$_('app.boards.inCloud')} />
    {/if}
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
  {/if}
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

  main {
    position: relative;
    flex: 1;
    min-height: 0;
  }
</style>
