<script>
  let { children } = $props();
</script>

{@render children()}

<style>
  :global(body) {
    margin: 0;
    font-family: system-ui, sans-serif;
    background: #eff6ff;
    color: #0f172a;
  }
</style>
