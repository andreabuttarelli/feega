<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import BoardBar from './BoardBar.svelte';
  import BoardPeople from './BoardPeople.svelte';
  import type { LivePerson, MovedBox } from '$lib/web-boards/live';
  import { startSession } from '$lib/web-boards/session';
  import type { OpenBoard } from '$lib/web-boards/types';

  type Props = { project: string; user: string; open: OpenBoard; children: Snippet<[OpenBoard['board']]> };

  let { project, user, open, children }: Props = $props();

  let board = $state.raw(open.board);
  let people = $state.raw<LivePerson[]>([]);
  const nothing = () => undefined;

  function moved(boxes: MovedBox[]) {
    const now = new Map(boxes.map((one) => [one.id, one]));
    board = { ...board, items: board.items.map((one) => ({ ...one, ...now.get(one.id) })) };
  }

  onMount(() => {
    const session = startSession(open, { user, project }, { changed: () => (board = session.desk.board()), flush: nothing, say: nothing, tell: nothing, moved, people: (now) => (people = now) });

    return session.close;
  });
</script>

<BoardBar {project} open={open.project.edit}>
  <h1>{board.title}</h1>
  {#if people.length}
    <BoardPeople {people} />
  {/if}
</BoardBar>
<main>{@render children(board)}</main>

<style>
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
