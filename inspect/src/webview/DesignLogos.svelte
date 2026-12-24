<script lang="ts">
  import { ImportSource } from './import-sources';

  type Props = { source: ImportSource; size?: number };

  let { source, size = 18 }: Props = $props();
</script>

{#if source === ImportSource.Figma}
  <svg width={size * 0.67} height={size} viewBox="0 0 38 57" aria-hidden="true">
    <path d="M19 28.5a9.5 9.5 0 1 1 19 0 9.5 9.5 0 0 1-19 0z" fill="#1abcfe" />
    <path d="M0 47.5A9.5 9.5 0 0 1 9.5 38H19v9.5a9.5 9.5 0 1 1-19 0z" fill="#0acf83" />
    <path d="M19 0v19h9.5a9.5 9.5 0 1 0 0-19H19z" fill="#ff7262" />
    <path d="M0 9.5A9.5 9.5 0 0 0 9.5 19H19V0H9.5A9.5 9.5 0 0 0 0 9.5z" fill="#f24e1e" />
    <path d="M0 28.5A9.5 9.5 0 0 0 9.5 38H19V19H9.5A9.5 9.5 0 0 0 0 28.5z" fill="#a259ff" />
  </svg>
{:else}
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
    <rect width="32" height="32" rx="8" fill="#31efb8" />
    <path d="M10 7h8a6 6 0 0 1 0 12h-4v6h-4z" fill="#000" />
    <rect x="14" y="11" width="4" height="4" rx="1" fill="#31efb8" />
  </svg>
{/if}
