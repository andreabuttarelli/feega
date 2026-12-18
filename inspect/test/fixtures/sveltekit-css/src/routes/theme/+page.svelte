<main>
  <h1>Theme and width</h1>
  <p class="where"></p>
</main>

<style>
  :global(body) {
    margin: 0;
    background: #ffffff;
    color: #111111;
    font-family: system-ui, sans-serif;
  }

  main {
    padding: 48px;
  }

  h1 {
    font-size: 44px;
    margin: 0 0 16px;
  }

  .where::after {
    content: 'desktop width';
    display: inline-block;
    padding: 8px 14px;
    border-radius: 8px;
    background: #2d7dff;
    color: #ffffff;
  }

  @media (max-width: 900px) {
    main {
      padding: 24px;
    }

    h1 {
      font-size: 30px;
    }

    .where::after {
      content: 'tablet width';
      background: #ff6a1a;
    }
  }

  @media (max-width: 500px) {
    h1 {
      font-size: 22px;
    }

    .where::after {
      content: 'mobile width';
      background: #1a9e5c;
    }
  }

  @media (prefers-color-scheme: dark) {
    :global(body) {
      background: #0b1020;
      color: #e8ecf7;
    }
  }
</style>
