<script lang="ts">
  import type { ChangeRow, FileDiff } from '../messages';
  import DiffView from './DiffView.svelte';
  import EmptyState from './EmptyState.svelte';
  import { filesOf, plural, titleOf } from './changes-tab';
  import { visual } from './visual-state.svelte';
  import { cropChange } from './swipes/crop-change';

  type Props = { changes: ChangeRow[]; onundo: (ids: number[]) => void; onpublish: () => void; onvisual: (id: number) => void };

  let { changes, onundo, onpublish, onvisual }: Props = $props();

  const PNG_PREFIX = 'data:image/png;base64,';
  let framed = $state<Record<number, { before: string; after: string } | null>>({});

  function show(path: string, ids: number[]) {
    open = open === path ? null : path;
    if (open === null) {
      return;
    }
    for (const id of ids) {
      visual.shots[id] === undefined && onvisual(id);
    }
  }

  $effect(() => {
    for (const [id, pair] of Object.entries(visual.shots)) {
      if (!pair?.before || !pair.after || framed[Number(id)] !== undefined) {
        continue;
      }
      framed[Number(id)] = null;
      void cropChange(pair.before, pair.after).then((one) => (framed[Number(id)] = one)).catch(() => undefined);
    }
  });

  const pictureOf = (ids: number[]) => {
    const id = ids.find((one) => visual.shots[one]?.before && visual.shots[one]?.after);
    if (id === undefined) {
      return null;
    }
    const pair = visual.shots[id]!;

    return framed[id] ?? { before: `${PNG_PREFIX}${pair.before}`, after: `${PNG_PREFIX}${pair.after}` };
  };

  let open = $state<string | null>(null);

  const files = $derived(filesOf(changes));

  const diffsOf = (path: string): FileDiff[] => changes.flatMap((change) => (change.diffs ?? []).filter((diff) => diff.path === path));
</script>

<section class="tab" data-testid="changes-tab-view">
  <header>
    <div class="titles">
      <h1>changes</h1>
      {#if files.length}<p>{plural(files.length)} since the last publish</p>{/if}
    </div>
    {#if files.length}<button type="button" class="publish" data-testid="changes-publish" onclick={onpublish}>publish</button>{/if}
  </header>
  {#if files.length}
    <ul>
      {#each files as file (file.path)}
        <li>
          <div class="row">
            <button type="button" class="name" title={file.path} data-testid="changes-file" aria-expanded={open === file.path} onclick={() => show(file.path, file.ids)}>{titleOf(file)}</button>
            <span class="who">{file.who}</span>
            <button type="button" class="undo" data-testid="changes-undo" onclick={() => onundo(file.ids)}>undo this</button>
          </div>
          {#if open === file.path}
            {@const picture = pictureOf(file.ids)}
            {#if picture}
              <div class="pair" data-testid="changes-pictures"><figure><img src={picture.before} alt="before" /><figcaption>before</figcaption></figure><figure><img src={picture.after} alt="after" /><figcaption>after</figcaption></figure></div>
            {/if}
            <div class="diff"><DiffView diffs={diffsOf(file.path)} /></div>
          {/if}
        </li>
      {/each}
    </ul>
  {:else}
    <EmptyState line="nothing changed since you published" />
  {/if}
</section>

<style>
  .tab {
    display: flex;
    flex-direction: column;
    height: 100%;
    overflow: auto;
    background: var(--sh-panel);
    color: var(--ui-text);
    font-size: var(--sh-t16);
  }

  header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 16px;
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

  .publish {
    height: var(--sh-h44);
    padding: 0 24px;
    border: 0;
    border-radius: var(--sh-r-card);
    background: var(--sh-warm);
    color: #fff;
    font: inherit;
    font-size: var(--sh-t15);
    cursor: pointer;
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 0;
    padding: 0 24px 48px;
    list-style: none;
  }

  li {
    border-radius: 18px;
    background: var(--sh-card);
  }

  .row {
    display: flex;
    align-items: center;
    min-height: var(--sh-h48);
    padding: 0 8px 0 20px;
  }

  .name {
    flex: 1;
    min-width: 0;
    min-height: var(--sh-h48);
    padding: 0;
    overflow: hidden;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
  }

  .who {
    padding: 0 8px;
    color: var(--ui-text-3);
    font-size: var(--sh-t14);
  }

  .pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
    padding: 0 20px 16px;
  }

  figure {
    margin: 0;
  }

  img {
    display: block;
    width: 100%;
    border-radius: 12px;
    background: var(--sh-panel);
  }

  figcaption {
    margin-top: 6px;
    color: var(--ui-text-3);
    font-size: var(--sh-t13);
  }

  .undo {
    padding: 0 12px;
    border: 0;
    background: none;
    color: var(--ui-text-3);
    font: inherit;
    font-size: var(--sh-t14);
    cursor: pointer;
  }

  .undo:hover {
    color: var(--ui-text);
  }

  .diff {
    padding: 0 12px 16px;
    overflow-x: auto;
  }
</style>
