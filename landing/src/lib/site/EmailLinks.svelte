<script lang="ts">
  import { LinksStatus, requestLinks } from './email-links';
  import { trackEvent } from './analytics/track';

  let { place }: { place: string } = $props();

  let email = $state('');
  let updates = $state(false);
  let status = $state(LinksStatus.Idle);

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    status = LinksStatus.Sending;
    status = await requestLinks({ email, updates });
    if (status !== LinksStatus.Sent) {
      return;
    }

    trackEvent('download_links_sent', { place });
  }
</script>

<details class="email-links">
  <summary>on your phone? email me the links</summary>

  {#if status === LinksStatus.Sent}
    <p class="done" role="status">sent — check your inbox on your computer</p>
  {:else}
    <form onsubmit={submit}>
      <input type="email" required autocomplete="email" placeholder="you@email.com" aria-label="email" bind:value={email} />
      <label><input type="checkbox" bind:checked={updates} /> also send me Feega updates</label>
      <button type="submit" disabled={status === LinksStatus.Sending}>email me the links</button>
      {#if status === LinksStatus.Failed}<p class="error" role="alert">couldn't send, try again</p>{/if}
    </form>
  {/if}
</details>

<style>
  .email-links {
    display: none;
    width: 100%;
    max-width: 360px;
    margin: 12px auto 0;
    color: inherit;
    font-size: 14px;
    text-align: center;
  }

  @media (pointer: coarse), (max-width: 760px) {
    .email-links {
      display: block;
    }
  }

  summary {
    list-style: none;
    cursor: pointer;
    opacity: 0.7;
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  summary::-webkit-details-marker {
    display: none;
  }

  form {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-top: 12px;
  }

  input[type='email'] {
    min-height: 48px;
    padding: 0 20px;
    border-radius: 999px;
    border: 1px solid color-mix(in srgb, currentColor 30%, transparent);
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: 16px;
  }

  label {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    opacity: 0.7;
  }

  button {
    min-height: 48px;
    border: 1px solid currentColor;
    border-radius: 999px;
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: 17px;
    font-weight: 600;
    letter-spacing: -0.02em;
    cursor: pointer;
  }

  button:disabled {
    opacity: 0.6;
  }

  .done,
  .error {
    margin: 12px 0 0;
  }

  .error {
    margin: 0;
    opacity: 0.7;
  }
</style>
