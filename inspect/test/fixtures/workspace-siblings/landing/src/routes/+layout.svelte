<script>
  let { children } = $props();
</script>

<nav>
  <a class="brand" href="/">Acme</a>
  <a href="/pricing">Pricing</a>
  <a class="cta" href="https://app.example/login">Sign in</a>
</nav>
{@render children()}

<style>
  :global(body) {
    margin: 0;
    font-family: system-ui, sans-serif;
    background: #fff7ed;
    color: #1c1917;
  }

  nav {
    display: flex;
    align-items: center;
    gap: 24px;
    padding: 20px 48px;
  }

  nav a {
    color: inherit;
    text-decoration: none;
  }

  .brand {
    margin-right: auto;
    font-weight: 700;
  }

  .cta {
    padding: 8px 16px;
    border-radius: 999px;
    background: #1c1917;
    color: #fff;
  }
</style>
