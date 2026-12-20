<script lang="ts">
  import { _ } from 'svelte-i18n';
  import { lower } from '$lib/lower';

  let name = 'Anna';
</script>

<main>
  <h1>{$_('home.title')}</h1>
  <p>{$_('home.lead')}</p>
  <a href="#start">{lower($_('home.cta'))}</a>
  <footer>{$_('home.welcome', { values: { name } })}</footer>
</main>
