<script lang="ts">
  import { SLOP_HERO, SLOP_REPORT_PATH } from './index';

  let { value = '' }: { value?: string } = $props();

  let busy = $state(false);
</script>

<form class="form" method="get" action={SLOP_REPORT_PATH} onsubmit={() => (busy = true)}>
  <label class="sr" for="slop-url">{SLOP_HERO.label}</label>
  <input id="slop-url" name="url" type="text" inputmode="url" autocomplete="url" autocapitalize="off" spellcheck="false" placeholder={SLOP_HERO.placeholder} {value} required />
  <button class="primary" type="submit" disabled={busy}>{busy ? SLOP_HERO.busy : SLOP_HERO.button}</button>
</form>

<style>
  .form {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    max-width: 640px;
  }

  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  input {
    flex: 1 1 260px;
    height: 52px;
    padding: 0 18px;
    border: 1px solid var(--site-line);
    border-radius: 999px;
    background: #000;
    color: var(--site-ink);
    font: inherit;
    font-size: 17px;
  }

  input:focus-visible {
    border-color: #2f6bff;
    outline: 2px solid #2f6bff;
    outline-offset: 2px;
  }

  button {
    height: 52px;
    padding: 0 26px;
  }

  button:disabled {
    opacity: 0.6;
    cursor: progress;
  }
</style>
