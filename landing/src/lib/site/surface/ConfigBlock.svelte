<script lang="ts">
  import { eventAttrs } from '../analytics/attrs';

  let { code, file }: { code: string; file: string } = $props();

  const FEEDBACK_MS = 1600;
  let copied = $state(false);

  function copy() {
    navigator.clipboard?.writeText(code);
    copied = true;
    setTimeout(() => (copied = false), FEEDBACK_MS);
  }
</script>

<div class="block">
  <div class="bar">
    <span class="file">{file}</span>
    <button type="button" aria-label={copied ? 'copied' : 'copy'} onclick={copy} {...eventAttrs('install_copy', { command: code })}>
      {copied ? 'copied' : 'copy'}
    </button>
  </div>
  <pre><code>{code}</code></pre>
</div>

<style>
  .block {
    min-width: 0;
    overflow: hidden;
    border: 1px solid var(--site-line, rgb(255 255 255 / 0.15));
    border-radius: var(--ui-radius-md, 6px);
    background: #141414;
    text-align: left;
  }

  .bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 6px 6px 6px 14px;
    border-bottom: 1px solid rgb(255 255 255 / 0.08);
  }

  .file {
    overflow: hidden;
    color: rgb(255 255 255 / 0.45);
    font: 13px 'Fragment Mono', monospace;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  button {
    padding: 6px 10px;
    border: 0;
    border-radius: var(--ui-radius-sm, 4px);
    background: transparent;
    color: rgb(255 255 255 / 0.7);
    font: 13px 'Fragment Mono', monospace;
    cursor: pointer;
  }

  button:hover,
  button:focus-visible {
    background: rgb(255 255 255 / 0.1);
    color: #fff;
    outline: none;
  }

  pre {
    margin: 0;
    padding: 14px;
    overflow-x: auto;
    font: 14px/1.6 'Fragment Mono', monospace;
    color: #fff;
    scrollbar-width: none;
  }

  pre::-webkit-scrollbar {
    display: none;
  }
</style>
