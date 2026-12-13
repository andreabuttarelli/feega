<script>
  import '../app.css';
  import Button from '$lib/Button.svelte';
</script>

<main>
  <h1>Plan your launch</h1>
  <p class="lead">Briefs, timelines and assets in one place.</p>
  <Button variant="primary">Get started</Button>
  <Button variant="primary">Pricing</Button>
  <Button variant="ghost">Docs</Button>
  <button class="cta">Buy now</button>
  <a class="btn-like" href="/pricing">See plans</a>
  <div role="button" class="chip">Share</div>
  <p class="price">$12</p>
  <p class="plan">Studio</p>
  <p class="seats">Team</p>
  <p class="size-a">Alpha</p>
  <p class="size-b">Beta</p>
  <p class="size-c">Gamma</p>
  <h2 style="font-size: 18px; font-weight: 600; line-height: 1.75rem">Features</h2>
</main>

<style>
  main {
    background: #ffffff;
    color: #111;
  }

  .lead {
    color: white;
    background: #fefefe;
  }

  .cta {
    padding: 6px 10px;
    border-radius: 0;
    background: #ff6a1a;
    color: #fff;
    font-size: 14px;
    font-weight: 600;
  }

  .btn-like {
    padding: 4px 8px;
    border-radius: 2px;
    background: #1f6bff;
    color: #ffffff;
  }

  .chip {
    border: 1px solid #fff;
    background: rgba(255, 255, 255, 0.5);
  }

  .price {
    font-size: 23px;
    font-weight: 700;
    letter-spacing: -0.02em;
  }

  .plan {
    font-size: 23px;
    font-weight: 700;
    letter-spacing: -0.02em;
  }

  .seats {
    font-size: 23px;
    font-weight: 700;
    letter-spacing: -0.02em;
  }

  .size-a {
    font-size: 18px;
    font-weight: 600;
    line-height: 1.75rem;
  }

  .size-b {
    font-size: 17.5px;
    font-weight: 500;
    line-height: 28px;
  }

  .size-c {
    background: linear-gradient(90deg, #fff 0%, #ff6a1a 100%);
    border-color: #FFFFFF;
    fill: white;
  }
</style>
