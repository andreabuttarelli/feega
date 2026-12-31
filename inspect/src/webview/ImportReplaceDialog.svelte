<script lang="ts">
  import Dialog from './Dialog.svelte';
  import CtaButton from './CtaButton.svelte';
  import { CtaLook } from './cta-look';
  import { DialogSize } from './dialog';
  import type { Replacement } from '../host/design-data/apply';
  import { Change } from '../host/design-data/change';

  let { replaced, onanswer }: { replaced: Replacement[]; onanswer: (yes: boolean) => void } = $props();
</script>

<Dialog label="The import changes your app" testid="import-replace-dialog" size={DialogSize.Small} onescape={() => onanswer(false)} onclose={() => onanswer(false)}>
  <h2>The import changes your app</h2>
  <p>{replaced.some(({ change }) => change === Change.Again) ? 'Your agent wants to change what the import just wrote.' : 'Your agent wants to write these. One Undo takes all of it back.'}</p>
  <ul data-testid="import-replaced">
    {#each replaced as { title, detail, change } (detail + title)}<li title={detail}>{title}<small>{change} · {detail}</small></li>{/each}
  </ul>
  <footer>
    <CtaButton data-testid="import-replace-no" onclick={() => onanswer(false)}>Cancel</CtaButton>
    <CtaButton look={CtaLook.Main} data-testid="import-replace-yes" onclick={() => onanswer(true)}>Apply</CtaButton>
  </footer>
</Dialog>

<style>
  h2 {
    margin: 0;
    font-size: var(--ui-text-md, 14px);
    font-weight: 600;
  }

  p {
    margin: 0;
    color: var(--ui-text-2, var(--ui-text));
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-2);
    max-height: 240px;
    padding: 0;
    margin: 0;
    overflow-y: auto;
    list-style: none;
  }

  li {
    padding: var(--ui-space-2) var(--ui-space-3);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    overflow-wrap: anywhere;
  }

  small {
    display: block;
    color: var(--ui-text-2, var(--ui-text));
    font-size: var(--ui-text-sm, 12px);
  }

  footer {
    display: flex;
    justify-content: flex-end;
    gap: var(--ui-space-3);
  }
</style>
