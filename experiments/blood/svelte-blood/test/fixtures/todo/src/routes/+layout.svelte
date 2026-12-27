<script lang="ts">
  import '../app.css';
  import { page } from '$app/state';
  let { children } = $props();
</script>

<nav class="flex gap-4 p-4">
  <a href="/" class:active={page.url.pathname === '/'}>Todos</a>
  <a href="/settings" class:active={page.url.pathname === '/settings'}>Settings</a>
</nav>
<main class="p-6 max-w-2xl mx-auto">
  {@render children()}
</main>

<style>
  .active { font-weight: 700; color: var(--primary); }
</style>
