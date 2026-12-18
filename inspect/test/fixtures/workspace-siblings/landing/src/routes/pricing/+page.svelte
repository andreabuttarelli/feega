<section>
  <h1>Pricing</h1>
  <div class="plans">
    <article>
      <h2>Free</h2>
      <p>For trying it out</p>
      <a href="https://app.example/login">Start free</a>
    </article>
    <article class="pro">
      <h2>Pro</h2>
      <p>For teams that ship</p>
      <a class="try" href="https://app.example/login">Prova Pro</a>
    </article>
  </div>
</section>

<style>
  section {
    max-width: 720px;
    margin: 64px auto;
    text-align: center;
  }

  .plans {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 24px;
  }

  article {
    padding: 32px;
    border: 1px solid #e7e5e4;
    border-radius: 16px;
    background: #fff;
  }

  .pro {
    border-color: #ea580c;
  }

  a {
    display: inline-block;
    padding: 10px 20px;
    border-radius: 999px;
    background: #1c1917;
    color: #fff;
    text-decoration: none;
  }

  .try {
    background: #ea580c;
  }
</style>
