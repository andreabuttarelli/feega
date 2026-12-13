<script lang="ts">
  import { ASSISTANTS, askUrl } from '../../ask-ai/assistants';
  import { eventAttrs } from '../../analytics/attrs';
  import { copyText } from './copy';

  let { prompt, place }: { prompt: string; place: string } = $props();

  const FEEDBACK_MS = 1600;

  let copied = $state(false);

  async function copy() {
    copied = await copyText(navigator.clipboard, prompt);
    setTimeout(() => (copied = false), FEEDBACK_MS);
  }
</script>

<ul class="row">
  {#each ASSISTANTS as assistant (assistant.name)}
    <li>
      <a href={askUrl(assistant, prompt)} target="_blank" rel="noopener noreferrer" aria-label={`open in ${assistant.name}`} title={assistant.name} {...eventAttrs('ask_ai_click', { assistant: `${assistant.name}:${place}` })}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={assistant.logo} /></svg>
      </a>
    </li>
  {/each}
</ul>

<button class="copy" type="button" onclick={copy} {...eventAttrs('install_copy', { command: `user-test-prompt:${place}` })}>{copied ? 'copied' : 'copy the prompt'}</button>

<style>
  .row {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 12px;
    margin: 32px 0 0;
    padding: 0;
    list-style: none;
  }

  a {
    display: grid;
    place-items: center;
    width: 56px;
    height: 56px;
    border: 1px solid rgb(255 255 255 / 0.18);
    border-radius: 999px;
    background: rgb(255 255 255 / 0.06);
    color: #fff;
    transition: background-color 120ms;
  }

  a:hover,
  a:focus-visible {
    background: rgb(255 255 255 / 0.18);
    outline: none;
  }

  a:focus-visible {
    border-color: #fff;
  }

  svg {
    width: 24px;
    height: 24px;
    fill: currentColor;
  }

  .copy {
    margin-top: 18px;
    padding: 6px 10px;
    border: 0;
    background: none;
    color: rgb(255 255 255 / 0.8);
    font: inherit;
    text-decoration: underline;
    text-underline-offset: 4px;
    cursor: pointer;
  }

  .copy:hover {
    color: #fff;
  }
</style>
