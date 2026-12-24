<script lang="ts">
  import type { ChangeRow, FileDiff } from '../messages';
  import DiffView from './DiffView.svelte';
  import { filesOf, plural, titleOf } from './changes-tab';

  type Props = { changes: ChangeRow[]; onundo: (ids: number[]) => void; onpublish: () => void };

  let { changes, onundo, onpublish }: Props = $props();

  let open = $state<string | null>(null);

  const files = $derived(filesOf(changes));

  const diffsOf = (path: string): FileDiff[] => changes.flatMap((change) => (change.diffs ?? []).filter((diff) => diff.path === path));
</script>

<section class="tab" data-testid="changes-tab-view">
  <header>
    <div class="titles">
      <h1>changes</h1>
      <p>{files.length ? `${plural(files.length)} since the last publish` : 'nothing changed since you published'}</p>
    </div>
    {#if files.length}<button type="button" class="publish" data-testid="changes-publish" onclick={onpublish}>publish</button>{/if}
  </header>
  {#if files.length}
    <ul>
      {#each files as file (file.path)}
        <li>
          <div class="row">
            <button type="button" class="name" title={file.path} data-testid="changes-file" aria-expanded={open === file.path} onclick={() => (open = open === file.path ? null : file.path)}>{titleOf(file.path)}</button>
            <button type="button" class="undo" data-testid="changes-undo" onclick={() => onundo(file.ids)}>undo this</button>
          </div>
          {#if open === file.path}<div class="diff"><DiffView diffs={diffsOf(file.path)} /></div>{/if}
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .tab {
    height: 100%;
    overflow: auto;
    background: #141414;
    color: var(--ui-text);
    font-size: 16px;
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
    font-size: 28px;
    font-weight: 600;
    letter-spacing: -0.045em;
  }

  p {
    margin: 6px 0 0;
    color: var(--ui-text-2);
    font-size: 15px;
  }

  .publish {
    height: 44px;
    padding: 0 24px;
    border: 0;
    border-radius: 22px;
    background: #ff5100;
    color: #fff;
    font: inherit;
    font-size: 15px;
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
    background: #1c1c1c;
  }

  .row {
    display: flex;
    align-items: center;
    min-height: 48px;
    padding: 0 8px 0 20px;
  }

  .name {
    flex: 1;
    min-width: 0;
    min-height: 48px;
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

  .undo {
    padding: 0 12px;
    border: 0;
    background: none;
    color: var(--ui-text-3);
    font: inherit;
    font-size: 14px;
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
