<script lang="ts">
  import EmptyState from './EmptyState.svelte';
  import Plus from '@lucide/svelte/icons/plus';
  import { readPictures } from './boards-state.svelte';
  import { PICTURED_KINDS } from '../../../packages/boards/src/saved-picture';
  import { ItemKind } from '../../../packages/boards/src/model';
  import type { Board } from '../../../packages/boards/src/model';
  import { sessionSnaps } from './canvas-session';
  import { Size } from './sizes';

  type Props = { boards: Board[]; onopen: (id: string) => void; onnew: () => void };

  let { boards, onopen, onnew }: Props = $props();

  let covers = $state<Record<string, string>>({});
  const asked = new Set<string>();

  async function readCover(id: string) {
    const reply = await readPictures(id);
    const found = reply.ok ? Object.values(reply.shots ?? {}).find((shot) => shot.picture !== null) : null;
    found?.picture && (covers[id] = found.picture);
  }

  $effect(() => {
    for (const board of boards) {
      if (asked.has(board.id) || !board.items.some((item) => PICTURED_KINDS.has(item.kind))) {
        continue;
      }
      asked.add(board.id);
      void readCover(board.id);
    }
  });

  const pictureOf = (board: Board): string | null => {
    const image = board.items.find((item) => item.kind === ItemKind.Image && item.content);
    if (image) {
      return image.content;
    }
    const frame = board.items.find((item) => item.kind === ItemKind.Frame);

    const session = frame ? sessionSnaps.get(`${frame.content}::${Size.Desktop}`)?.url : undefined;

    return session ?? covers[board.id] ?? null;
  };
</script>

<section class="boards" data-testid="boards-grid">
  <header>
    <div>
      <h1>boards</h1>
      {#if boards.length}<p>pick one to open it</p>{/if}
    </div>
    {#if boards.length}<button type="button" class="plus" aria-label="New board" data-testid="boards-new" onclick={onnew}><Plus size={20} /></button>{/if}
  </header>
  {#if boards.length === 0}<EmptyState line="no boards yet" action="new board" onaction={onnew} />{/if}
  <div class="grid">
    {#each boards as board (board.id)}
      {@const picture = pictureOf(board)}
      <button type="button" class="card" data-testid="boards-card" onclick={() => onopen(board.id)}>
        <span class="picture">{#if picture}<img src={picture} alt="" draggable="false" />{/if}</span>
        <span class="name">{board.title}</span>
      </button>
    {/each}
  </div>
</section>

<style>
  .boards {
    display: flex;
    flex-direction: column;
    height: 100%;
    overflow: auto;
    background: var(--cl-stage, var(--sh-panel));
    color: var(--ui-text);
  }

  header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    padding: 56px 24px 24px;
  }

  h1 {
    margin: 0;
    font-size: var(--sh-t28);
    font-weight: 600;
    letter-spacing: -0.045em;
  }

  p {
    margin: 6px 0 0;
    color: var(--ui-text-2);
    font-size: var(--sh-t15);
  }

  .plus {
    display: grid;
    place-items: center;
    width: var(--sh-h44);
    height: var(--sh-h44);
    border: 0;
    border-radius: var(--sh-r-card);
    background: var(--sh-warm);
    color: #fff;
    cursor: pointer;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
    gap: 12px;
    padding: 0 24px 48px;
  }

  .card {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 12px;
    border: 0;
    border-radius: 18px;
    background: var(--sh-card);
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .card:hover {
    background: #242424;
  }

  .picture {
    display: block;
    aspect-ratio: 4 / 3;
    overflow: hidden;
    border-radius: 12px;
    background: var(--sh-panel);
  }

  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top left;
  }

  .name {
    overflow: hidden;
    font-size: var(--sh-t15);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
