<script lang="ts">
  import type { VoiceDownload } from '../messages';
  import { centred } from './centred';

  type Props = { downloads: VoiceDownload[]; onaccept: () => void; ondecline: () => void };

  let { downloads, onaccept, ondecline }: Props = $props();

  const BYTES_PER_MB = 1_000_000;

  const megabytes = (bytes: number) => `${Math.round(bytes / BYTES_PER_MB)} MB`;
</script>

{#if downloads.length > 0}
  <section class="card" use:centred role="dialog" aria-label="Download for Voice" data-testid="voice-consent">
    <h2>Voice needs a one-time download</h2>
    <ul>
      {#each downloads as download (download.what)}
        <li>
          <strong>{download.what}</strong>
          <span>{megabytes(download.bytes)} from {download.source}</span>
        </li>
      {/each}
    </ul>
    <div class="actions">
      <button type="button" class="primary" data-testid="voice-consent-download" onclick={onaccept}>Download</button>
      <button type="button" data-testid="voice-consent-cancel" onclick={ondecline}>Cancel</button>
    </div>
  </section>
{/if}

<style>
  .card {
    position: absolute;
    left: 50%;
    bottom: calc(100% + 8px);
    z-index: 40;
    box-sizing: border-box;
    width: 320px;
    padding: 14px;
    border-radius: var(--ui-radius-lg, 12px);
    background: var(--ui-panel);
    color: var(--ui-text);
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.35);
    text-align: left;
  }

  h2 {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
  }

  ul {
    display: grid;
    gap: 8px;
    margin: 10px 0 12px;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    gap: 2px;
    font-size: var(--ui-text-xs);
  }

  li span {
    color: var(--ui-text-2);
    overflow-wrap: anywhere;
  }

  .actions {
    display: flex;
    gap: 8px;
  }

  button {
    height: 28px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--ui-radius-md);
    background: var(--ui-input-hover);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .primary {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }
</style>
