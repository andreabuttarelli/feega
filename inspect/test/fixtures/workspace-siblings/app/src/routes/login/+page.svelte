<main>
  <h1>Sign in</h1>
  <form action="/dashboard">
    <input type="email" placeholder="you@example.com" aria-label="Email" />
    <button type="submit">Continue</button>
  </form>
</main>

<style>
  main {
    max-width: 360px;
    margin: 120px auto;
  }

  h1 {
    margin: 0 0 24px;
    letter-spacing: -0.04em;
  }

  form {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  input {
    padding: 12px;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
  }

  button {
    padding: 12px;
    border: 0;
    border-radius: 8px;
    background: #2563eb;
    color: #fff;
    cursor: pointer;
  }
</style>
