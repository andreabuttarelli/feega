<script lang="ts">
  import { cloudFromAny } from '$lib/cloud-from';

  let { days }: { days: number } = $props();
</script>

<aside class="banner" data-testid="cloud-free-banner">
  <p>Sharing and editing as a team are free for now, {days === 1 ? 'one day' : `${days} days`} left. After that they come with any Feega Cloud plan, from {cloudFromAny()} a month for the whole team.</p>
</aside>

<style>
  .banner {
    margin-bottom: 14px;
    padding: var(--sx-s3) var(--sx-s5);
    border: 1px solid var(--sx-line);
    border-radius: var(--sx-radius-xl);
    background: var(--fd-card);
    font-size: 14px;
    line-height: 1.4;
    color: var(--sx-ink-2);
  }

  p {
    margin: 0;
  }
</style>
