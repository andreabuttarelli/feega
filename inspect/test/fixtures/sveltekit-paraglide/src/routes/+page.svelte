<script lang="ts">
  import { m } from '$lib/paraglide/messages.js';
  import { lower } from '$lib/lower';
  import { getLocale } from '$lib/paraglide/runtime.js';

  let name = 'Anna';
</script>

<main>
  <h1>{m.hero_title()}</h1>
  <p>{m.hero_lead()}</p>
  <button>{m.cta_start()}</button>
  <section>
    <p data-price>{new Intl.NumberFormat(getLocale(), { style: 'currency', currency: 'EUR' }).format(1299)}</p>
    <p data-date>{new Intl.DateTimeFormat(getLocale(), { dateStyle: 'long' }).format(new Date('2026-12-09'))}</p>
  </section>
  <footer>
    <p>{m.welcome_back({ name })}</p>
    <a href="#pricing">{m.nav_pricing()}</a>
    <small>{lower(m.cta_start())}</small>
  </footer>
</main>
