<script>
  let { variant = 'primary', children } = $props();
</script>

<button class={variant}>{@render children?.()}</button>

<style>
  button {
    padding: 8px 16px;
    border: 0;
    border-radius: 6px;
    font-size: 14px;
    font-weight: 600;
  }

  .primary {
    background: var(--brand);
    color: var(--white);
  }

  .ghost {
    background: transparent;
    color: var(--ink);
  }
</style>
