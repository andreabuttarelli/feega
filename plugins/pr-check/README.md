# Feega PR check

A GitHub Action that opens your app in a headless browser on every pull request, looks for design problems, and posts them as one comment that stays up to date on every push.

## Use

Install your dependencies first (`npm ci`): the action starts your app, it does not build it.

```yaml
name: Feega
on: pull_request

permissions:
  pull-requests: write

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm ci
      - uses: andreabuttarelli/feega/plugins/pr-check@main
        with:
          start: npm run dev
          url: http://localhost:5173
```

## Inputs

| Input | Default | What |
|---|---|---|
| `start` | required | Command that starts your app |
| `url` | `http://localhost:5173` | Address the app answers on |
| `routes` | home page and its links | Comma-separated routes, such as `/,/pricing` |
| `timeout` | `60` | Seconds to wait for the app |

## What it runs

1. Installs `playwright` and Chromium.
2. Runs `start` in the background and waits for `url`.
3. `npx feega check` opens each route at 1280x800 and 390x844 and writes `report.json`.
4. `npx feega pr-comment report.json` posts or updates the comment. It needs `pull-requests: write`.

Docs: https://docs.feega.app/more/pr-comments/
