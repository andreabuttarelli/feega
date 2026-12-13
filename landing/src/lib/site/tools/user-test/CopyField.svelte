<script lang="ts">
  import { eventAttrs } from '../../analytics/attrs';

  let { prompt, place }: { prompt: string; place: string } = $props();

  const FEEDBACK_MS = 1600;
  const preview = $derived(prompt.split('\n')[0]);

  let copied = $state(false);

  function copy() {
    navigator.clipboard?.writeText(prompt);
    copied = true;
    setTimeout(() => (copied = false), FEEDBACK_MS);
  }
</script>

<div class="field">
  <code>{preview}</code>
  <button class="primary" type="button" onclick={copy} {...eventAttrs('install_copy', { command: `user-test-prompt:${place}` })}>{copied ? 'copied' : 'copy prompt'}</button>
</div>

<style>
  .field {
    display: flex;
    align-items: center;
    width: 100%;
    max-width: 560px;
    margin-top: 28px;
    padding: 6px;
    border: 1px solid rgb(255 255 255 / 0.18);
    border-radius: 999px;
    background: rgb(255 255 255 / 0.06);
  }

  code {
    flex: 1;
    min-width: 0;
    padding: 0 18px;
    overflow: hidden;
    color: rgb(255 255 255 / 0.8);
    font-family: 'Fragment Mono', monospace;
    font-size: 14px;
    text-align: left;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  button {
    flex: none;
    height: 44px;
  }
</style>
