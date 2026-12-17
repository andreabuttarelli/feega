<script lang="ts">
  import { SLOP_HERO, SLOP_REPORT_PATH } from './index';

  let { value = '', action = SLOP_REPORT_PATH, button = SLOP_HERO.button }: { value?: string; action?: string; button?: string } = $props();

  let busy = $state(false);
</script>

<form class="form" method="get" {action} onsubmit={() => (busy = true)}>
  <label class="sr" for="slop-url">{SLOP_HERO.label}</label>
  <input id="slop-url" name="url" type="text" inputmode="url" autocomplete="url" autocapitalize="off" spellcheck="false" placeholder={SLOP_HERO.placeholder} {value} required />
  <button class="primary" type="submit" disabled={busy}>{busy ? SLOP_HERO.busy : button}</button>
</form>

<style>
  .form {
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

  .form:focus-within {
    border-color: rgb(255 255 255 / 0.5);
  }

  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  input {
    flex: 1;
    min-width: 0;
    height: 44px;
    padding: 0 18px;
    border: 0;
    background: transparent;
    color: #fff;
    font: inherit;
    font-size: 17px;
    outline: none;
  }

  input::placeholder {
    color: rgb(255 255 255 / 0.4);
  }

  button {
    flex: none;
    height: 44px;
  }

  button:disabled {
    opacity: 0.6;
    cursor: progress;
  }
</style>
