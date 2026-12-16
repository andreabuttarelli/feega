<script lang="ts">
  import { CONTACT_EMAIL, NOTIFY_ENDPOINT } from './index';

  const Status = { Idle: 'idle', Sending: 'sending', Done: 'done', Failed: 'failed' } as const;
  type Status = (typeof Status)[keyof typeof Status];

  let email = $state('');
  let status = $state<Status>(Status.Idle);

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    status = Status.Sending;

    try {
      const res = await fetch(NOTIFY_ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email }) });
      status = res.ok ? Status.Done : Status.Failed;
    } catch {
      status = Status.Failed;
    }
  }
</script>

{#if status === Status.Done}
  <p class="done">got it. we write once, when it ships.</p>
{:else}
  <form onsubmit={submit}>
    <input type="email" required placeholder="you@studio.com" aria-label="email" bind:value={email} />
    <button type="submit" disabled={status === Status.Sending}>notify me at launch</button>
  </form>
  {#if status === Status.Failed}
    <p class="failed">That did not go through. Write to <a href="mailto:{CONTACT_EMAIL}?subject=Notify me about Figma Sites import">{CONTACT_EMAIL}</a> instead.</p>
  {/if}
{/if}

<style>
  form {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 10px;
  }

  input {
    height: 44px;
    min-width: 240px;
    padding: 0 18px;
    border: 1px solid var(--site-line);
    border-radius: 999px;
    background: #000;
    color: inherit;
    font: inherit;
  }

  button {
    height: 44px;
    padding: 0 20px;
    border: 0;
    border-radius: 999px;
    background: #ff5100;
    color: #fff;
    font: inherit;
    letter-spacing: -0.02em;
    cursor: pointer;
  }

  button:disabled {
    opacity: 0.6;
  }

  .done,
  .failed {
    margin: 12px 0 0;
    text-align: center;
    opacity: 0.8;
  }

  .failed a {
    color: #8fb0ff;
  }
</style>
