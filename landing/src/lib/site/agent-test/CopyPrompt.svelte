<script lang="ts">
  import { eventAttrs } from '../analytics/attrs';

  let { prompt, place }: { prompt: string; place: string } = $props();

  const FEEDBACK_MS = 1600;
  let copied = $state(false);

  function copy() {
    navigator.clipboard?.writeText(prompt);
    copied = true;
    setTimeout(() => (copied = false), FEEDBACK_MS);
  }
</script>

<button type="button" class="copy" onclick={copy} {...eventAttrs('install_copy', { command: `agent-test-prompt:${place}` })}>
  {copied ? 'copied' : 'copy prompt'}
</button>

<style>
  .copy {
    min-height: 44px;
    padding: 0 20px;
    border: 0;
    border-radius: 999px;
    background: #ff5100;
    color: #000;
    font: inherit;
    font-weight: 600;
    letter-spacing: -0.02em;
    cursor: pointer;
  }
</style>
