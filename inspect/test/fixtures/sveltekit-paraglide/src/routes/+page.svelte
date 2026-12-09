<script lang="ts">
  import { m } from '$lib/paraglide/messages.js';

  let name = 'Anna';
</script>

<main>
  <h1>{m.hero_title()}</h1>
  <p>{m.hero_lead()}</p>
  <button>{m.cta_start()}</button>
  <footer>
    <p>{m.welcome_back({ name })}</p>
    <a href="#pricing">{m.nav_pricing()}</a>
  </footer>
</main>
