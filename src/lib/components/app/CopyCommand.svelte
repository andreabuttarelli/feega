<script lang="ts">
  import { _ } from 'svelte-i18n';
  import CheckIcon from '@lucide/svelte/icons/check';
  import CopyIcon from '@lucide/svelte/icons/copy';

  const COPIED_MS = 1500;

  let { command }: { command: string } = $props();

  let copied = $state(false);

  async function copy() {
    await navigator.clipboard.writeText(command);
    copied = true;
    setTimeout(() => (copied = false), COPIED_MS);
  }
</script>

<button type="button" data-testid="download-copy" onclick={copy}>
  {#if copied}<CheckIcon size={16} aria-hidden="true" />{$_('app.download.copied')}{:else}<CopyIcon size={16} aria-hidden="true" />{$_('app.download.copy')}{/if}
</button>

<style>
  button {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    height: 36px;
    padding: 0 14px;
    border: 0;
    border-radius: 999px;
    background: var(--sx-pill);
    color: #fff;
    font: inherit;
    font-size: 14px;
    text-transform: lowercase;
    white-space: nowrap;
    cursor: pointer;
  }

  button:hover {
    background: var(--sx-grey-2);
  }
</style>
