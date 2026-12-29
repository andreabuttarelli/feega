<script lang="ts">
  let { days }: { days: number } = $props();
</script>

<aside class="banner" data-testid="cloud-free-banner">
  <p>Feega Teams is free for a limited time, {days === 1 ? 'one day' : `${days} days`} left. After that it needs Feega Teams for more than one editor. Projects in the cloud are paid.</p>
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
